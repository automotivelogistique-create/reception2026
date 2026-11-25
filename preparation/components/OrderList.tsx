
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { ManufacturingOrder, User, OrderPriority, UserPreferences, UserRole, GlobalSettings, FilterConfig, SavedView } from '../types';
import { ClipboardList, ChevronRight, Search, X, Clock, Loader2, ListFilter, AlertCircle, CheckSquare, Truck, Layers, ChevronDown, UserPlus, UserCircle2, Users, Flame, Zap, Lock, ArrowDownRight, Archive, Tag, Check, FileDown, History, Ban, RotateCcw, Pause, AlertTriangle, CalendarDays, Factory, Trash2, PlusCircle, Pencil, Timer, BarChart3, ArrowUpDown } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { BulkEditModal } from './BulkEditModal';

interface OrderListProps {
  orders: ManufacturingOrder[];
  selectedOrderId: string | null;
  onSelectOrder: (id: string) => void;
  onDeleteOrder?: (id: string) => void;
  onDeleteOrders?: (ids: string[]) => void;
  users: User[];
  onAssignOrder: (orderId: string, userId: string) => void;
  canAssign: boolean;
  userPreferences?: UserPreferences;
  onSavePreferences: (prefs: UserPreferences) => void;
  currentUserRole?: UserRole;
  onUpdateOrder?: (orderId: string, updates: Partial<ManufacturingOrder>) => void;
  globalSettings: GlobalSettings;
}

type StatusFilter = 'all' | 'pending' | 'in_progress' | 'overdue' | 'blocked' | 'finished' | 'delivered' | 'cancelled';

const statusLabels: Record<string, string> = {
    all: 'Tous',
    pending: 'En Attente',
    in_progress: 'En Cours',
    overdue: 'En Retard',
    blocked: 'Bloqué',
    finished: 'Terminé',
    delivered: 'Livré',
    cancelled: 'Annulé'
};

const priorityLabels: Record<string, string> = {
    normal: 'Normal',
    urgent: 'Urgent',
    very_urgent: 'Très Urgent'
};

