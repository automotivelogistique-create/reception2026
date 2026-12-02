import React, { useState, useMemo, useCallback, useEffect, useRef, Suspense, lazy } from 'react';
import { LayoutDashboard, ListChecks, FileText, CheckCheck, LogOut, PlusCircle, Home, Truck, Box, Package, PackageCheck, Database, Users, Printer, Filter, ChevronDown, X, ArrowLeftRight, Clock, ChevronRight, Search, MoreHorizontal, Calendar, PlayCircle, Lock, AlertCircle, AlertTriangle, Save, Settings, Trash2, ShieldAlert } from 'lucide-react';
import { StatsCards } from './components/StatsCards';
import { EditQuantityModal } from './components/EditQuantityModal';
import { LoginScreen } from './components/LoginScreen';
import { CreateSessionModal } from './components/CreateReceptionModal';
import { PackingList } from './components/PackingList';
import { useMediaQuery } from './hooks/useMediaQuery';
import { InvoiceItem, ScannedItem, ReconciliationStatus, Tab, SessionMetadata, AppMode, Article, Client, Supplier, Role, ReliquatLineDecision, QcProcedure, QualityRedListEntry } from './types';
import { generateDiscrepancyReport } from './services/reportGenerator';
import { api, setAuthToken, clearAuthToken, getAuthToken, SessionApi, SessionDetailApi, InvoiceItemApi, ScannedItemApi, CreateSessionPayload } from './services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { useAuth } from './AuthContext';
import { useOfflineSync } from './hooks/useOfflineSync';
import { SyncStatusBadge } from './components/SyncStatusBadge';
import { db } from './services/db';
import { generateId } from './utils/idGenerator';
import type { ScannedItemRecord, MutationRecord } from './types/offline';
import { useSSE } from './hooks/useSSE';
import { useToast } from './components/Toast';
import * as XLSX from 'xlsx';

const ArticleDatabaseModal = lazy(() => import('./components/ArticleDatabaseModal'));
const ThirdPartyModal = lazy(() => import('./components/ThirdPartyModal'));
const ModeSelectionScreen = lazy(() => import('./components/ModeSelectionScreen'));
const ConfigurationScreen = lazy(() => import('./components/ConfigurationScreen'));
const ReliquatReportPanel = lazy(() => import('./components/ReliquatReportPanel'));
const ReceptionWorkspace = lazy(() => import('./components/ReceptionWorkspace'));
const PreparationModule = lazy(() => import('./preparation/PreparationModule'));
const QualityModule = lazy(() => import('./components/QualityModule'));
const MainDashboard = lazy(() => import('./components/MainDashboard'));

// Barrière étanche contre la ré-entrée du chargement initial des données
let initialDataLoadedGlobally = false;

