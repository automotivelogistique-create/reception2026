import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { LayoutDashboard, ListChecks, FileText, CheckCheck, LogOut, PlusCircle, Home, Truck, Box, Package, PackageCheck, Database, Users, Printer, Filter, ChevronDown, X, ArrowLeftRight, Clock, ChevronRight, Search, MoreHorizontal, Calendar, PlayCircle, Lock, AlertCircle, Save, Settings, Trash2 } from 'lucide-react';
import { BarcodeScanner } from './components/BarcodeScanner';
import { ReconciliationTable } from './components/ReconciliationTable';
import { StatsCards } from './components/StatsCards';
import { EditQuantityModal } from './components/EditQuantityModal';
import { LoginScreen } from './components/LoginScreen';
import { CreateSessionModal } from './components/CreateReceptionModal';
import { ArticleDatabaseModal } from './components/ArticleDatabaseModal';
import { ThirdPartyModal } from './components/ThirdPartyModal';
import { ModeSelectionScreen } from './components/ModeSelectionScreen';
import { PackingList } from './components/PackingList';
import { ConfigurationScreen } from './components/ConfigurationScreen';
import { InvoiceItem, ScannedItem, ReconciliationStatus, Tab, SessionMetadata, AppMode, Article, Client, Supplier, Role } from './types';
import { generateDiscrepancyReport } from './services/reportGenerator';
import { api, setAuthToken, clearAuthToken, getAuthToken, SessionApi, SessionDetailApi, InvoiceItemApi, ScannedItemApi, CreateSessionPayload } from './services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useAuth } from './AuthContext';
import { useMutationQueue } from './hooks/useMutationQueue';
import { useSSE } from './hooks/useSSE';
import { useToast } from './components/Toast';
import * as XLSX from 'xlsx';

import { MainDashboard } from './components/MainDashboard';