export const OrderList: React.FC<OrderListProps> = ({ 
    orders, 
    selectedOrderId, 
    onSelectOrder, 
    onDeleteOrder,
    onDeleteOrders,
    users,
    onAssignOrder,
    canAssign,
    userPreferences,
    onSavePreferences,
    currentUserRole,
    onUpdateOrder,
    globalSettings
}) => {
  const [filterText, setFilterText] = useState(userPreferences?.filterText || '');
  const [activeStatusFilters, setActiveStatusFilters] = useState<Set<StatusFilter>>(new Set(['all']));
  const [activeUapFilters, setActiveUapFilters] = useState<string[]>([]);
  const [activeUserFilters, setActiveUserFilters] = useState<string[]>([]);
  const [activePriorityFilters, setActivePriorityFilters] = useState<Set<OrderPriority>>(new Set());
  const [dateFilterType, setDateFilterType] = useState<FilterConfig['dateType']>('all');
  const [dateStart, setDateStart] = useState<string>('');
  const [dateEnd, setDateEnd] = useState<string>('');
  const [createdDateFilterType, setCreatedDateFilterType] = useState<FilterConfig['dateType']>('all');
  const [createdDateStart, setCreatedDateStart] = useState<string>('');
  const [createdDateEnd, setCreatedDateEnd] = useState<string>('');
  const [updatedDateFilterType, setUpdatedDateFilterType] = useState<FilterConfig['dateType']>('all');
  const [updatedDateStart, setUpdatedDateStart] = useState<string>('');
  const [updatedDateEnd, setUpdatedDateEnd] = useState<string>('');
  const [activeUpdatedByFilters, setActiveUpdatedByFilters] = useState<string[]>([]);
  
  const [groupingFields, setGroupingFields] = useState<string[]>([]);
  const [savedViews, setSavedViews] = useState<SavedView[]>(userPreferences?.savedViews || []);
  const [currentViewId, setCurrentViewId] = useState<string | null>(userPreferences?.lastActiveViewId || null);
  const [activeMenu, setActiveMenu] = useState<'filter' | 'group' | 'views' | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedOrderIds, setSelectedOrderIds] = useState<Set<string>>(new Set());
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isBulkEditModalOpen, setIsBulkEditModalOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isSimulationOpen, setIsSimulationOpen] = useState(false);
  
  // Nouvel état pour le message d'erreur d'affectation
  const [blockedAssignmentInfo, setBlockedAssignmentInfo] = useState<{ count: number } | null>(null);

  const uapLabel = globalSettings.uapLabel || 'UAP';
  const launchDateLabel = globalSettings.launchDateLabel || 'Date de Lancement';

  // Fix: Helper functions and hooks moved and consolidated for correct scoping
  const isOrderOverdue = (order: ManufacturingOrder) => {
      if (['finished', 'delivered', 'cancelled'].includes(order.status)) return false;
      if (order.timer?.status === 'finished') return false;
      if (!order.timer || order.timer.status === 'idle') return false;
      const limitSeconds = (order.estimatedTimeMinutes || 0) * 60;
      return order.timer.seconds > limitSeconds;
  };

  const getOrderCategory = (order: ManufacturingOrder) => {
      if (order.status === 'cancelled') return 'cancelled';
      if (order.status === 'delivered') return 'delivered';
      if (order.status === 'finished' || order.timer?.status === 'finished') return 'finished';
      if (order.isBlocked) return 'blocked';
      if (isOrderOverdue(order)) return 'overdue';
      const hasActivity = (order.timer && order.timer.status !== 'idle') || order.materials.some(m => m.pickedQuantity > 0);
      if (hasActivity) return 'in_progress';
      return 'pending';
  };

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      const searchLower = filterText.toLowerCase();
      const matchMaterial = o.materials.some(m =>
        m.materialCode.toLowerCase().includes(searchLower) ||
        m.designation.toLowerCase().includes(searchLower)
      );
      const matchText = o.workOrderNumber.toLowerCase().includes(searchLower) || 
                        o.productCode.toLowerCase().includes(searchLower) ||
                        matchMaterial;
      if (!matchText) return false;
      
      if (showArchived) {
          if (o.status !== 'cancelled' && o.status !== 'delivered') return false;
      } else {
          if (o.status === 'cancelled' || o.status === 'delivered') return false;
      }

      if (!activeStatusFilters.has('all')) {
          if (!activeStatusFilters.has(getOrderCategory(o))) return false;
      }
      if (activeUapFilters.length > 0) {
          if (!o.uap || !activeUapFilters.includes(o.uap)) return false;
      }
      if (activeUserFilters.length > 0) {
          if (!o.assignedToUserId || !activeUserFilters.includes(o.assignedToUserId)) return false;
      }
      if (activePriorityFilters.size > 0) {
          if (!activePriorityFilters.has(o.priority)) return false;
      }
      if (dateFilterType !== 'all' && o.launchDate) {
          const date = new Date(o.launchDate).getTime();
          const start = dateStart ? new Date(dateStart).getTime() : null;
          const end = dateEnd ? new Date(dateEnd).getTime() : null;
          if (dateFilterType === 'exact' && o.launchDate !== dateStart) return false;
          if (dateFilterType === 'after' && start && date < start) return false;
          if (dateFilterType === 'before' && end && date > end) return false;
          if (dateFilterType === 'between' && ((start && date < start) || (end && date > end))) return false;
      }

      // Filter by Date de création
      if (createdDateFilterType !== 'all' && o.createdAt) {
          const date = new Date(o.createdAt).getTime();
          const start = createdDateStart ? new Date(createdDateStart).getTime() : null;
          const end = createdDateEnd ? new Date(createdDateEnd).getTime() : null;
          const dateStr = o.createdAt.split('T')[0];
          if (createdDateFilterType === 'exact' && dateStr !== createdDateStart) return false;
          if (createdDateFilterType === 'after' && start && date < start) return false;
          if (createdDateFilterType === 'before' && end && date > end) return false;
          if (createdDateFilterType === 'between' && ((start && date < start) || (end && date > end))) return false;
      }

      // Filter by Dernière mise à jour
      if (updatedDateFilterType !== 'all' && o.updatedAt) {
          const date = new Date(o.updatedAt).getTime();
          const start = updatedDateStart ? new Date(updatedDateStart).getTime() : null;
          const end = updatedDateEnd ? new Date(updatedDateEnd).getTime() : null;
          const dateStr = o.updatedAt.split('T')[0];
          if (updatedDateFilterType === 'exact' && dateStr !== updatedDateStart) return false;
          if (updatedDateFilterType === 'after' && start && date < start) return false;
          if (updatedDateFilterType === 'before' && end && date > end) return false;
          if (updatedDateFilterType === 'between' && ((start && date < start) || (end && date > end))) return false;
      }

      // Filter by Mis à jour par
      if (activeUpdatedByFilters.length > 0) {
          if (!o.updatedBy || !activeUpdatedByFilters.includes(o.updatedBy)) return false;
      }
      
      return true;
    }).sort((a, b) => sortOrder === 'asc'
      ? a.productCode.localeCompare(b.productCode)
      : b.productCode.localeCompare(a.productCode)
    );
  }, [orders, filterText, activeStatusFilters, activeUapFilters, activeUserFilters, activePriorityFilters, dateFilterType, dateStart, dateEnd, showArchived, sortOrder]);

  const toggleGroupField = (field: string) => {
      setGroupingFields(prev => {
          if (prev.includes(field)) return prev.filter(f => f !== field);
          return [...prev, field];
      });
      setCurrentViewId(null);
  };

  const handleBulkEditSave = (updates: Partial<ManufacturingOrder>) => {
    if (!onUpdateOrder) return;

    if (updates.assignedToUserId) {
        const runningOrdersCount = orders.filter(o => selectedOrderIds.has(o.id) && o.timer?.status === 'running').length;
        if (runningOrdersCount > 0) {
            setBlockedAssignmentInfo({ count: runningOrdersCount });
            return;
        }
    }

    selectedOrderIds.forEach(id => {
        onUpdateOrder(id, updates);
    });
    
    setSelectedOrderIds(new Set());
    setIsSelectionMode(false);
  };

  // Génère un PDF "Fiche de Préparation" pour plusieurs OF (même format que handleExportPDF dans PickingList)
  const handleExportMultiPDF = () => {
    const selectedOrders = orders.filter(o => selectedOrderIds.has(o.id));
    const sorted = [...selectedOrders].sort((a, b) => 
      sortOrder === 'asc' 
        ? a.productCode.localeCompare(b.productCode)
        : b.productCode.localeCompare(a.productCode)
    );
    const doc = new jsPDF();
    
    sorted.forEach((order, idx) => {
      if (idx > 0) doc.addPage();
      
      const assignee = users.find(u => u.id === order.assignedToUserId);
      
      doc.setFontSize(18); doc.setTextColor(40); doc.text('Fiche de Préparation', 14, 20);
      doc.setFontSize(10); doc.setTextColor(100); doc.text(`Généré le: ${new Date().toLocaleString('fr-FR')}`, 130, 20);
      doc.setDrawColor(200); doc.line(14, 25, 196, 25);
      doc.setFontSize(12); doc.setTextColor(0);
      doc.text(`Ordre N°: ${order.workOrderNumber}`, 14, 35);
      doc.text(`Code Câble: ${order.productCode}`, 14, 42);
      doc.text(`Quantité à produire: ${order.targetQuantity}`, 14, 49);
      doc.text(`Préparateur: ${assignee ? assignee.fullName || assignee.username : 'Non assigné'}`, 14, 56);
      doc.text(`Priorité: ${order.priority === 'very_urgent' ? 'Très Urgent' : order.priority === 'urgent' ? 'Urgent' : 'Normal'}`, 120, 35);
      doc.text(`Statut: ${order.status === 'finished' ? 'Terminé' : order.status === 'delivered' ? 'Livré' : order.status === 'cancelled' ? 'Annulé' : 'En cours'}`, 120, 42);
      if (globalSettings.enableLaunchDate && order.launchDate) doc.text(`${launchDateLabel}: ${new Date(order.launchDate).toLocaleDateString('fr-FR')}`, 120, 49);
      if (globalSettings.enableUap && order.uap) doc.text(`${uapLabel}: ${order.uap}`, 120, 56);
      
      const tableColumn = ['Emplacement', 'Code Matière', 'Désignation', 'Qté Req.', 'Qté Prép.', 'Unité'];
      const tableRows = order.materials.map(m => [m.location, m.materialCode, m.designation, Number(m.quantity).toFixed(3), Number(m.pickedQuantity).toFixed(3), m.unit]);
      autoTable(doc, { startY: 65, head: [tableColumn], body: tableRows, theme: 'striped', headStyles: { fillColor: [59, 130, 246] }, styles: { fontSize: 9 } });
    });
    
    doc.save(`Preparation_${selectedOrders.length}_OF.pdf`);
  };

  // Génère des étiquettes pour plusieurs OF, triées par emplacement dans chaque OF
  const handleExportMultiLabels = () => {
    const selectedOrders = orders.filter(o => selectedOrderIds.has(o.id));
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 30] });
    let isFirst = true;

    selectedOrders
      .sort((a, b) => sortOrder === 'asc'
        ? a.productCode.localeCompare(b.productCode)
        : b.productCode.localeCompare(a.productCode)
      )
      .forEach(order => {
      // Trier les matières par emplacement (tri naturel: C7 avant C12)
      const sortedMats = [...(order.materials || [])].sort((a, b) => {
        const re = /(\d+)|(\D+)/g;
        const pa = a.location.match(re) || [];
        const pb = b.location.match(re) || [];
        const n = Math.min(pa.length, pb.length);
        for (let i = 0; i < n; i++) {
          const ai = parseInt(pa[i], 10), bi = parseInt(pb[i], 10);
          if (!isNaN(ai) && !isNaN(bi)) { if (ai !== bi) return ai - bi; }
          else { const c = pa[i].localeCompare(pb[i]); if (c !== 0) return c; }
        }
        return pa.length - pb.length;
      });

      sortedMats.forEach((mat) => {
        if (!isFirst) doc.addPage();
        isFirst = false;

        doc.setLineWidth(0.3); doc.rect(1, 1, 98, 28);
        doc.setFontSize(8); doc.text(`Code Câble: ${order.productCode}`, 3, 6); doc.line(1, 8, 99, 8);
        doc.setFontSize(9); doc.setFont('helvetica', 'bold'); doc.text(`Code Composant: ${mat.materialCode}`, 3, 13); doc.line(1, 15, 99, 15);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        const designation = mat.designation.length > 50 ? mat.designation.substring(0, 50) + '...' : mat.designation;
        doc.text(`Désignation: ${designation}`, 3, 20); doc.line(1, 22, 99, 22);
        doc.line(65, 22, 65, 29); doc.setFont('helvetica', 'bold'); doc.text(`Quantité: ${Number(mat.quantity).toFixed(3)}`, 3, 27);
        doc.text(`EMP: ${mat.location}`, 67, 27);
      });
    });

    doc.save(`Etiquettes_${selectedOrders.length}_OF.pdf`);
  };

  // Calcule les stats de simulation pour les OF sélectionnés
  const simulationStats = useMemo(() => {
    const sel = orders.filter(o => selectedOrderIds.has(o.id));
    let totalTime = 0;
    let totalMaterials = 0;
    const uaps = new Set<string>();
    const allMaterials: { code: string; designation: string; qty: number; order: string }[] = [];

    sel.forEach(o => {
      totalTime += o.estimatedTimeMinutes || 0;
      totalMaterials += o.materials.length;
      if (o.uap) uaps.add(o.uap);
      o.materials.forEach(m => {
        allMaterials.push({
          code: m.materialCode,
          designation: m.designation,
          qty: m.quantity,
          order: o.workOrderNumber
        });
      });
    });

    const uniqueMaterials = allMaterials.filter((m, i, arr) =>
      arr.findIndex(x => x.code === m.code) === i
    );

    return {
      orders: sel,
      count: sel.length,
      totalTime,
      totalMaterials,
      uniqueMaterials: uniqueMaterials.length,
      uaps: Array.from(uaps),
      allMaterials,
    };
  }, [selectedOrderIds, orders]);

  // Fix: Move non-hoisted selection helpers to the top of helper section
  const toggleOrderSelection = (id: string) => setSelectedOrderIds(prev => { 
    const n = new Set(prev); 
    if (n.has(id)) n.delete(id); 
    else n.add(id); 
    return n; 
  });
  
  const selectAllFiltered = () => {
    if (selectedOrderIds.size === filteredOrders.length) {
      setSelectedOrderIds(new Set());
    } else {
      setSelectedOrderIds(new Set(filteredOrders.map(o => o.id)));
    }
  };

  const renderOrderCard = (order: ManufacturingOrder) => {
     const isSelected = selectedOrderId === order.id;
     const isMultiSelected = selectedOrderIds.has(order.id);
     const cat = getOrderCategory(order);
     const total = order.materials.length, done = order.materials.filter(m => m.isValidated).length;
     const pct = total > 0 ? Math.round((done / total) * 100) : 0;
     const assignee = users.find(u => u.id === order.assignedToUserId);
     const isRunning = order.timer?.status === 'running';
     
     const styles: Record<string, string> = {
         pending: 'bg-indigo-600 text-white border-indigo-700',
         in_progress: 'bg-blue-600 text-white border-blue-700',
         finished: 'bg-emerald-600 text-white border-emerald-700',
         overdue: 'bg-red-600 text-white border-red-700',
         blocked: 'bg-slate-700 text-white border-slate-800',
         delivered: 'bg-slate-100 text-slate-500 border-slate-200',
         cancelled: 'bg-slate-100 text-slate-400 border-slate-200 grayscale opacity-60'
     };

     const activeStyle = isSelected && !isSelectionMode ? 'ring-4 ring-indigo-200 ring-offset-2 shadow-xl scale-[1.02]' : 'shadow-md';
     const baseColor = styles[cat] || styles.pending;

     const priorityConfig: Record<string, { label: string; className: string; icon: any }> = {
        normal: { label: 'Normal', className: 'bg-white/20 border-white/30 text-white', icon: Zap },
        urgent: { label: 'Urgent', className: 'bg-orange-500 border-orange-400 text-white', icon: Zap },
        very_urgent: { label: 'Très Urgent', className: 'bg-red-500 border-red-400 text-white', icon: Flame },
     };
     const prio = priorityConfig[order.priority] || priorityConfig['normal'];
     const Icon = prio.icon;

     return (
      <div key={order.id} className="relative group mb-3 transition-all duration-300">
          {isSelectionMode && (
              <div className="absolute left-0 top-0 bottom-0 w-12 z-20 flex items-center justify-center cursor-pointer hover:bg-white/10 rounded-l-xl" onClick={(e) => { e.stopPropagation(); toggleOrderSelection(order.id); }}>
                  <div className={`h-5 w-5 rounded-md border flex items-center justify-center transition-colors ${isMultiSelected ? 'bg-white border-white' : 'bg-transparent border-white/40'}`}>{isMultiSelected && <Check className="h-3.5 w-3.5 text-indigo-600" />}</div>
              </div>
          )}
          <div onClick={() => isSelectionMode ? toggleOrderSelection(order.id) : onSelectOrder(order.id)} className={`w-full text-left p-4 rounded-xl border transition-all duration-300 cursor-pointer overflow-hidden ${isSelectionMode ? 'pl-12' : ''} ${baseColor} ${activeStyle}`}>
            <div className="flex flex-col relative z-10">
              <div className="flex justify-between items-start mb-2">
                  <span className="text-base font-black truncate pr-2 flex items-center gap-2 uppercase tracking-tight">
                      {isRunning && <span className="flex h-2 w-2 rounded-full bg-red-400 animate-ping"></span>}
                      {order.isBlocked && cat !== 'cancelled' && <Lock className="h-4 w-4 flex-shrink-0" />}
                      {cat === 'cancelled' && <Archive className="h-4 w-4 flex-shrink-0" />}
                      {order.productCode}
                  </span>
                  <span className={`text-[9px] font-black px-1.5 py-0.5 rounded uppercase flex items-center gap-1 border shadow-sm ${prio.className}`}>
                      <Icon className="h-3 w-3" />{prio.label}
                  </span>
              </div>

              <div className={`flex items-center gap-3 text-xs font-bold opacity-90`}>
                  <div className="flex items-center gap-1 min-w-0">
                      <span className="text-[9px] font-black uppercase opacity-70">OF</span>
                      <span className="truncate">{order.workOrderNumber}</span>
                  </div>
                  <div className={`w-px h-3 bg-white/30`}></div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                      <span>{order.targetQuantity}</span>
                      <span className="text-[9px] uppercase opacity-70">Unités</span>
                  </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                  {order.uap && (
                      <span className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded border border-white/20 bg-white/10 text-white">
                          <Factory className="h-2.5 w-2.5" /> {order.uap}
                      </span>
                  )}
                  {order.launchDate && (
                      <span className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded border border-white/20 bg-white/10 text-white">
                          <CalendarDays className="h-2.5 w-2.5" /> {new Date(order.launchDate).toLocaleDateString()}
                      </span>
                  )}
                  <span className="flex items-center gap-1 text-[9px] font-black px-1.5 py-0.5 rounded border border-white/20 bg-white/10 text-white">
                      <Timer className="h-2.5 w-2.5" /> {order.estimatedTimeMinutes} MIN
                  </span>
              </div>

              <div className="mt-4 flex items-center justify-between">
                  {assignee ? (
                      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-black border bg-white text-indigo-600 border-white shadow-sm truncate uppercase tracking-wider">
                          <UserCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                          <span className="truncate">{assignee.username}</span>
                      </div>
                  ) : (
                      <span className="text-[10px] font-black italic opacity-60 uppercase tracking-widest">Non planifié</span>
                  )}
                  {pct > 0 && <span className="text-[10px] font-black text-white">{pct}%</span>}
              </div>

              {pct > 0 && pct < 100 && (
                  <div className="mt-3 w-full bg-white/20 h-1.5 rounded-full overflow-hidden">
                      <div className={`h-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] transition-all duration-500`} style={{ width: `${pct}%` }}></div>
                  </div>
              )}
            </div>
          </div>
      </div>
     );
  };

  const renderGroup = (ordersToRender: ManufacturingOrder[], level: number = 0): React.ReactNode => {
      if (level >= groupingFields.length || ordersToRender.length === 0) {
          return ordersToRender.map(renderOrderCard);
      }
      const currentField = groupingFields[level];
      const groups: Record<string, ManufacturingOrder[]> = {};
      ordersToRender.forEach(order => {
          let key = 'N/A';
          if (currentField === 'status') key = getOrderCategory(order);
          else if (currentField === 'priority') key = order.priority;
          else if (currentField === 'assignee') {
              const u = users.find(usr => usr.id === order.assignedToUserId);
              key = u ? u.username.toUpperCase() : 'NON PLANIFIÉ';
          }
          else if (currentField === 'uap') key = order.uap || 'SANS UAP';
          else if (currentField === 'launchDate') key = order.launchDate ? new Date(order.launchDate).toLocaleDateString() : 'SANS DATE';
          else if (currentField === 'createdAt') key = order.createdAt ? new Date(order.createdAt).toLocaleDateString() : 'SANS DATE';
          else if (currentField === 'updatedAt') key = order.updatedAt ? new Date(order.updatedAt).toLocaleDateString() : 'JAMAIS';
          else if (currentField === 'updatedBy') key = order.updatedBy || 'NON MIS À JOUR';
          if (!groups[key]) groups[key] = [];
          groups[key].push(order);
      });
      return (
          <div className={`space-y-2 ${level > 0 ? 'ml-2 border-l-2 border-slate-200 pl-2' : ''}`}>
              {Object.keys(groups).sort().map(key => {
                  const uniqueKey = `${level}-${key}`;
                  const isCollapsed = collapsedGroups.has(uniqueKey);
                  return (
                      <div key={uniqueKey} className="space-y-1">
                          <button onClick={() => setCollapsedGroups(prev => { const s = new Set(prev); if (s.has(uniqueKey)) s.delete(uniqueKey); else s.add(uniqueKey); return s; })} className="w-full sticky top-0 z-20 px-3 py-2 text-[10px] font-black uppercase tracking-widest rounded-lg flex items-center justify-between border bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-sm">
                              <div className="flex items-center gap-2"><Layers className="h-3.5 w-3.5 text-indigo-400" /> {key} ({groups[key].length})</div>
                              {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                          </button>
                          {!isCollapsed && <div className="animate-in fade-in slide-in-from-top-1">{renderGroup(groups[key], level + 1)}</div>}
                      </div>
                  );
              })}
          </div>
      );
  };

  return (
    <div className="flex flex-col h-full bg-slate-50">
      <div className="flex-shrink-0 bg-slate-50 px-1 border-b border-gray-200">
        <div className="py-3 flex flex-col gap-3">
          {isSelectionMode && selectedOrderIds.size > 0 ? (
            <div className="w-full bg-indigo-50 border border-indigo-100 rounded-xl p-3 flex items-center justify-between animate-in slide-in-from-top-2 duration-300">
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div className="flex flex-col min-w-[120px]">
                  <span className="text-sm font-black text-indigo-700">{selectedOrderIds.size} sélectionné(s)</span>
                  <button onClick={selectAllFiltered} className="text-xs text-indigo-600 font-bold hover:underline text-left">
                    {selectedOrderIds.size === filteredOrders.length ? "Tout désélectionner" : "Tout sélectionner"}
                  </button>
                </div>
                <div className="h-8 w-px bg-indigo-200/50 flex-shrink-0"></div>
                <div className="bg-white rounded-lg border border-indigo-100 shadow-sm p-1.5 flex items-center gap-1">
                  <button onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')} className={`p-2 transition-colors ${sortOrder === 'asc' ? 'text-indigo-600 bg-indigo-50' : 'text-amber-600 bg-amber-50'} rounded-lg`} title={`Trier code câble: ${sortOrder === 'asc' ? 'Croissant ↑' : 'Décroissant ↓'}`}><ArrowUpDown className="h-5 w-5" /></button>
                  <div className="w-px h-5 bg-slate-100"></div>
                  <button onClick={handleExportMultiPDF} className="p-2 text-slate-500 hover:text-blue-600 transition-colors" title="Exporter fiches de préparation (PDF)"><FileDown className="h-5 w-5" /></button>
                  <div className="w-px h-5 bg-slate-100"></div>
                  <button onClick={handleExportMultiLabels} className="p-2 text-slate-500 hover:text-green-600 transition-colors" title="Imprimer étiquettes"><Tag className="h-5 w-5" /></button>
                  <div className="w-px h-5 bg-slate-100"></div>
                  <button onClick={() => setIsBulkEditModalOpen(true)} className="p-2 text-slate-500 hover:text-indigo-600 transition-colors"><Pencil className="h-5 w-5" /></button>
                  <div className="w-px h-5 bg-slate-100"></div>
                  <button onClick={() => setIsDeleteConfirmOpen(true)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="Supprimer les OF sélectionnés"><Trash2 className="h-5 w-5" /></button>
                </div>
              </div>
              <button onClick={() => { setSelectedOrderIds(new Set()); setIsSelectionMode(false); }} className="p-1.5 text-slate-400 hover:text-slate-600 transition-colors"><X className="h-5 w-5" /></button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input 
                  type="text" 
                  placeholder="Filtrer OF, Câble ou Matière..." 
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm font-medium"
                />
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setIsSelectionMode(!isSelectionMode)} className={`p-2.5 rounded-xl border transition-all ${isSelectionMode ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`} title="Sélection"><CheckSquare className="h-5 w-5" /></button>
                <button onClick={() => setActiveMenu(activeMenu === 'filter' ? null : 'filter')} className={`p-2.5 rounded-xl border transition-all relative h-[42px] w-[42px] flex items-center justify-center ${activeMenu === 'filter' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 border-gray-200'}`} title="Filtres">
                    <ListFilter className="h-5 w-5" />
                    {(activeStatusFilters.size > 1 || activeUapFilters.length > 0 || activeUserFilters.length > 0 || activePriorityFilters.size > 0 || createdDateFilterType !== 'all' || updatedDateFilterType !== 'all' || activeUpdatedByFilters.length > 0) && <div className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 border-2 border-white rounded-full"></div>}
                </button>
                <button onClick={() => setActiveMenu(activeMenu === 'group' ? null : 'group')} className={`p-2.5 rounded-xl border transition-all h-[42px] w-[42px] flex items-center justify-center ${activeMenu === 'group' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-gray-600 border-gray-200'}`} title="Groupes"><Layers className="h-5 w-5" /></button>
                <button onClick={() => setShowArchived(!showArchived)} className={`p-2.5 rounded-xl border transition-all h-[42px] w-[42px] flex items-center justify-center ${showArchived ? 'bg-red-50 text-red-600 border-red-200' : 'bg-white text-gray-600 border-gray-200'}`} title="Historique"><History className="h-5 w-5" /></button>
              </div>
            </>
          )}
          <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-1">
            {showArchived ? 'ORDRES ARCHIVÉS' : 'ORDRES ACTIFS'} ({filteredOrders.length})
          </h3>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar p-1 pt-3 pb-20 lg:pb-4">
        {filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-8 text-center bg-white rounded-xl border border-dashed border-gray-300 h-40">
            <ClipboardList className="h-8 w-8 text-gray-300 mb-2" />
            <p className="text-xs text-gray-500 font-black uppercase tracking-widest">Aucun ordre trouvé</p>
          </div>
        ) : renderGroup(filteredOrders)}
      </div>

      {activeMenu === 'filter' && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={() => setActiveMenu(null)}>
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-gray-200 p-6 z-[110] animate-in zoom-in-95 max-h-[85vh] overflow-y-auto custom-scrollbar" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
                      <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest">Menu Filtres</h4>
                      <button onClick={() => setActiveMenu(null)}><X className="h-5 w-5 text-gray-400"/></button>
                  </div>
                  <div className="space-y-6">
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">État de l'OF</p>
                          <div className="flex flex-wrap gap-2">
                              {['all', 'pending', 'in_progress', 'overdue', 'blocked', 'finished'].map(s => (
                                  <button key={s} onClick={() => {
                                      const n = new Set(activeStatusFilters);
                                      if (s === 'all') n.clear(), n.add('all');
                                      else { n.delete('all'); n.has(s as StatusFilter) ? n.delete(s as StatusFilter) : n.add(s as StatusFilter); if(n.size === 0) n.add('all'); }
                                      setActiveStatusFilters(n);
                                  }} className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border transition-all ${activeStatusFilters.has(s as StatusFilter) ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}`}>
                                      {statusLabels[s]}
                                  </button>
                              ))}
                          </div>
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Priorité</p>
                          <div className="flex flex-wrap gap-2">
                              {['normal', 'urgent', 'very_urgent'].map(p => (
                                  <button key={p} onClick={() => {
                                      const n = new Set(activePriorityFilters);
                                      if (n.has(p as OrderPriority)) n.delete(p as OrderPriority);
                                      else n.add(p as OrderPriority);
                                      setActivePriorityFilters(n);
                                  }} className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border transition-all ${activePriorityFilters.has(p as OrderPriority) ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-slate-600 border-slate-200'}`}>
                                      {priorityLabels[p]}
                                  </button>
                              ))}
                          </div>
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Affectation</p>
                          <div className="grid grid-cols-2 gap-1 max-h-32 overflow-y-auto pr-1">
                              {users.filter(u => u.role === 'warehouse').map(u => (
                                  <button key={u.id} onClick={() => setActiveUserFilters(prev => prev.includes(u.id) ? prev.filter(x => x !== u.id) : [...prev, u.id])} className={`text-left px-2 py-1.5 rounded-lg text-[10px] font-bold border transition-all truncate ${activeUserFilters.includes(u.id) ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-100 text-slate-500'}`}>
                                      {u.username.toUpperCase()}
                                  </button>
                              ))}
                          </div>
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">{uapLabel}</p>
                          <div className="flex flex-wrap gap-2">
                              {globalSettings.uapList.map(u => (
                                  <button key={u} onClick={() => setActiveUapFilters(prev => prev.includes(u) ? prev.filter(x => x !== u) : [...prev, u])} className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border transition-all ${activeUapFilters.includes(u) ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-200'}`}>
                                      {u}
                                  </button>
                              ))}
                          </div>
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Période de lancement</p>
                          <select value={dateFilterType} onChange={e => setDateFilterType(e.target.value as any)} className="w-full mb-2 p-2 rounded-lg border text-xs font-bold outline-none bg-gray-50">
                              <option value="all">Toutes les dates</option>
                              <option value="exact">Le jour même</option>
                              <option value="between">Entre deux dates</option>
                              <option value="before">Avant le...</option>
                              <option value="after">Après le...</option>
                          </select>
                          {dateFilterType !== 'all' && (
                              <div className="grid grid-cols-1 gap-2">
                                  {(dateFilterType === 'exact' || dateFilterType === 'after' || dateFilterType === 'between') && <input type="date" value={dateStart} onChange={e => setDateStart(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                                  {(dateFilterType === 'before' || dateFilterType === 'between') && <input type="date" value={dateEnd} onChange={e => setDateEnd(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                              </div>
                          )}
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Date de création</p>
                          <select value={createdDateFilterType} onChange={e => setCreatedDateFilterType(e.target.value as any)} className="w-full mb-2 p-2 rounded-lg border text-xs font-bold outline-none bg-gray-50">
                              <option value="all">Toutes les dates</option>
                              <option value="exact">Le jour même</option>
                              <option value="between">Entre deux dates</option>
                              <option value="before">Avant le...</option>
                              <option value="after">Après le...</option>
                          </select>
                          {createdDateFilterType !== 'all' && (
                              <div className="grid grid-cols-1 gap-2">
                                  {(createdDateFilterType === 'exact' || createdDateFilterType === 'after' || createdDateFilterType === 'between') && <input type="date" value={createdDateStart} onChange={e => setCreatedDateStart(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                                  {(createdDateFilterType === 'before' || createdDateFilterType === 'between') && <input type="date" value={createdDateEnd} onChange={e => setCreatedDateEnd(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                              </div>
                          )}
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Dernière mise à jour</p>
                          <select value={updatedDateFilterType} onChange={e => setUpdatedDateFilterType(e.target.value as any)} className="w-full mb-2 p-2 rounded-lg border text-xs font-bold outline-none bg-gray-50">
                              <option value="all">Toutes les dates</option>
                              <option value="exact">Le jour même</option>
                              <option value="between">Entre deux dates</option>
                              <option value="before">Avant le...</option>
                              <option value="after">Après le...</option>
                          </select>
                          {updatedDateFilterType !== 'all' && (
                              <div className="grid grid-cols-1 gap-2">
                                  {(updatedDateFilterType === 'exact' || updatedDateFilterType === 'after' || updatedDateFilterType === 'between') && <input type="date" value={updatedDateStart} onChange={e => setUpdatedDateStart(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                                  {(updatedDateFilterType === 'before' || updatedDateFilterType === 'between') && <input type="date" value={updatedDateEnd} onChange={e => setUpdatedDateEnd(e.target.value)} className="p-2 border rounded-lg text-xs" />}
                              </div>
                          )}
                      </div>
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Mis à jour par</p>
                          <div className="grid grid-cols-2 gap-1 max-h-32 overflow-y-auto pr-1">
                              {users.filter(u => u.role !== 'portal').map(u => {
                                  const name = u.fullName || u.username;
                                  return (
                                      <button key={u.id} onClick={() => setActiveUpdatedByFilters(prev => prev.includes(name) ? prev.filter(x => x !== name) : [...prev, name])} className={`text-left px-2 py-1.5 rounded-lg text-[10px] font-bold border transition-all truncate ${activeUpdatedByFilters.includes(name) ? 'bg-amber-50 border-amber-300 text-amber-700' : 'bg-white border-slate-100 text-slate-500'}`}>
                                          {name.toUpperCase()}
                                      </button>
                                  );
                              })}
                          </div>
                      </div>
                  </div>
                  <button onClick={() => { setActiveStatusFilters(new Set(['all'])); setActiveUapFilters([]); setActiveUserFilters([]); setActivePriorityFilters(new Set()); setDateFilterType('all'); setCreatedDateFilterType('all'); setCreatedDateStart(''); setCreatedDateEnd(''); setUpdatedDateFilterType('all'); setUpdatedDateStart(''); setUpdatedDateEnd(''); setActiveUpdatedByFilters([]); }} className="w-full mt-6 py-2 text-xs font-black text-red-600 uppercase border border-red-100 rounded-xl hover:bg-red-50 transition-all">Réinitialiser tout</button>
              </div>
          </div>
      )}

      {activeMenu === 'group' && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={() => setActiveMenu(null)}>
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-gray-200 p-6 z-[110] animate-in zoom-in-95" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
                      <h4 className="text-sm font-black text-gray-800 uppercase tracking-widest">Regroupement multiniveaux</h4>
                      <button onClick={() => setActiveMenu(null)}><X className="h-5 w-5 text-gray-400"/></button>
                  </div>
                  <div className="space-y-2">
                      {[
                          { id: 'status', label: 'État de l\'OF', icon: Clock },
                          { id: 'assignee', label: 'Par Affectation', icon: Users },
                          { id: 'priority', label: 'Par Priorité', icon: Zap },
                          { id: 'uap', label: `Par ${uapLabel}`, icon: Factory },
                          { id: 'launchDate', label: `Par ${launchDateLabel}`, icon: CalendarDays },
                          { id: 'createdAt', label: 'Par Date de création', icon: CalendarDays },
                          { id: 'updatedAt', label: 'Par Dernière mise à jour', icon: History },
                          { id: 'updatedBy', label: 'Par Mis à jour par', icon: UserCircle2 }
                      ].map((item) => {
                          const idx = groupingFields.indexOf(item.id);
                          const isSel = idx !== -1;
                          return (
                              <button key={item.id} onClick={() => toggleGroupField(item.id)} className={`w-full flex items-center justify-between px-3 py-3 rounded-xl text-sm transition-all border ${isSel ? 'bg-indigo-50 border-indigo-300 text-indigo-700 font-bold' : 'bg-white border-slate-100 text-slate-500 hover:bg-slate-50'}`}>
                                  <div className="flex items-center gap-3"><item.icon className="h-4 w-4" />{item.label}</div>
                                  {isSel && <div className="bg-indigo-600 text-white text-[10px] w-5 h-5 flex items-center justify-center rounded-full">#{idx + 1}</div>}
                              </button>
                          );
                      })}
                  </div>
                  {groupingFields.length > 0 && <button onClick={() => setGroupingFields([])} className="w-full mt-4 text-xs font-bold text-red-500 hover:underline">Vider les regroupements</button>}
              </div>
          </div>
      )}

      {blockedAssignmentInfo && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
              <div className="bg-white rounded-[2rem] shadow-2xl w-full max-w-sm border-2 border-red-500 overflow-hidden transform animate-in zoom-in-95">
                  <div className="p-10 text-center">
                      <div className="mx-auto w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mb-6">
                          <Ban className="h-8 w-8 text-red-500" />
                      </div>
                      <h3 className="text-2xl font-black text-slate-900 mb-3 tracking-tight">Action Impossible !</h3>
                      <p className="text-slate-500 text-sm leading-relaxed mb-6 px-2">
                        Le système a détecté que le stock a déjà été entamé pour {blockedAssignmentInfo.count === 1 ? "cet ordre" : "ces ordres"}.
                      </p>
                      
                      <div className="bg-red-50 p-4 rounded-2xl border border-red-100 text-left mb-8">
                          <p className="text-[11px] font-black text-red-800 uppercase mb-1 tracking-wider">Raison :</p>
                          <p className="text-sm text-red-700 font-medium">
                            Au moins une ligne possède une quantité préparée supérieure à 0 (Chrono actif).
                          </p>
                      </div>
                      
                      <p className="text-xs text-slate-400 mb-8 font-medium">
                        Veuillez remettre toutes les quantités préparées à 0 (ou mettre en pause) avant de modifier l'affectation.
                      </p>
                      
                      <button 
                        onClick={() => setBlockedAssignmentInfo(null)}
                        className="w-full py-4 bg-[#1e293b] hover:bg-slate-800 text-white font-black rounded-2xl transition-all shadow-xl active:scale-95 text-base"
                      >
                        J'ai compris
                      </button>
                  </div>
              </div>
          </div>
      )}

      {isDeleteConfirmOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm border-2 border-red-500 overflow-hidden transform animate-in zoom-in-95">
            <div className="p-6 text-center">
              <div className="mx-auto w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="h-7 w-7 text-red-500" />
              </div>
              <h3 className="text-lg font-black text-gray-900 mb-2">Supprimer {selectedOrderIds.size} OF ?</h3>
              <p className="text-sm text-gray-500 mb-6">Cette action est <strong>irréversible</strong>. Les OF sélectionnés seront définitivement supprimés.</p>
              <div className="flex gap-3">
                <button onClick={() => setIsDeleteConfirmOpen(false)} className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors">
                  Annuler
                </button>
                <button onClick={() => { onDeleteOrders?.(Array.from(selectedOrderIds)); setSelectedOrderIds(new Set()); setIsSelectionMode(false); setIsDeleteConfirmOpen(false); }} className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors shadow-md flex items-center justify-center gap-2">
                  <Trash2 className="h-4 w-4" /> Oui, supprimer
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isSimulationOpen && simulationStats.count > 0 && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setIsSimulationOpen(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg border border-gray-200 overflow-hidden transform animate-in zoom-in-95 max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="p-6 border-b border-gray-100 bg-gradient-to-r from-amber-50 to-orange-50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-amber-100 rounded-xl">
                  <BarChart3 className="h-6 w-6 text-amber-600" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-gray-900">Simulation</h3>
                  <p className="text-xs text-gray-500 font-medium">{simulationStats.count} OF sélectionné(s)</p>
                </div>
              </div>
              <button onClick={() => setIsSimulationOpen(false)} className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-white/50 rounded-lg transition-colors">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar p-6 space-y-5">
              {/* Stats rapides */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-amber-50 rounded-xl p-4 border border-amber-100">
                  <p className="text-[10px] font-black text-amber-700 uppercase tracking-wider">Temps estimé</p>
                  <p className="text-2xl font-black text-amber-900 mt-1">{simulationStats.totalTime} <span className="text-sm font-bold">min</span></p>
                </div>
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100">
                  <p className="text-[10px] font-black text-blue-700 uppercase tracking-wider">Lignes matière</p>
                  <p className="text-2xl font-black text-blue-900 mt-1">{simulationStats.totalMaterials} <span className="text-sm font-bold">lignes</span></p>
                </div>
                <div className="bg-purple-50 rounded-xl p-4 border border-purple-100">
                  <p className="text-[10px] font-black text-purple-700 uppercase tracking-wider">Matières uniques</p>
                  <p className="text-2xl font-black text-purple-900 mt-1">{simulationStats.uniqueMaterials} <span className="text-sm font-bold">réf.</span></p>
                </div>
                <div className="bg-green-50 rounded-xl p-4 border border-green-100">
                  <p className="text-[10px] font-black text-green-700 uppercase tracking-wider">UAP concernées</p>
                  <p className="text-2xl font-black text-green-900 mt-1">{simulationStats.uaps.length || '—'}</p>
                </div>
              </div>

              {/* Liste des OF */}
              <div>
                <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider mb-2">OF sélectionnés</p>
                <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">
                  {simulationStats.orders.map(o => (
                    <div key={o.id} className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-bold text-gray-800">{o.productCode}</span>
                        <span className="text-[10px] text-gray-500">OF {o.workOrderNumber}</span>
                      </div>
                      <div className="flex items-center gap-3 flex-shrink-0">
                        <span className="text-[10px] font-bold text-gray-600">{o.materials.length} mat.</span>
                        <span className="text-[10px] font-bold text-amber-600">{o.estimatedTimeMinutes || '?'} min</span>
                        {o.uap && <span className="text-[9px] font-bold text-purple-600 border border-purple-200 px-1.5 py-0.5 rounded">{o.uap}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Matières uniques */}
              {simulationStats.allMaterials.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[10px] font-black text-gray-500 uppercase tracking-wider">Récapitulatif matières</p>
                    <span className="text-[9px] font-bold text-gray-400">{simulationStats.allMaterials.length} lignes totales</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto custom-scrollbar space-y-1">
                    {(() => {
                      // Grouper par code matière
                      const grouped = new Map<string, { designation: string; totalQty: number; count: number; orders: string[] }>();
                      simulationStats.allMaterials.forEach(m => {
                        if (!grouped.has(m.code)) {
                          grouped.set(m.code, { designation: m.designation, totalQty: 0, count: 0, orders: [] });
                        }
                        const g = grouped.get(m.code)!;
                        g.totalQty += m.qty;
                        g.count++;
                        if (!g.orders.includes(m.order)) g.orders.push(m.order);
                      });
                      return Array.from(grouped.entries()).map(([code, g]) => (
                        <div key={code} className="flex items-center justify-between px-3 py-1.5 bg-white rounded-lg border border-gray-100 hover:bg-gray-50">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[10px] font-bold text-gray-800">{code}</span>
                            <span className="text-[9px] text-gray-500 truncate max-w-[180px]">{g.designation}</span>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-[10px] font-bold text-gray-700">{g.totalQty} u.</span>
                            {g.orders.length > 1 && <span className="text-[8px] font-bold text-blue-600 bg-blue-50 px-1 rounded">{g.orders.length} OF</span>}
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-between items-center">
              <p className="text-[10px] text-gray-400">Données estimées basées sur les OF sélectionnés</p>
              <button onClick={() => { setIsSimulationOpen(false); handleExportMultiPDF(); }} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-lg transition-colors shadow-sm flex items-center gap-2">
                <FileDown className="h-4 w-4" /> Exporter PDF Préparation
              </button>
            </div>
          </div>
        </div>
      )}

      <BulkEditModal isOpen={isBulkEditModalOpen} onClose={() => setIsBulkEditModalOpen(false)} onSave={handleBulkEditSave} selectedCount={selectedOrderIds.size} users={users} uapList={globalSettings.uapList || []} enableLaunchDate={globalSettings.enableLaunchDate} enableUap={globalSettings.enableUap} />
    </div>
  );
};