export default function App() {
  const { user, token, userRole, setUserRole, hasRight, rights, setRights, users, setUsers, login, logout, isLoading: authLoading, error: authError } = useAuth();
  const [syncState, syncActions] = useOfflineSync();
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
  const canEdit = hasRight('modifier_quantites_lignes');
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
  const [reliquatDecisions, setReliquatDecisions] = useState<Record<string, ReliquatLineDecision>>({});
  const [reliquatReportStatus, setReliquatReportStatus] = useState<'DRAFT' | 'FINALIZED'>('DRAFT');
  const [redList, setRedList] = useState<string[]>([]);
  const [redListEntries, setRedListEntries] = useState<QualityRedListEntry[]>([]);
  const initialDataLoadedRef = useRef(false);
  const mountedRef = useRef(true);

  const isDesktop = useMediaQuery('(min-width: 1024px)');

  // Nettoyer tout hash résiduel (ex: #/sessions d'un autre projet) au montage
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  // 恢复离线数据：当 sessionMeta 存在时，从 Dexie 加载本地记录
  useEffect(() => {
    if (!sessionMeta?.id) return;
    const restore = async () => {
      try {
        const localScans = await db.scannedItems.where('session_id').equals(sessionMeta.id).toArray();
        if (localScans.length === 0) return;
        const existingIds = new Set(scannedItems.map(s => s.id));
        const recovered: ScannedItem[] = [];
        for (const rec of localScans) {
          if (existingIds.has(rec.id)) continue;
          recovered.push({
            id: rec.id,
            code: rec.code,
            designation: (rec as any).designation || undefined,
            quantity: (rec as any).quantity ?? 1,
            location: (rec as any).location || '',
            paletteId: (rec as any).palette_id || 'UNK',
            orderNumber: (rec as any).order_number || undefined,
            timestamp: new Date(rec.timestamp),
            source: ((rec as any).source as 'SCAN'|'MANUAL'|'CORRECTION') || 'SCAN',
            operator: (rec as any).operator || user || '',
            requiresQC: (rec as any).requires_qc || false,
            qcStatus: (rec as any).qc_status as 'pending'|'approved'|'rejected'|undefined,
            qcCheckedBy: (rec as any).qc_checked_by || undefined,
            qcCheckedAt: (rec as any).qc_checked_at || undefined,
            nonConformityType: (rec as any).non_conformity_type || undefined,
            decisionType: (rec as any).decision_type || undefined,
            rejectedQuantity: (rec as any).rejected_quantity || undefined,
            conformingQuantity: (rec as any).conforming_quantity || undefined,
            nonConformingQuantity: (rec as any).non_conforming_quantity || undefined,
            qcProcedure: (rec as any).qc_procedure || undefined,
            qcReleased: (rec as any).qc_released || false,
            qcReleasedAt: (rec as any).qc_released_at || undefined,
            qcReleasedBy: (rec as any).qc_released_by || undefined,
          });
        }
        if (recovered.length > 0) {
          setScannedItems(prev => [...recovered, ...prev]);
        }
      } catch (_) {}
    };
    restore();
  }, [sessionMeta?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const initialDataLoadingRef = useRef(false);

  useEffect(() => {
    if (!user || initialDataLoadedGlobally || initialDataLoadingRef.current) return;

    initialDataLoadingRef.current = true;
    initialDataLoadedGlobally = true;
    initialDataLoadedRef.current = true; // Set immediately to prevent re-entry

    const abortController = new AbortController();

    const loadInitialData = async () => {
      try {
        const [sessionList, articles, clients, suppliers] = await Promise.all([
          api.sessions.list(),
          api.articles.list().catch(() => []),
          api.clients.list().catch(() => []),
          api.suppliers.list().catch(() => []),
        ]);
        if (!mountedRef.current || abortController.signal.aborted) return;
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
      } catch (err) {
        if (!abortController.signal.aborted) {
          console.error('Failed to load initial data:', err);
        }
      } finally {
        initialDataLoadingRef.current = false;
      }
    };
    loadInitialData();

    return () => {
      abortController.abort();
    };
  }, [user]);

  // Cleanup mounted ref on unmount
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // -- REFETCH HELPERS FOR SSE --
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
        requiresQC: item.qc_required || false,
        qcStatus: item.qc_status as 'pending' | 'approved' | 'rejected' | undefined,
        qcCheckedBy: item.qc_checked_by || undefined,
        qcCheckedAt: item.qc_checked_at || undefined,
        nonConformityType: item.non_conformity_type || undefined,
        decisionType: item.decision_type || undefined,
        rejectedQuantity: item.rejected_quantity || undefined,
      }));
      setInvoiceItems(items);
      setScannedItems(scans);
    } catch (err) {
      // Silent fail
    }
  }, [sessionMeta, user]);

  const refetchSessions = useCallback(async (changedSessionId?: string) => {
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
    if (changedSessionId && changedSessionId === sessionMeta?.id) {
      await refetchSessionDetail(changedSessionId);
    }
  }, [user, sessionMeta, refetchSessionDetail]);

  // -- SSE REAL-TIME EVENTS --
  useSSE({
    onSessionsChanged: refetchSessions,
    onSessionScanned: refetchSessionDetail,
  }, token, 30000); // 30s safety polling (reduced from 15s)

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
              requiresQC: item.qc_required || false,
              qcStatus: item.qc_status as 'pending' | 'approved' | 'rejected' | undefined,
              qcCheckedBy: item.qc_checked_by || undefined,
              qcCheckedAt: item.qc_checked_at || undefined,
              nonConformityType: item.non_conformity_type || undefined,
              decisionType: item.decision_type || undefined,
              rejectedQuantity: item.rejected_quantity || undefined,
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
          try {
            const list = await api.quality.listRedList();
            setRedList(list.map(e => e.article_code.toUpperCase()));
          } catch (_) {}
          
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

    // qc_required est maintenant déterminé par le backend via la réponse du scan
    // On laisse requiresQC à false initialement, il sera mis à jour via la réponse API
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
      operator: user || 'Unknown',
      requiresQC: false,
      qcStatus: undefined,
    };

    const snapshot = [...scannedItems];
    setScannedItems(prev => [newItem, ...prev]);
    setSearchQuery('');

    if (sessionMeta) {
      // 写入本地 Dexie
      const recordId = generateId();
      await db.scannedItems.add({
        id: recordId,
        session_id: sessionMeta.id,
        code: code,
        action: 'scan',
        ...newItem,
        timestamp: Date.now(),
      });
      // 入队同步任务
      await syncActions.enqueueMutation({
        type: 'scan',
        entity_type: 'scan_item',
        entity_id: recordId,
        http_method: 'POST',
        endpoint: `/sessions/${sessionMeta.id}/scan`,
        route: 'fastapi',
        payload: {
          code,
          quantity: qty,
          order_number: orderNum,
          designation: refItem?.designation,
          location: refItem?.location,
          palette_id: currentPalette || 'UNK',
          source: 'SCAN',
          operator: user || 'Unknown',
        },
      });
    }
  }, [currentPalette, invoiceItems, user, isValidated, sessionMeta, scannedItems, syncActions, toast]);

  const handleSaveExpected = (code: string, orderNumber: string | undefined, newExpected: number) => {
    const orderNum = orderNumber ?? '';
    setInvoiceItems(prev =>
      prev.map(inv =>
        inv.code === code && inv.orderNumber === orderNumber
          ? { ...inv, expectedQuantity: newExpected }
          : inv
      )
    );
    if (sessionMeta) {
      syncActions.enqueueMutation({
        type: 'quantity_change',
        entity_type: 'session',
        entity_id: sessionMeta.id,
        http_method: 'PUT',
        endpoint: `/sessions/${sessionMeta.id}/item/expected`,
        route: 'fastapi',
        payload: {
          code,
          order_number: orderNum,
          expected_qty: newExpected,
        },
      });
    }
  };

  const handleSaveScanned = (newScanned: number) => {
    if (!editingItem) return;
    handleUpdateQuantity(newScanned);
  };

  const handleSaveScannedDirect = async (code: string, orderNumber: string | undefined, newScanned: number, currentScanned: number) => {
    const diff = newScanned - currentScanned;
    if (diff === 0) return;
    const refItem = invoiceItems.find(i => i.code === code);
    const correctionItem: ScannedItem = {
      id: Date.now().toString(),
      code,
      designation: refItem?.designation,
      quantity: diff,
      location: refItem?.location || '',
      paletteId: 'CORRECTION',
      orderNumber,
      timestamp: new Date(),
      source: 'CORRECTION',
      operator: user || 'Admin',
    };
    const snapshot = [...scannedItems];
    setScannedItems(prev => [correctionItem, ...prev]);
    if (sessionMeta) {
      const recordId = generateId();
      await db.scannedItems.add({
        id: recordId,
        session_id: sessionMeta.id,
        code: code,
        action: 'correct',
        ...correctionItem,
        timestamp: Date.now(),
      });
      await syncActions.enqueueMutation({
        type: 'scan',
        entity_type: 'scan_item',
        entity_id: recordId,
        http_method: 'POST',
        endpoint: `/sessions/${sessionMeta.id}/scan`,
        route: 'fastapi',
        payload: {
          code,
          quantity: diff,
          order_number: orderNumber,
          designation: refItem?.designation,
          location: refItem?.location,
          palette_id: 'CORRECTION',
          source: 'CORRECTION',
          operator: user || 'Admin',
        },
      });
    }
  };

  const handleQcDecision = useCallback(async (scanId: string, qcStatus: 'approved' | 'rejected', details?: {
    nonConformityType?: string; decisionType?: string; rejectedQuantity?: number;
    conformingQuantity?: number; nonConformingQuantity?: number;
    qcProcedure?: QcProcedure; qcRelease?: boolean;
  }) => {
    setScannedItems(prev => prev.map(s => s.id === scanId ? {
      ...s,
      qcStatus,
      qcCheckedBy: user || 'Unknown',
      qcCheckedAt: new Date().toISOString(),
      nonConformityType: details?.nonConformityType || s.nonConformityType,
      decisionType: details?.decisionType || s.decisionType,
      rejectedQuantity: details?.rejectedQuantity || s.rejectedQuantity,
      conformingQuantity: details?.conformingQuantity ?? s.conformingQuantity,
      nonConformingQuantity: details?.nonConformingQuantity ?? s.nonConformingQuantity,
      qcProcedure: details?.qcProcedure || s.qcProcedure,
      qcReleased: details?.qcRelease ? true : s.qcReleased,
    } : s));

    if (sessionMeta) {
      // Écriture locale Dexie avant envoi API
      const recordId = generateId();
      await db.scannedItems.add({
        id: recordId,
        session_id: sessionMeta.id,
        code: '',
        action: 'qc',
        source: 'QC_DECISION' as any,
        operator: user || 'Unknown',
        qc_status: qcStatus,
        qc_checked_by: user || 'Unknown',
        qc_checked_at: new Date().toISOString(),
        non_conformity_type: details?.nonConformityType,
        decision_type: details?.decisionType,
        rejected_quantity: details?.rejectedQuantity,
        conforming_quantity: details?.conformingQuantity,
        non_conforming_quantity: details?.nonConformingQuantity,
        qc_procedure: details?.qcProcedure,
        qc_release: details?.qcRelease || false,
        scanned_item_id: scanId,
        timestamp: Date.now(),
      });
      await syncActions.enqueueMutation({
        type: 'qc_update',
        entity_type: 'scan_item',
        entity_id: recordId,
        http_method: 'PUT',
        endpoint: `/sessions/${sessionMeta.id}/scans/${scanId}/qc`,
        route: 'fastapi',
        payload: {
          qc_status: qcStatus,
          qc_checked_by: user || 'Unknown',
          non_conformity_type: details?.nonConformityType,
          decision_type: details?.decisionType,
          rejected_quantity: details?.rejectedQuantity,
          conforming_quantity: details?.conformingQuantity,
          non_conforming_quantity: details?.nonConformingQuantity,
          qc_procedure: details?.qcProcedure,
          qc_release: details?.qcRelease || false,
        },
      });
      try {
        await api.sessions.updateScanQc(sessionMeta.id, scanId, {
          qc_status: qcStatus,
          qc_checked_by: user || 'Unknown',
          non_conformity_type: details?.nonConformityType,
          decision_type: details?.decisionType,
          rejected_quantity: details?.rejectedQuantity,
          conforming_quantity: details?.conformingQuantity,
          non_conforming_quantity: details?.nonConformingQuantity,
          qc_procedure: details?.qcProcedure,
          qc_release: details?.qcRelease || false,
        });
        try {
          const list = await api.quality.listRedList();
          setRedList(list.map(e => e.article_code.toUpperCase()));
          setRedListEntries(list as QualityRedListEntry[]);
        } catch (_) {}
      } catch (err: any) {
        toast(err.message || 'Erreur QC', 'error');
      }
    }
  }, [sessionMeta, user, toast, syncActions]);



  const handleUpdateQuantity = async (newTotalQty: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: QcProcedure }) => {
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
        operator: user || 'Admin',
        ...(qcData ? {
          requiresQC: true,
          qcStatus: qcData.status,
          qcCheckedBy: user || 'Unknown',
          qcCheckedAt: new Date().toISOString(),
          conformingQuantity: qcData.conformingQuantity,
          nonConformingQuantity: qcData.nonConformingQuantity,
          qcProcedure: qcData.procedure,
          qcReleased: true,
          qcReleasedAt: new Date().toISOString(),
          qcReleasedBy: user || 'Unknown',
        } : {}),
    };

    const snapshot = [...scannedItems];
    setScannedItems(prev => [correctionItem, ...prev]);
    setEditingItem(null);

    if (sessionMeta) {
      const recordId = generateId();
      await db.scannedItems.add({
        id: recordId,
        session_id: sessionMeta.id,
        code: item.code,
        action: 'correct',
        ...correctionItem,
        timestamp: Date.now(),
      });
      await syncActions.enqueueMutation({
        type: 'scan',
        entity_type: 'scan_item',
        entity_id: recordId,
        http_method: 'POST',
        endpoint: `/sessions/${sessionMeta.id}/scan`,
        route: 'fastapi',
        payload: {
          code: item.code,
          quantity: diff,
          order_number: item.orderNumber,
          designation: item.designation,
          location: item.location,
          palette_id: 'CORRECTION',
          source: 'CORRECTION',
          operator: user || 'Admin',
          ...(qcData ? {
            qc_required: true,
            qc_status: qcData.status,
            qc_checked_by: user || 'Unknown',
            conforming_quantity: qcData.conformingQuantity,
            non_conforming_quantity: qcData.nonConformingQuantity,
            qc_procedure: qcData.procedure,
            qc_released: true,
          } : {}),
        },
      });
    }
  };

  const handleReceptionFromQc = useCallback((code: string, orderNumber: string | undefined, qty: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: QcProcedure }) => {
    if (!sessionMeta) return;
    const refItem = invoiceItems.find(i => i.code.toUpperCase() === code.toUpperCase());

    const correctionItem: ScannedItem = {
      id: Date.now().toString(),
      code,
      designation: refItem?.designation,
      quantity: qty,
      location: refItem?.location || '',
      paletteId: 'CORRECTION',
      orderNumber,
      timestamp: new Date(),
      source: 'CORRECTION',
      operator: user || 'Admin',
      ...(qcData ? {
        requiresQC: true,
        qcStatus: qcData.status,
        qcCheckedBy: user || 'Unknown',
        qcCheckedAt: new Date().toISOString(),
        conformingQuantity: qcData.conformingQuantity,
        nonConformingQuantity: qcData.nonConformingQuantity,
        qcProcedure: qcData.procedure,
        qcReleased: true,
        qcReleasedAt: new Date().toISOString(),
        qcReleasedBy: user || 'Unknown',
      } : {}),
    };

    const snapshot = [...scannedItems];
    setScannedItems(prev => [correctionItem, ...prev]);

    if (sessionMeta) {
      const recordId = generateId();
      void db.scannedItems.add({
        id: recordId,
        session_id: sessionMeta.id,
        code,
        action: 'correct',
        ...correctionItem,
        timestamp: Date.now(),
      });
      void syncActions.enqueueMutation({
        type: 'scan',
        entity_type: 'scan_item',
        entity_id: recordId,
        http_method: 'POST',
        endpoint: `/sessions/${sessionMeta.id}/scan`,
        route: 'fastapi',
        payload: {
          code,
          quantity: qty,
          order_number: orderNumber,
          designation: refItem?.designation,
          location: refItem?.location,
          palette_id: 'CORRECTION',
          source: 'CORRECTION',
          operator: user || 'Admin',
          ...(qcData ? {
            qc_required: true,
            qc_status: qcData.status,
            qc_checked_by: user || 'Unknown',
            conforming_quantity: qcData.conformingQuantity,
            non_conforming_quantity: qcData.nonConformingQuantity,
            qc_procedure: qcData.procedure,
            qc_released: true,
          } : {}),
        },
      });
    }
  }, [sessionMeta, user, invoiceItems, scannedItems, syncActions]);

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

  const handleExport = useCallback(() => {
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
  }, [reconciliationData, sessionMeta, toast]);

  const handleLogout = async () => {
    // Nettoyage Dexie des données de session en cours
    if (sessionMeta?.id) {
      try {
        await db.scannedItems.where('session_id').equals(sessionMeta.id).delete();
        await db.mutationsQueue.where('entity_id').equals(sessionMeta.id).delete();
      } catch (_) {}
    }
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
                    <Suspense fallback={<div className="p-8 text-center text-slate-500">Chargement configuration…</div>}>
                      <ConfigurationScreen rights={rights} setRights={setRights} users={users} setUsers={setUsers} />
                    </Suspense>
                </div>
             </div>
          );
      }
      return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div></div>}>
        <ModeSelectionScreen user={user} onSelectMode={handleSelectMode} onLogout={handleLogout} onOpenConfiguration={() => setShowConfiguration(true)} />
      </Suspense>
    );
  }

  // -- RENDER: PREPARATION MODULE (OptiPick) --
  if (appMode === 'PREPARATION') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div></div>}>
        <PreparationModule
          platformUser={user}
          platformRole={userRole}
          onExit={() => setAppMode(null)}
        />
      </Suspense>
    );
  }

  // -- RENDER: QUALITY MODULE (isolé) --
  if (appMode === 'QUALITY') {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-12 w-12 border-4 border-rose-500 border-t-transparent"></div></div>}>
        <QualityModule />
      </Suspense>
    );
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
                    {hasRight('manage_quality_red_list') && (
                        <button onClick={() => setAppMode('QUALITY')} className="flex items-center gap-2 text-rose-600 hover:bg-rose-50 px-3 py-1.5 rounded-lg transition-colors text-sm font-medium">
                            <ShieldAlert size={18} />
                            <span className="hidden md:inline">Liste Rouge</span>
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
                {appMode === 'RECEPTION' && hasRight('view_dashboard') && (
                  <Suspense fallback={<div className="p-8 text-center text-slate-500">Chargement dashboard…</div>}>
                    <MainDashboard sessions={sessions} />
                  </Suspense>
                )}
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
                <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div></div>}>
                  <ArticleDatabaseModal 
                      articles={articlesDb}
                      onUpdate={setArticlesDb}
                      onClose={() => setShowArticleDb(false)}
                  />
                </Suspense>
            )}

            {showThirdPartyModal && (
                <Suspense fallback={<div className="fixed inset-0 flex items-center justify-center bg-black/50 z-50"><div className="animate-spin rounded-full h-12 w-12 border-4 border-indigo-500 border-t-transparent"></div></div>}>
                  <ThirdPartyModal 
                      type={appMode === 'DELIVERY' ? 'CLIENT' : 'SUPPLIER'}
                      onSave={handleSaveThirdParty}
                      onClose={() => setShowThirdPartyModal(false)}
                  />
                </Suspense>
            )}
        </div>
    );
  }

  // -- RENDER: MAIN APP WORKSPACE --
  return (
    <div className="min-h-screen flex bg-slate-50 pb-20 md:pb-0">
      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative bg-slate-50">
        <header className={`bg-white border-b border-slate-200 flex-col md:flex-row md:items-center justify-between px-4 py-3 md:px-8 md:h-20 shadow-sm z-30 ${activeTab === Tab.RECEIPT ? 'hidden lg:flex' : 'flex'}`}>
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
                    <SyncStatusBadge className="ml-auto" />
                    {syncState.pendingCount > 0 && (
                      <button
                        onClick={() => syncActions.forceSync()}
                        className="ml-2 px-3 py-1 bg-blue-500 text-white text-xs rounded-full hover:bg-blue-600 transition-colors flex items-center gap-1"
                        title="强制同步待处理操作"
                      >
                        <span>↻</span> 同步({syncState.pendingCount})
                      </button>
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
             {isValidated ? (
                 <span className="px-3 py-1.5 bg-emerald-100 text-emerald-700 font-bold rounded-lg border border-emerald-200 flex items-center gap-2 text-xs md:text-sm">
                     <CheckCheck size={16} /> Clôturé
                 </span>
             ) : (
                <span className="px-3 py-1.5 bg-slate-100 text-slate-600 font-bold rounded-lg border border-slate-200 flex items-center gap-2 text-xs md:text-sm">
                     <Clock size={16} /> En Cours
                 </span>
             )}
             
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
          
          {activeTab === Tab.RECEIPT && hasRight('view_stats') && isDesktop && (
            <StatsCards stats={kpiStats} mode={appMode} />
          )}

          {activeTab === Tab.RECEIPT && (
            <Suspense fallback={<div className="p-8 text-center text-slate-500">Chargement espace de travail…</div>}>
              <ReceptionWorkspace
                reconciliationData={reconciliationData}
                invoiceItems={invoiceItems}
                scannedItems={scannedItems}
                sessionMeta={sessionMeta}
                recentActivity={recentActivityDisplay}
                appMode={appMode}
                uiConfig={uiConfig}
                isValidated={isValidated}
                canEdit={canEdit}
                user={user || ''}
                hasRight={hasRight}
                redList={redList}
                redListEntries={redListEntries}
                onScan={handleScan}
              onEditItem={(item) => {
                if (!canEdit) return;
                const code = item.item.code.toUpperCase();
                // Blocage QC : un article est bloqué s'il a requiresQC=true et n'a pas de quantité conforme validée
                const isQcBlocked = scannedItems.some(s =>
                  s.code.toUpperCase() === code && s.requiresQC && s.qcStatus !== 'approved'
                ) && !scannedItems.some(s =>
                  s.code.toUpperCase() === code && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
                );
                if (!isQcBlocked) {
                  setEditingItem(item);
                }
              }}
              onSaveExpected={handleSaveExpected}
              onSaveScannedDirect={handleSaveScannedDirect}
              onValidate={handleValidation}
              onExport={handleExport}
              onOpenReliquatReport={() => { setActiveTab(Tab.REPORT); setReliquatReportStatus('DRAFT'); }}
              onExitSession={handleExitSession}
              onLogout={handleLogout}
              onQcDecision={handleQcDecision}
              onReceptionFromQc={handleReceptionFromQc}
              />
            </Suspense>
          )}

          {activeTab === Tab.REPORT && (
            <div className="max-w-6xl mx-auto">
              <Suspense fallback={<div className="p-8 text-center text-slate-500">Chargement rapport reliquat…</div>}>
                <ReliquatReportPanel
                  reconciliationData={reconciliationData}
                  sessionMeta={sessionMeta}
                  user={user || ''}
                  hasRight={hasRight}
                  decisions={reliquatDecisions}
                  onDecisionsChange={setReliquatDecisions}
                  reportStatus={reliquatReportStatus}
                  onStatusChange={setReliquatReportStatus}
                />
              </Suspense>

              <div className="mt-4 flex justify-center">
                <button
                  onClick={() => setActiveTab(Tab.RECEIPT)}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-100 text-slate-600 rounded-lg text-sm font-medium hover:bg-slate-200 transition-colors"
                >
                  <ArrowLeftRight size={16} />
                  Retour à la réception
                </button>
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
                onSaveExpected={handleSaveExpected}
                onSaveScanned={handleSaveScanned}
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