export default function App() {
  const { user, token, userRole, setUserRole, hasRight, rights, setRights, users, setUsers, login, logout, isLoading: authLoading, error: authError } = useAuth();
  const { enqueue, clearQueue } = useMutationQueue();
  const { toast } = useToast();
  const [appMode, setAppMode] = useState<AppMode | null>(null);
  const [articlesDb, setArticlesDb] = useState<Article[]>([]);
  const [clientsDb, setClientsDb] = useState<Client[]>([]);
  const [suppliersDb, setSuppliersDb] = useState<Supplier[]>([]);
  const [sessions, setSessions] = useState<SessionMetadata[]>([]);
  const [sessionMeta, setSessionMeta] = useState<SessionMetadata | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showArticleDb, setShowArticleDb] = useState(false);
  const [showThirdPartyModal, setShowThirdPartyModal] = useState(false);
  const [showPackingList, setShowPackingList] = useState(false);
  const [showConfiguration, setShowConfiguration] = useState(false);
  const [apiLoading, setApiLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const canEdit = hasRight('edit_quantities');
  const [activeTab, setActiveTab] = useState<Tab>(Tab.RECEIPT);
  const [currentPalette, setCurrentPalette] = useState<string>('PAL-001'); 
  const [isCreatingPalette, setIsCreatingPalette] = useState(false);
  const [invoiceItems, setInvoiceItems] = useState<InvoiceItem[]>([]);
  const [scannedItems, setScannedItems] = useState<ScannedItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterByPalette, setFilterByPalette] = useState(false);
  const [sessionSearch, setSessionSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [editingItem, setEditingItem] = useState<ReconciliationStatus | null>(null);
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  const [reportContent, setReportContent] = useState<string>('');
  const [isValidated, setIsValidated] = useState(false);

  // -- DERIVED PALETTE LIST --
  const activePalettes = useMemo(() => {
      const palettes = new Set<string>();
      // Add from history
      scannedItems.forEach(i => {
          if(i.paletteId && i.paletteId !== 'CORRECTION') palettes.add(i.paletteId);
      });
      // Add current if valid
      if(currentPalette) palettes.add(currentPalette);
      
      return Array.from(palettes).sort();
  }, [scannedItems, currentPalette]);

  // -- DYNAMIC UI CONFIG BASED ON MODE --
  const uiConfig = useMemo(() => {
    const isDelivery = appMode === 'DELIVERY';
    return {
        themeColor: isDelivery ? 'text-sky-600' : 'text-indigo-600',
        bgColor: isDelivery ? 'bg-sky-600' : 'bg-indigo-600',
        bgLight: isDelivery ? 'bg-sky-50' : 'bg-indigo-50',
        borderColor: isDelivery ? 'border-sky-200' : 'border-indigo-200',
        shadowColor: isDelivery ? 'shadow-sky-900/50' : 'shadow-indigo-900/50',
        mainIcon: isDelivery ? Truck : PackageCheck,
        headerTitle: isDelivery ? "Pointage & Livraison" : "Pointage & Réception",
        moduleName: isDelivery ? "Livraison" : "Réception",
        createBtnText: isDelivery ? "Nouvelle Expédition" : "Nouvelle Réception",
        thirdPartyIcon: isDelivery ? Package : Truck,
        paletteLabel: "Numéro de Palette",
        tabReceipt: "Pointage",
        validateBtn: isDelivery ? "Valider l'Expédition" : "Clôturer la Réception"
    };
  }, [appMode]);

  // -- LOGIC: Reconciliation (Code + Order Number) --
  const reconciliationData = useMemo(() => {
    const getKey = (code: string, orderNum?: string) => `${code.trim()}|${orderNum ? orderNum.trim() : 'DEFAULT'}`;
    const statusMap = new Map<string, ReconciliationStatus>();

    // 1. Initialize with expected items
    // IMPORTANT: Create shallow copy here directly, do NOT use nested useMemo
    const safeInvoiceItems = invoiceItems.map(item => ({...item}));

    safeInvoiceItems.forEach(inv => {
      const key = getKey(inv.code, inv.orderNumber);
      if (statusMap.has(key)) {
         statusMap.get(key)!.item.expectedQuantity += inv.expectedQuantity;
         statusMap.get(key)!.diff -= inv.expectedQuantity;
      } else {
         statusMap.set(key, {
            item: { ...inv }, 
            scannedQuantity: 0,
            status: 'MISSING',
            diff: -inv.expectedQuantity,
            details: [] 
         });
      }
    });

    // 2. Process scanned items
    const extras: ScannedItem[] = [];
    const sortedScans = [...scannedItems].sort((a,b) => b.timestamp.getTime() - a.timestamp.getTime());

    sortedScans.forEach(scan => {
      let key = getKey(scan.code, scan.orderNumber);
      let existing = statusMap.get(key);

      // Fuzzy match fallback
      if (!existing && !scan.orderNumber) {
          for (const [k, v] of statusMap.entries()) {
              if (v.item.code === scan.code) {
                   key = k;
                   existing = v;
                   break;
              }
          }
      }

      if (existing) {
        existing.scannedQuantity += scan.quantity;
        existing.details.push(scan);
        if (scan.location && scan.source !== 'CORRECTION') {
             existing.item.location = scan.location;
        }
      } else {
        extras.push(scan);
      }
    });

    // Finalize status
    statusMap.forEach(existing => {
        existing.diff = existing.scannedQuantity - existing.item.expectedQuantity;
        if (existing.scannedQuantity === existing.item.expectedQuantity) {
            existing.status = 'MATCH';
        } else if (existing.scannedQuantity > existing.item.expectedQuantity) {
            existing.status = 'EXTRA'; 
        } else if (existing.scannedQuantity > 0) {
            existing.status = 'PARTIAL';
        } else {
            existing.status = 'MISSING';
        }
    });

    let result = Array.from(statusMap.values());

    // 3. Handle extras
    const extraGroups = new Map<string, ScannedItem[]>();
    extras.forEach(e => {
        const key = getKey(e.code, e.orderNumber);
        if(!extraGroups.has(key)) extraGroups.set(key, []);
        extraGroups.get(key)!.push(e);
    });

    extraGroups.forEach((groupScans, key) => {
        const first = groupScans[0];
        const totalQty = groupScans.reduce((sum, s) => sum + s.quantity, 0);
        
        result.push({
            item: { 
                code: first.code, 
                designation: first.designation || 'Non Prévu (Surplus)', 
                expectedQuantity: 0,
                colis: 'HORS-LISTE',
                orderNumber: first.orderNumber,
                location: first.location
            },
            scannedQuantity: totalQty,
            status: 'EXTRA',
            diff: totalQty,
            details: groupScans
        });
    });

    // FILTER BY ACTIVE PALETTE IF ENABLED (AND DELIVERY MODE)
    if (appMode === 'DELIVERY' && filterByPalette && currentPalette) {
        result = result.filter(row => 
            row.details.some(d => d.paletteId === currentPalette)
        );
    }

    return result;
  }, [invoiceItems, scannedItems, filterByPalette, currentPalette, appMode]);

  // -- LOGIC: KPI Stats --
  const kpiStats = useMemo(() => {
     let totalExpected = 0;
     let totalScannedQty = 0;
     let Quantite_Manquante = 0;
     let Quantite_En_Plus = 0;
     let Lignes_Conformes = 0;
     let Lignes_Ecart = 0;
     let Articles_Conformes = 0;
     
     invoiceItems.forEach(item => {
         totalExpected += item.expectedQuantity;
     });
     
     reconciliationData.forEach(r => {
         totalScannedQty += r.scannedQuantity;
         if (r.scannedQuantity < r.item.expectedQuantity) {
             Quantite_Manquante += (r.item.expectedQuantity - r.scannedQuantity);
             Lignes_Ecart += 1;
         } else if (r.scannedQuantity > r.item.expectedQuantity) {
             Quantite_En_Plus += (r.scannedQuantity - r.item.expectedQuantity);
             Lignes_Ecart += 1;
         } else {
             Lignes_Conformes += 1;
             Articles_Conformes += r.scannedQuantity;
         }
     });

     const uniquePalettes = new Set(scannedItems.map(i => i.paletteId).filter(p => p !== 'CORRECTION'));
     const anomalyCount = reconciliationData.filter(r => r.status !== 'MATCH').length;
     
      const totalExpectedArticles = invoiceItems.length;
      const totalScannedArticles = reconciliationData.filter(r => r.scannedQuantity > 0).length;
      const lignesTraitees = reconciliationData.filter(r => r.scannedQuantity > 0).length;

     const progressPercent = totalExpectedArticles > 0 
        ? Math.min(100, Math.round((totalScannedArticles / totalExpectedArticles) * 100))
        : 0;

     // Calculate Custom KPIs
     const variables = {
        Receptions_Completes: progressPercent === 100 ? 1 : 0,
        Total_Receptions: 1,
        Delai_Moyen: 15,
        Cout_Transport: 100,
        Articles_Conformes,
        Anomalies: anomalyCount,
        Quantite_Packing_List: totalExpected,
        Quantite_Recue: totalScannedQty,
        Quantite_Manquante,
        Quantite_En_Plus,
        Total_Lignes: invoiceItems.length,
        Lignes_Conformes,
         Lignes_Ecart,
         Lignes_Traitees: lignesTraitees,
      };

     return { 
         progressPercent, 
         totalScanned: totalScannedQty, 
         totalExpected, 
         paletteCount: uniquePalettes.size, 
         anomalyCount, 
         totalExpectedArticles, 
         totalScannedArticles,
         variables 
     };
  }, [invoiceItems, scannedItems, reconciliationData]);

  // Filtered recent activity for display
  const recentActivityDisplay = useMemo(() => {
      let filtered = [...scannedItems];
      if (appMode === 'DELIVERY' && filterByPalette && currentPalette) {
          filtered = filtered.filter(s => s.paletteId === currentPalette);
      }
      return filtered.sort((a,b) => b.timestamp.getTime() - a.timestamp.getTime()).slice(0, 15);
  }, [scannedItems, filterByPalette, currentPalette, appMode]);

  // Filtered Sessions List for Dashboard
  const filteredSessions = useMemo(() => {
      return sessions.filter(s => s.mode === appMode && (
          s.reference.toLowerCase().includes(sessionSearch.toLowerCase()) ||
          s.thirdParty.toLowerCase().includes(sessionSearch.toLowerCase())
      ) && (statusFilter === 'ALL' || s.status === statusFilter));
  }, [sessions, appMode, sessionSearch, statusFilter]);

  // -- LOAD INITIAL DATA FROM BACKEND ON LOGIN --
  useEffect(() => {
    if (user) {
      const loadInitialData = async () => {
        try {
          const [sessionList, articles, clients, suppliers] = await Promise.all([
            api.sessions.list(),
            api.articles.list().catch(() => []),
            api.clients.list().catch(() => []),
            api.suppliers.list().catch(() => []),
          ]);
          setSessions(sessionList.map(s => ({
            id: s.id,
            reference: s.reference,
            externalDocumentRef: s.external_document_ref || undefined,
            thirdParty: s.third_party_name,
            clientDetails: undefined,
            date: new Date(s.created_at).toISOString().split('T')[0],
            status: s.status as 'DRAFT' | 'VERIFIED' | 'COMPLETED' | 'BLOCKED',
            mode: (s.type === 'DELIVERY' ? 'DELIVERY' : 'RECEPTION') as AppMode,
            totalExpectedQty: s.total_expected_qty || 0,
            totalScannedQty: s.total_scanned_qty || 0,
            anomalyCount: s.anomaly_count || 0,
            items: [],
            scannedItems: [],
          })));
          setArticlesDb(articles.map(a => ({ code: a.code, weight: a.weight || 0 })));
          setClientsDb(clients.map(c => ({ id: c.id, name: c.name, address: c.address || '', phone: c.phone || '', email: c.email || undefined })));
          setSuppliersDb(suppliers.map(s => ({ id: s.id, name: s.name, address: s.address || '', phone: s.phone || '', email: s.email || undefined })));
        } catch (err) {
          console.error('Failed to load initial data:', err);
        }
      };
      loadInitialData();
    }
  }, [user]);

  // -- REFETCH HELPERS FOR SSE --
  const refetchSessions = useCallback(async () => {
    if (!user) return;
    try {
      const sessionList = await api.sessions.list();
      setSessions(prev => {
        const newMap = new Map(sessionList.map(s => [s.id, {
          id: s.id,
          reference: s.reference,
          externalDocumentRef: s.external_document_ref || undefined,
          thirdParty: s.third_party_name,
          clientDetails: undefined,
          date: new Date(s.created_at).toISOString().split('T')[0],
          status: s.status as 'DRAFT' | 'VERIFIED' | 'COMPLETED' | 'BLOCKED',
          mode: (s.type === 'DELIVERY' ? 'DELIVERY' : 'RECEPTION') as AppMode,
          totalExpectedQty: s.total_expected_qty || 0,
          totalScannedQty: s.total_scanned_qty || 0,
          anomalyCount: s.anomaly_count || 0,
          items: [],
          scannedItems: [],
        }]));
        return Array.from(newMap.values());
      });
    } catch (err) {
      // Silent fail on refetch
    }
  }, [user, sessionMeta]);

  const refetchSessionDetail = useCallback(async (sessionId: string) => {
    if (sessionMeta?.id !== sessionId) return;
    try {
      const detail = await api.sessions.get(sessionId);
      const items = detail.invoice_items.map(item => ({
        code: item.code,
        designation: item.designation || '',
        expectedQuantity: item.expected_qty,
        location: item.location || undefined,
        colis: item.colis || undefined,
        orderNumber: item.order_number || undefined,
      }));
      const scans = detail.scanned_items.map(item => ({
        id: item.id,
        code: item.code,
        designation: item.designation || undefined,
        quantity: item.quantity,
        location: item.location || '',
        paletteId: item.palette_id || '',
        orderNumber: item.order_number || undefined,
        timestamp: new Date(item.scanned_at),
        source: (item.source as 'SCAN' | 'MANUAL' | 'CORRECTION') || 'SCAN',
        operator: item.operator || user || '',
      }));
      setInvoiceItems(items);
      setScannedItems(scans);
    } catch (err) {
      // Silent fail
    }
  }, [sessionMeta, user]);

  // -- SSE REAL-TIME EVENTS --
  useSSE({
    onSessionsChanged: refetchSessions,
    onSessionScanned: refetchSessionDetail,
  }, token, 15000);

  // -- HANDLERS --
  const handleLogin = async (username: string, password: string, role: string) => {
    try {
      await login(username, password);
    } catch {
      // Error handled by AuthContext
    }
  };

  const handleSelectMode = (mode: AppMode) => {
    setAppMode(mode);
    setSessionMeta(null); // Reset session
    setInvoiceItems([]);
    setScannedItems([]);
    setIsValidated(false);
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: string) => {
      e.stopPropagation();
      if(!window.confirm("Êtes-vous sûr de vouloir supprimer/archiver cette session ?")) return;
      try {
        await api.sessions.delete(sessionId);
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        toast('Session supprimée avec succès', 'success');
      } catch (err) {
        toast(`Erreur lors de la suppression : ${(err as Error).message}`, 'error');
      }
  };

  const handleToggleBlockSession = async (e: React.MouseEvent, session: SessionMetadata) => {
      e.stopPropagation();
      const newStatus = session.status === 'BLOCKED' ? 'DRAFT' : 'BLOCKED';
      setSessions(prev => prev.map(s => s.id === session.id ? { ...s, status: newStatus } : s));
      try {
        await api.sessions.update(session.id, { status: newStatus });
      } catch (err) {
        console.error('Failed to update session status:', err);
        setSessions(prev => prev.map(s => s.id === session.id ? { ...s, status: session.status } : s));
      }
  };

  const handleCreateSession = async (meta: SessionMetadata, items: InvoiceItem[]) => {
      const newSession: SessionMetadata = {
          ...meta,
          id: Date.now().toString(),
          mode: appMode!,
          items: items,
          scannedItems: []
      };

      if (meta.mode === 'DELIVERY') {
          const foundClient = clientsDb.find(c => c.name === meta.thirdParty);
          newSession.clientDetails = foundClient || {
             id: 'temp', name: meta.thirdParty, address: 'Adresse non renseignee', phone: '-'
          };
      }

      const payload: CreateSessionPayload = {
        type: appMode === 'DELIVERY' ? 'DELIVERY' : 'RECEPTION',
        reference: meta.reference,
        external_document_ref: meta.externalDocumentRef || undefined,
        third_party_name: meta.thirdParty,
        third_party_type: appMode === 'DELIVERY' ? 'client' : 'supplier',
        invoice_items: items.map(item => ({
          code: item.code,
          designation: item.designation,
          expected_qty: item.expectedQuantity,
          order_number: item.orderNumber,
          location: item.location,
          colis: item.colis,
        })),
      };

      const snapshot = [...sessions];
      setSessions(prev => [newSession, ...prev]);

      try {
        setApiLoading(true);
        const created = await api.sessions.create(payload);
        setSessions(prev => prev.map(s => s.id === newSession.id ? { ...s, id: created.id } : s));
        newSession.id = created.id;
        openSession(newSession);
        setShowCreateModal(false);
        toast('Session créée avec succès', 'success');
      } catch (err: any) {
        setSessions(snapshot);
        setApiError(err.message);
        toast(`Erreur : ${err.message}`, 'error');
      } finally {
        setApiLoading(false);
      }
  };

  const openSession = async (session: SessionMetadata) => {
      setApiLoading(true);
      try {
          const detail = await api.sessions.get(session.id);
          
          const items: InvoiceItem[] = detail.invoice_items.map(item => ({
              code: item.code,
              designation: item.designation || '',
              expectedQuantity: item.expected_qty,
              location: item.location || undefined,
              colis: item.colis || undefined,
              orderNumber: item.order_number || undefined,
          }));
          
          const scans: ScannedItem[] = detail.scanned_items.map(item => ({
              id: item.id,
              code: item.code,
              designation: item.designation || undefined,
              quantity: item.quantity,
              location: item.location || '',
              paletteId: item.palette_id || '',
              orderNumber: item.order_number || undefined,
              timestamp: new Date(item.scanned_at),
              source: (item.source as 'SCAN' | 'MANUAL' | 'CORRECTION') || 'SCAN',
              operator: item.operator || user || '',
          }));
          
          const fullSession: SessionMetadata = {
              ...session,
              items,
              scannedItems: scans,
          };
          
          setSessionMeta(fullSession);
          setInvoiceItems(items);
          setScannedItems(scans);
          setIsValidated(session.status === 'COMPLETED' || session.status === 'VERIFIED');
          setActiveTab(Tab.RECEIPT);
          
          if (session.mode === 'RECEPTION') {
              setCurrentPalette('ZONE_RECEPTION');
          } else {
              setCurrentPalette('PAL-001');
          }
          setIsCreatingPalette(false);
      } catch (err) {
          console.error('Failed to load session details:', err);
          setSessionMeta(session);
          setInvoiceItems(session.items);
          setScannedItems(session.scannedItems);
      } finally {
          setApiLoading(false);
      }
  };

  const handleExitSession = async () => {
      if (sessionMeta) {
          try {
            await api.sessions.update(sessionMeta.id, {
              status: isValidated ? 'COMPLETED' : undefined,
            });
          } catch (err) {
            console.error('Failed to save session to backend:', err);
          }

          try {
            const sessionList = await api.sessions.list();
            setSessions(sessionList.map(s => ({
              id: s.id,
              reference: s.reference,
              externalDocumentRef: s.external_document_ref || undefined,
              thirdParty: s.third_party_name,
              clientDetails: undefined,
              date: new Date(s.created_at).toISOString().split('T')[0],
              status: s.status as 'DRAFT' | 'VERIFIED' | 'COMPLETED' | 'BLOCKED',
              mode: (s.type === 'DELIVERY' ? 'DELIVERY' : 'RECEPTION') as AppMode,
              totalExpectedQty: s.total_expected_qty || 0,
              totalScannedQty: s.total_scanned_qty || 0,
              anomalyCount: s.anomaly_count || 0,
              items: [],
              scannedItems: [],
            })));
          } catch (err) {
            console.error('Failed to reload sessions after exit:', err);
          }
      }
      setSessionMeta(null);
  };

  const handleScan = useCallback(async (code: string, qty: number = 1, orderNum?: string) => {
    if (!currentPalette && !isValidated) {
        toast("Veuillez sélectionner ou créer une palette avant de scanner.", 'warning');
        return;
    }

    const refItem = invoiceItems.find(i => i.code === code);

    const newItem: ScannedItem = {
      id: Date.now().toString(),
      code: code,
      designation: refItem?.designation,
      quantity: qty,
      location: refItem?.location || '',
      paletteId: currentPalette || 'UNK',
      orderNumber: orderNum,
      timestamp: new Date(),
      source: 'SCAN',
      operator: user || 'Unknown'
    };

    const snapshot = [...scannedItems];
    setScannedItems(prev => [newItem, ...prev]);
    setSearchQuery('');

    if (sessionMeta) {
      enqueue({
        id: `scan-${sessionMeta.id}-${code}`,
        execute: () => api.sessions.addScan(sessionMeta.id, {
          code,
          quantity: qty,
          order_number: orderNum,
          designation: refItem?.designation,
          location: refItem?.location,
          palette_id: currentPalette || 'UNK',
          source: 'SCAN',
          operator: user || 'Unknown',
        }),
        snapshot,
        rollback: (s: ScannedItem[]) => setScannedItems(s),
      });
    }
  }, [currentPalette, invoiceItems, user, isValidated, sessionMeta, scannedItems, enqueue, toast]);

  const handleUpdateQuantity = async (newTotalQty: number) => {
    if (!editingItem) return;
    const item = { ...editingItem.item };
    const currentQty = editingItem.scannedQuantity;
    const diff = newTotalQty - currentQty;

    if (diff === 0) { setEditingItem(null); return; }

    const correctionItem: ScannedItem = {
        id: Date.now().toString(),
        code: item.code,
        designation: item.designation,
        quantity: diff,
        location: item.location || '',
        paletteId: 'CORRECTION',
        orderNumber: item.orderNumber,
        timestamp: new Date(),
        source: 'CORRECTION',
        operator: user || 'Admin'
    };

    const snapshot = [...scannedItems];
    setScannedItems(prev => [correctionItem, ...prev]);
    setEditingItem(null);

    if (sessionMeta) {
      enqueue({
        id: `correction-${sessionMeta.id}-${item.code}`,
        execute: () => api.sessions.addScan(sessionMeta.id, {
          code: item.code,
          quantity: diff,
          order_number: item.orderNumber,
          designation: item.designation,
          location: item.location,
          palette_id: 'CORRECTION',
          source: 'CORRECTION',
          operator: user || 'Admin',
        }),
        snapshot,
        rollback: (s: ScannedItem[]) => setScannedItems(s),
      });
    }
  };

  const handleValidation = async () => {
      if (isValidated) {
           if (window.confirm("Sauvegarder les mises a jour de cette session cloturee ?")) {
                if (sessionMeta) {
                    try {
                      await api.sessions.update(sessionMeta.id, { status: 'COMPLETED' });
                      setSessions(prev => prev.map(s => s.id === sessionMeta.id ? { ...s, scannedItems: scannedItems, status: 'COMPLETED' } : s));
                      toast("Session mise a jour avec succes.", 'success');
                    } catch (err) {
                      toast(`Erreur : ${(err as Error).message}`, 'error');
                    }
                }
           }
      } else {
           if (window.confirm(`Confirmer et cloturer la session ?`)) {
              const snapshot = { ...sessionMeta! };
              const snapshotValidated = isValidated;
              setIsValidated(true);
              if (sessionMeta) {
                  const updatedMeta = { ...sessionMeta, status: 'COMPLETED' as const };
                  setSessionMeta(updatedMeta);
                  setSessions(prev => prev.map(s => s.id === updatedMeta.id ? { ...s, status: 'COMPLETED' } : s));
                  try {
                    await api.sessions.update(sessionMeta.id, { status: 'COMPLETED' });
                    toast("Session cloturée avec succès.", 'success');
                  } catch (err) {
                    setSessionMeta(snapshot);
                    setIsValidated(snapshotValidated);
                    setSessions(prev => prev.map(s => s.id === snapshot.id ? snapshot as SessionMetadata : s));
                    toast(`Erreur : ${(err as Error).message}`, 'error');
                  }
              }
           }
      }
  };

  const handleGenerateReport = () => {
    setIsGeneratingReport(true);
    setActiveTab(Tab.REPORT);
    const report = generateDiscrepancyReport(reconciliationData, kpiStats.paletteCount);
    setReportContent(report);
    setIsGeneratingReport(false);
  };

  const handleLogout = () => {
    clearQueue();
    handleExitSession();
    logout();
    setSessionMeta(null);
    setAppMode(null);
    setActiveTab(Tab.RECEIPT);
  };
  
  const handleSaveThirdParty = (data: Client | Supplier) => {
      if (appMode === 'DELIVERY') {
          setClientsDb(prev => [...prev.filter(c => c.id !== data.id), data as Client]);
      } else {
          setSuppliersDb(prev => [...prev.filter(s => s.id !== data.id), data as Supplier]);
      }
      setShowThirdPartyModal(false);
  };

  const handlePaletteSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const val = e.target.value;
      if (val === '___NEW___') {
          setIsCreatingPalette(true);
          setCurrentPalette(''); // Clear for input
      } else {
          setCurrentPalette(val);
          setIsCreatingPalette(false);
          setFilterByPalette(true); // Auto-filter when selecting
      }
  };

  const handlePaletteSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (currentPalette.trim()) {
          setIsCreatingPalette(false);
          setFilterByPalette(true);
      }
  };

  // -- PERMISSIONS LOGIC --
  const isMagasinier = userRole === 'Magasinier';

  // -- RENDER: LOGIN SCREEN --
  if (!user) {
    return <LoginScreen onLogin={handleLogin} />;
  }

  // -- RENDER: MODE SELECTION OR CONFIG --
  if (!appMode) {
      if (showConfiguration) {
          return (
             <div className="min-h-screen bg-slate-50 flex flex-col">
                <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shadow-sm z-20 relative">
                   <div className="flex items-center gap-2">
                       <div className="bg-slate-100 p-1.5 rounded-lg">
                           <Settings size={20} className="text-slate-600" />
                       </div>
                       <span className="font-bold text-lg text-slate-800">Configuration Système</span>
                   </div>
                   <button onClick={() => setShowConfiguration(false)} className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors text-sm font-medium">
                       <ArrowLeftRight size={18} />
                       <span className="hidden md:inline">Retour Menu</span>
                   </button>
                </header>
                <div className="flex-1 overflow-y-auto">
                    <ConfigurationScreen rights={rights} setRights={setRights} users={users} setUsers={setUsers} />
                </div>
             </div>
          );
      }
      return <ModeSelectionScreen user={user} onSelectMode={handleSelectMode} onLogout={handleLogout} onOpenConfiguration={() => setShowConfiguration(true)} />;
  }

  // -- RENDER: SESSION DASHBOARD (LIST) --
  if (!sessionMeta) {
    return (
        <div className="min-h-screen bg-slate-50 flex flex-col">
            <header className="h-16 bg-white border-b border-slate-200 flex items-center justify-between px-6 shadow-sm z-20 relative">
                 <div className="flex items-center gap-2">
                    <div className={`${uiConfig.bgColor} p-1.5 rounded-lg`}>
                        <uiConfig.mainIcon size={20} className="text-white" />
                    </div>
                    <span className="font-bold text-lg text-slate-800">{uiConfig.headerTitle}</span>
                 </div>
                 
                 {/* Right Actions */}
                 <div className="flex items-center gap-3">
                    {hasRight('manage_articles') && (
                        <button onClick={() => setShowArticleDb(true)} className="flex items-center gap-2 text-slate-600 hover:text-sky-600 px-3 py-1.5 rounded-lg hover:bg-sky-50 transition-colors text-sm font-medium">
                            <Database size={18} />
                            <span className="hidden md:inline">Base Articles</span>
                        </button>
                    )}
                    {hasRight(appMode === 'DELIVERY' ? 'manage_clients' : 'manage_suppliers') && (
                        <button onClick={() => setShowThirdPartyModal(true)} className="flex items-center gap-2 text-slate-600 hover:text-sky-600 px-3 py-1.5 rounded-lg hover:bg-sky-50 transition-colors text-sm font-medium">
                            <Users size={18} />
                            <span className="hidden md:inline">{appMode === 'DELIVERY' ? 'Gérer Clients' : 'Gérer Fournisseurs'}</span>
                        </button>
                    )}
                    
                    <button 
                         onClick={() => setAppMode(null)} 
                         className="flex items-center gap-2 text-slate-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors text-sm font-medium"
                     >
                         <ArrowLeftRight size={18} />
                         <span className="hidden md:inline">Changer Module</span>
                     </button>
                    
                     <div className="h-6 w-px bg-slate-200 mx-1"></div>
                     <button onClick={handleLogout} className="flex items-center gap-2 text-slate-500 hover:text-rose-600 px-3 py-1.5 rounded-lg hover:bg-rose-50 transition-colors text-sm font-medium">
                        <LogOut size={18} />
                        <span className="hidden md:inline">Déconnexion</span>
                     </button>
                 </div>
            </header>

            <div className="flex-1 p-8 max-w-6xl mx-auto w-full">
                {appMode === 'RECEPTION' && hasRight('view_dashboard') && <MainDashboard sessions={sessions} />}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
                    <div>
                      <h1 className="text-2xl font-bold text-slate-900">Activité des Sessions</h1>
                      <p className="text-slate-500">Gérez vos sessions de {uiConfig.moduleName.toLowerCase()}.</p>
                  </div>
                  <div className="flex gap-2">
                    {hasRight('delete_session') && (
                        <button 
                            onClick={() => {
                                if(window.confirm("Êtes-vous sûr de vouloir tout réinitialiser ?")) {
                                    setSessions([]);
                                }
                            }}
                            className="px-4 py-3 bg-white text-rose-600 border border-rose-200 hover:bg-rose-50 rounded-xl font-bold shadow-sm transition-all flex items-center gap-2"
                        >
                            <Trash2 size={20} />
                            <span>Réinitialiser Hebdo</span>
                        </button>
                    )}
                    {hasRight('create_session') && (
                        <button 
                            onClick={() => setShowCreateModal(true)}
                            className={`px-6 py-3 ${uiConfig.bgColor} hover:opacity-90 text-white rounded-xl font-bold shadow-lg ${uiConfig.shadowColor} transition-all flex items-center gap-2`}
                        >
                            <PlusCircle size={20} />
                            <span>{uiConfig.createBtnText}</span>
                        </button>
                    )}
                  </div>
                </div>

                {/* Session List */}
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 bg-slate-50 flex gap-4 items-center">
                         <div className="relative flex-1 max-w-sm">
                            <Search size={18} className="absolute top-3 left-3 text-slate-400" />
                            <input 
                                type="text" 
                                placeholder="Rechercher référence ou tiers..."
                                value={sessionSearch}
                                onChange={(e) => setSessionSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500"
                            />
                         </div>
                    </div>
                    
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="text-xs font-bold text-slate-500 uppercase bg-slate-50 border-b border-slate-200">
                                    <th className="px-6 py-4">Référence</th>
                                    <th className="px-6 py-4">{appMode === 'DELIVERY' ? 'Client' : 'Fournisseur'}</th>
                                    <th className="px-6 py-4">Date</th>
                                    <th className="px-6 py-4">Progression</th>
                                    <th className="px-6 py-4 text-center">Statut</th>
                                    <th className="px-6 py-4 text-right">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {filteredSessions.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                                            {sessions.length === 0 
                                                ? `Aucune session créée. Cliquez sur "${uiConfig.createBtnText}" pour commencer.`
                                                : "Aucune session ne correspond à votre recherche."}
                                        </td>
                                    </tr>
                                ) : (
                                    filteredSessions.map(session => {
                                        // Calc progress from API data
                                        const totalExpected = session.totalExpectedQty || 0;
                                        const totalScanned = session.totalScannedQty || 0;
                                        const percent = totalExpected > 0 ? Math.round((totalScanned / totalExpected) * 100) : 0;
                                        
                                        return (
                                            <tr key={session.id} className="hover:bg-slate-50 transition-colors group cursor-pointer" onClick={() => openSession(session)}>
                                                <td className="px-6 py-4">
                                                    <div className="font-bold text-slate-800">{session.reference}</div>
                                                    {session.externalDocumentRef && (
                                                        <div className="text-xs text-slate-500 font-medium mt-0.5" title="Réf. Externe">{session.externalDocumentRef}</div>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-slate-600">
                                                    {session.thirdParty}
                                                </td>
                                                <td className="px-6 py-4 text-slate-500">
                                                    <div className="flex items-center gap-2">
                                                        <Calendar size={14} />
                                                        {new Date(session.date).toLocaleDateString()}
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 w-48">
                                                    <div className="flex items-center gap-2 mb-1">
                                                        <span className="text-xs font-bold text-slate-700">{percent}%</span>
                                                        <span className="text-[10px] text-slate-400">({totalScanned}/{totalExpected})</span>
                                                    </div>
                                                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                                        <div className={`h-full rounded-full ${uiConfig.bgColor}`} style={{ width: `${Math.min(percent, 100)}%` }}></div>
                                                    </div>
                                                </td>
                                                <td className="px-6 py-4 text-center">
                                                    {session.status === 'COMPLETED' ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                                            <CheckCheck size={12} className="mr-1" /> Clôturé
                                                        </span>
                                                    ) : session.status === 'BLOCKED' ? (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                                                            <Lock size={12} className="mr-1" /> Bloqué
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                                            <Clock size={12} className="mr-1" /> En Cours
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="px-6 py-4 text-right">
                                                    <div className="flex items-center justify-end gap-2">
                                                        {hasRight('block_session') && (
                                                            <button title={session.status === 'BLOCKED' ? 'Débloquer' : 'Bloquer'} onClick={(e) => handleToggleBlockSession(e, session)} className={`p-2 bg-white border border-slate-200 rounded-lg transition-colors shadow-sm ${session.status === 'BLOCKED' ? 'text-rose-500 hover:text-rose-700 hover:border-rose-300' : 'text-slate-400 hover:text-orange-500 hover:border-orange-300'}`}>
                                                                <Lock size={16} />
                                                            </button>
                                                        )}
                                                        {hasRight('delete_session') && (
                                                            <button title="Archiver/Annuler" onClick={(e) => handleDeleteSession(e, session.id)} className="p-2 bg-white border border-slate-200 text-slate-400 rounded-lg hover:text-red-600 hover:border-red-200 transition-colors shadow-sm">
                                                                <X size={16} />
                                                            </button>
                                                        )}
                                                        <button title="Ouvrir Session" className="p-2 bg-indigo-50 border border-indigo-100 text-indigo-600 rounded-lg hover:bg-indigo-600 hover:text-white transition-colors shadow-sm">
                                                            <ChevronRight size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            
            {showCreateModal && (
                <CreateSessionModal 
                    mode={appMode}
                    clients={clientsDb}
                    suppliers={suppliersDb}
                    onClose={() => setShowCreateModal(false)} 
                    onCreate={handleCreateSession} 
                    canImport={hasRight('import_invoice')}
                />
            )}
            
            {showArticleDb && (
                <ArticleDatabaseModal 
                    articles={articlesDb}
                    onUpdate={setArticlesDb}
                    onClose={() => setShowArticleDb(false)}
                />
            )}

            {showThirdPartyModal && (
                <ThirdPartyModal 
                    type={appMode === 'DELIVERY' ? 'CLIENT' : 'SUPPLIER'}
                    onSave={handleSaveThirdParty}
                    onClose={() => setShowThirdPartyModal(false)}
                />
            )}
        </div>
    );
  }

  // -- RENDER: MAIN APP WORKSPACE --
  return (
    <div className="min-h-screen flex bg-slate-50 pb-20 md:pb-0">
      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative bg-slate-50">
        <header className="bg-white border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between px-4 py-3 md:px-8 md:h-20 shadow-sm z-30">
          <div>
              <div className="flex items-center gap-2">
                <div className={`hidden md:flex ${uiConfig.bgColor} p-1.5 rounded-md`}>
                   <uiConfig.mainIcon size={18} className="text-white" />
                </div>
                <h1 className="text-lg md:text-xl font-bold text-slate-800">
                    {activeTab === Tab.RECEIPT && uiConfig.headerTitle}
                    {activeTab === Tab.CONFIGURATION && 'Configuration Système'}
                </h1>
                <div className="flex items-center gap-2">
                    <span className={`text-xs px-2 py-1 rounded border font-medium ${uiConfig.bgLight} ${uiConfig.themeColor} ${uiConfig.borderColor}`}>
                        {sessionMeta.reference}
                    </span>
                    {sessionMeta.externalDocumentRef && (
                        <span className={`text-xs px-2 py-1 rounded border font-medium bg-slate-100 text-slate-600 border-slate-200`}>
                            {sessionMeta.externalDocumentRef}
                        </span>
                    )}
                </div>
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5 md:ml-9">
                  <uiConfig.thirdPartyIcon size={10} /> {sessionMeta.thirdParty} 
                  <span className="mx-1">•</span>
                  {sessionMeta.date}
              </p>
          </div>
          
          <div className="flex items-center gap-2 mt-3 md:mt-0">
             {/* Palette Status Display in Header (Only for Delivery) */}
             {appMode === 'DELIVERY' && (
                 <div className="text-right mr-3 hidden md:block border-r border-slate-200 pr-4">
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">Palette Active</p>
                    <p className={`text-sm font-bold ${currentPalette ? uiConfig.themeColor : 'text-slate-300'}`}>
                        {currentPalette || 'Aucune'}
                    </p>
                 </div>
             )}

             {isValidated ? (
                 <span className="px-3 py-1.5 bg-emerald-100 text-emerald-700 font-bold rounded-lg border border-emerald-200 flex items-center gap-2 text-xs md:text-sm">
                     <CheckCheck size={16} /> Clôturé
                 </span>
             ) : (
                <span className="px-3 py-1.5 bg-slate-100 text-slate-600 font-bold rounded-lg border border-slate-200 flex items-center gap-2 text-xs md:text-sm">
                     <Clock size={16} /> En Cours
                 </span>
             )}
             
             {hasRight('export_data') && (
                 <button onClick={() => {
                     const reportData = reconciliationData.map(r => ({
                         Code: r.item.code,
                         Designation: r.item.designation,
                         Attendu: r.item.expectedQuantity,
                         Realise: r.scannedQuantity,
                         Ecart: r.diff,
                         Statut: r.status
                     }));
                     const worksheet = XLSX.utils.json_to_sheet(reportData);
                     if(worksheet) {
                         const workbook = XLSX.utils.book_new();
                         XLSX.utils.book_append_sheet(workbook, worksheet, 'Rapport');
                         XLSX.writeFile(workbook, `Rapport_${sessionMeta.reference}.xlsx`);
                     } else {
                         toast("Erreur lors de l'export.", 'error');
                     }
                  }} className="hidden md:flex items-center gap-2 text-slate-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-indigo-50 transition-colors text-sm font-medium">
                      <FileText size={16} />
                      <span>Exporter (Excel)</span>
                  </button>
              )}

              {hasRight('generate_report') && (
                  <button onClick={handleGenerateReport} className="hidden md:flex items-center gap-2 text-slate-500 hover:text-indigo-600 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-indigo-50 transition-colors text-sm font-medium">
                      <FileText size={16} />
                      <span>Générer Rapport</span>
                  </button>
              )}

              <button onClick={handleExitSession} className="hidden md:flex items-center gap-2 text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors text-sm font-medium">
                 <Home size={16} />
                 <span>Liste Sessions</span>
             </button>
             <button onClick={handleExitSession} className="md:hidden text-slate-400 p-1">
                 <Home size={20} />
             </button>
             
             <div className="w-px h-8 bg-slate-200 mx-1 hidden md:block"></div>
             
             <div className="hidden md:flex items-center gap-2 ml-1">
                <div className={`w-8 h-8 rounded-full ${uiConfig.bgColor} flex items-center justify-center text-xs font-bold text-white`}>
                    {user.substring(0,2).toUpperCase()}
                </div>
                <button onClick={handleLogout} className="text-slate-400 hover:text-rose-500 p-1.5 rounded-lg hover:bg-rose-50 transition-colors" title="Déconnexion">
                    <LogOut size={18} />
                </button>
             </div>
          </div>
        </header>

        <div className="flex-1 overflow-auto p-4 md:p-8">
          
          {activeTab === Tab.RECEIPT && hasRight('view_stats') && (
            <StatsCards stats={kpiStats} mode={appMode} />
          )}

          {activeTab === Tab.RECEIPT && (
            <div className="flex flex-col lg:flex-row gap-6 h-auto min-h-0 lg:h-[calc(100%-140px)]">
              {/* Left Column: Input */}
              <div className="w-full lg:w-1/3 flex flex-col gap-4">
                
                {/* Palette Management Input - ONLY FOR DELIVERY */}
                {appMode === 'DELIVERY' && hasRight('edit_quantities') && (
                    <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200">
                        <div className="flex justify-between items-center mb-1">
                            <label className="text-xs font-bold text-slate-500 uppercase block">{uiConfig.paletteLabel}</label>
                            {/* Only show Print button in Delivery mode */}
                            {currentPalette && hasRight('export_data') && (
                                <button 
                                    onClick={() => setShowPackingList(true)}
                                    className="flex items-center gap-1 text-[10px] bg-sky-100 text-sky-700 px-2 py-1 rounded-full font-bold hover:bg-sky-200 transition-colors"
                                >
                                    <Printer size={12} />
                                    Liste de Colisage
                                </button>
                            )}
                        </div>
                        
                        {/* PALETTE SELECTOR / CREATOR */}
                        {isCreatingPalette || activePalettes.length === 0 ? (
                            <form onSubmit={handlePaletteSubmit} className="flex gap-2 animate-in fade-in slide-in-from-left-2">
                                <div className="relative flex-1">
                                    <Box size={18} className="absolute top-3 left-3 text-slate-400" />
                                    <input 
                                        autoFocus
                                        type="text" 
                                        value={currentPalette}
                                        onChange={(e) => setCurrentPalette(e.target.value.toUpperCase())}
                                        className="block w-full pl-10 pr-3 py-2 bg-white border border-indigo-500 rounded-lg focus:ring-2 focus:ring-indigo-500 font-bold text-slate-800"
                                        placeholder="Nom de la nouvelle palette..."
                                        disabled={isValidated}
                                    />
                                </div>
                                <button 
                                    type="submit"
                                    className="px-3 py-2 bg-indigo-600 text-white rounded-lg font-bold hover:bg-indigo-700"
                                >
                                    OK
                                </button>
                                {activePalettes.length > 0 && (
                                    <button 
                                        type="button" 
                                        onClick={() => {
                                            setIsCreatingPalette(false);
                                            if(!currentPalette && activePalettes.length > 0) setCurrentPalette(activePalettes[0]);
                                        }}
                                        className="p-2 text-slate-400 hover:bg-slate-100 rounded-lg"
                                    >
                                        <X size={20} />
                                    </button>
                                )}
                            </form>
                        ) : (
                            <div className="relative">
                                <Box size={18} className="absolute top-3 left-3 text-slate-400 pointer-events-none" />
                                <select 
                                    value={currentPalette}
                                    onChange={handlePaletteSelect}
                                    className="block w-full pl-10 pr-10 py-2 bg-white border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 font-bold text-slate-800 appearance-none cursor-pointer"
                                    disabled={isValidated}
                                >
                                    {activePalettes.map(p => (
                                        <option key={p} value={p}>{p}</option>
                                    ))}
                                    <option value="___NEW___" className="text-indigo-600 font-bold bg-indigo-50">+ Nouvelle Palette...</option>
                                </select>
                                <div className="absolute inset-y-0 right-0 flex items-center px-3 pointer-events-none text-slate-500">
                                    <ChevronDown size={16} />
                                </div>
                            </div>
                        )}
                        
                        <div className="flex items-center justify-between mt-2">
                            <p className="text-xs text-slate-400">Assignez une palette avant de scanner.</p>
                            <label className="flex items-center gap-1.5 cursor-pointer">
                                <input 
                                    type="checkbox" 
                                    checked={filterByPalette} 
                                    onChange={(e) => setFilterByPalette(e.target.checked)}
                                    className="w-3.5 h-3.5 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                                />
                                <span className="text-[10px] font-medium text-slate-600">Filtrer vue</span>
                            </label>
                        </div>
                    </div>
                )}

                {/* Main Input: Scanner */}
                {hasRight('scan_items') && (
                    <BarcodeScanner 
                        items={invoiceItems}
                        onScan={handleScan} 
                        onSearch={setSearchQuery}
                        disabled={isValidated} 
                    />
                )}
                
                <div className="text-[10px] text-slate-400 text-center -mt-2 mb-2">
                    Format attendu: CodeCable;NuméroOrdre;Quantité
                </div>

                {/* Recent Activity */}
                <div className="flex-1 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-[200px]">
                  <div className="p-3 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                    <h3 className="font-semibold text-slate-700 text-sm">Activité Récente</h3>
                    {appMode === 'DELIVERY' && filterByPalette && currentPalette && (
                         <span className="text-[10px] bg-slate-200 px-2 py-0.5 rounded text-slate-600 font-bold">{currentPalette}</span>
                    )}
                  </div>
                  <div className="overflow-auto flex-1 custom-scrollbar">
                    {recentActivityDisplay.length === 0 ? (
                      <div className="p-8 text-center text-slate-400 text-xs">
                          {appMode === 'DELIVERY' && filterByPalette ? "Aucun scan sur cette palette." : "Aucun article scanné."}
                      </div>
                    ) : (
                      <ul className="divide-y divide-slate-100">
                        {recentActivityDisplay.map((item) => (
                          <li key={item.id} className="p-3 hover:bg-slate-50 flex justify-between items-center text-sm">
                            <div className="overflow-hidden mr-2">
                                <span className="font-bold text-slate-800 block truncate">{item.code}</span>
                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                    {item.paletteId !== 'ZONE_RECEPTION' && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 text-amber-600 text-[10px] font-medium border border-amber-100">
                                            {item.paletteId}
                                        </span>
                                    )}
                                    {item.orderNumber && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-medium border border-blue-100">
                                            #{item.orderNumber}
                                        </span>
                                    )}
                                </div>
                            </div>
                            <span className={`text-sm font-bold ${item.quantity > 0 ? uiConfig.themeColor : 'text-rose-600'}`}>
                                {item.quantity > 0 ? '+' : ''}{item.quantity}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column: Table */}
              <div className="w-full lg:w-2/3 flex flex-col gap-4 lg:h-full">
                <div className="flex-1 min-h-[300px] lg:min-h-0 relative">
                    {appMode === 'DELIVERY' && filterByPalette && currentPalette && (
                         <div className="absolute top-4 right-16 z-10">
                             <div className="flex items-center gap-1 bg-indigo-50 text-indigo-700 px-2 py-1 rounded text-xs font-bold border border-indigo-100 shadow-sm">
                                 <Filter size={12} />
                                 Filtre: {currentPalette}
                             </div>
                         </div>
                    )}
                    <ReconciliationTable 
                        data={reconciliationData} 
                        onEdit={(row) => canEdit && setEditingItem(row)}
                        readOnly={!canEdit}
                    />
                </div>
                
                {reconciliationData.length > 0 && (
                     <div className="flex justify-end pt-2 pb-6 md:pb-0">
                        {isValidated ? (
                            !hasRight('edit') ? (
                                <button 
                                    disabled
                                    className="w-full md:w-auto px-6 py-3 bg-emerald-100 text-emerald-600 rounded-xl font-bold shadow-none flex items-center justify-center gap-2 cursor-not-allowed border border-emerald-200"
                                >
                                    <CheckCheck size={20} />
                                    <span>Session Clôturée</span>
                                </button>
                            ) : (
                                <div className="flex gap-2 w-full md:w-auto">
                                    {hasRight('edit_quantities') && kpiStats.anomalyCount > 0 && (
                                        <button className="flex-1 md:flex-none px-4 py-3 bg-white text-orange-600 border border-orange-200 hover:bg-orange-50 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2">
                                            <AlertCircle size={20} />
                                            <span>Traiter Manquants</span>
                                        </button>
                                    )}
                                    {hasRight('change_status') && appMode === 'DELIVERY' && (
                                        <button className="flex-1 md:flex-none px-4 py-3 bg-white text-sky-600 border border-sky-200 hover:bg-sky-50 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2">
                                            <Truck size={20} />
                                            <span>Livrer</span>
                                        </button>
                                    )}
                                    {hasRight('change_status') && appMode === 'RECEPTION' && (
                                        <button className="flex-1 md:flex-none px-4 py-3 bg-white text-indigo-600 border border-indigo-200 hover:bg-indigo-50 rounded-xl font-bold shadow-sm transition-all flex items-center justify-center gap-2">
                                            <Package size={20} />
                                            <span>Entrée Stock</span>
                                        </button>
                                    )}
                                    {hasRight('change_status') && (
                                        <button 
                                            onClick={handleValidation}
                                            className="flex-1 md:flex-none px-6 py-3 bg-indigo-600 text-white rounded-xl font-bold shadow-lg hover:bg-indigo-700 transition-all flex items-center justify-center gap-2"
                                        >
                                            <Save size={20} />
                                            <span>Mettre à jour</span>
                                        </button>
                                    )}
                                </div>
                            )
                        ) : hasRight('change_status') && (
                            <button 
                                onClick={handleValidation}
                                className={`w-full md:w-auto px-6 py-3 ${uiConfig.bgColor} hover:opacity-90 text-white rounded-xl font-bold shadow-lg ${uiConfig.shadowColor} transition-all flex items-center justify-center gap-2`}
                            >
                                <CheckCheck size={20} />
                                {uiConfig.validateBtn}
                            </button>
                        )}
                     </div>
                )}
              </div>
            </div>
          )}

          {activeTab === Tab.REPORT && (
            <div className="max-w-4xl mx-auto">
              <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`${uiConfig.bgColor} p-2 rounded-lg`}>
                      <FileText size={20} className="text-white" />
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-800">Rapport de Réception</h2>
                      <p className="text-xs text-slate-500">{sessionMeta.reference} — {sessionMeta.thirdParty}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {hasRight('export_data') && (
                      <button
                        onClick={() => {
                          const blob = new Blob([reportContent], { type: 'text/plain;charset=utf-8' });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `Rapport_${sessionMeta.reference}.txt`;
                          a.click();
                          URL.revokeObjectURL(url);
                        }}
                        className={`flex items-center gap-2 px-3 py-2 ${uiConfig.bgColor} text-white rounded-lg text-sm font-medium hover:opacity-90 transition-opacity`}
                      >
                        <FileText size={16} />
                        Télécharger (.txt)
                      </button>
                    )}
                    <button
                      onClick={() => setActiveTab(Tab.RECEIPT)}
                      className="flex items-center gap-2 px-3 py-2 bg-slate-100 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-200 transition-colors"
                    >
                      <ArrowLeftRight size={16} />
                      Retour
                    </button>
                  </div>
                </div>
                <div className="p-6">
                  {reportContent ? (
                    <pre className="whitespace-pre-wrap font-mono text-sm text-slate-700 bg-slate-50 rounded-lg p-4 border border-slate-100 leading-relaxed">
                      {reportContent}
                    </pre>
                  ) : (
                    <div className="text-center py-12 text-slate-400">
                      <FileText size={48} className="mx-auto mb-4 opacity-50" />
                      <p className="text-lg font-medium">Aucun rapport généré</p>
                      <p className="text-sm mt-1">Scannez des articles puis cliquez sur "Générer le rapport"</p>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-6 bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-bold text-slate-600 uppercase">Résumé des écarts</h3>
                </div>
                <div className="divide-y divide-slate-100">
                  {reconciliationData.filter(r => r.status !== 'MATCH').length === 0 ? (
                    <div className="p-6 text-center text-emerald-600">
                      <CheckCheck size={32} className="mx-auto mb-2" />
                      <p className="font-medium">Aucun écart détecté</p>
                      <p className="text-sm text-slate-500 mt-1">La réception est conforme à la facture</p>
                    </div>
                  ) : (
                    reconciliationData.filter(r => r.status !== 'MATCH').map((r, i) => (
                      <div key={i} className="px-6 py-4 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <span className={`w-2 h-2 rounded-full ${
                            r.status === 'MISSING' ? 'bg-rose-500' :
                            r.status === 'PARTIAL' ? 'bg-amber-500' :
                            'bg-blue-500'
                          }`} />
                          <div>
                            <p className="text-sm font-medium text-slate-800">{r.item.code}</p>
                            <p className="text-xs text-slate-500">{r.item.designation}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-bold text-slate-800">
                            {r.scannedQuantity} / {r.item.expectedQuantity}
                          </p>
                          <p className={`text-xs font-medium ${
                            r.status === 'MISSING' ? 'text-rose-600' :
                            r.status === 'PARTIAL' ? 'text-amber-600' :
                            'text-blue-600'
                          }`}>
                            {r.status === 'EXTRA' ? `+${r.diff}` : r.diff}
                          </p>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Mobile Nav */}
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around items-center h-16 z-40">
            <button onClick={() => setActiveTab(Tab.RECEIPT)} className={`flex flex-col items-center justify-center w-full h-full ${activeTab === Tab.RECEIPT ? uiConfig.themeColor : 'text-slate-400'}`}>
                <ListChecks size={24} />
            </button>
            <button onClick={handleExitSession} className={`flex flex-col items-center justify-center w-full h-full text-slate-400 border-l border-slate-100 bg-slate-50`}>
                 <Home size={24} className="text-slate-500" />
            </button>
            <button onClick={handleLogout} className={`flex flex-col items-center justify-center w-full h-full text-rose-500 border-l border-rose-100 bg-rose-50`}>
                 <LogOut size={24} className="text-rose-600" />
            </button>
        </div>
        
        {/* Modals */}
        {editingItem && (
            <EditQuantityModal 
                data={editingItem} 
                onClose={() => setEditingItem(null)} 
                onSave={handleUpdateQuantity} 
            />
        )}
        {showPackingList && sessionMeta && sessionMeta.clientDetails && (
            <PackingList 
                client={sessionMeta.clientDetails}
                paletteNumber={currentPalette}
                referenceFacture={sessionMeta.reference}
                scannedItems={scannedItems}
                articlesDb={articlesDb}
                onClose={() => setShowPackingList(false)}
            />
        )}
      </main>
    </div>
  );
}

