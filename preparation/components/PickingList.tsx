
import React, { useMemo, useState, useEffect, useRef } from 'react';
import { ManufacturingOrder, Material, TimerState, TimerStatus, OrderPriority, User, GlobalSettings } from '../types';
import { MaterialRow } from './MaterialRow';
import { ProgressBar } from './ProgressBar';
import { ActionButtons } from './ActionButtons';
import { MapPin, Search, Cable, AlertTriangle, Check, History, X, Timer, Play, Pause, Square, RotateCcw, Plus, Lock, Unlock, Ban, Truck, Pencil, Flame, Zap, ChevronDown, FileDown, UserCircle2, Archive, CheckCircle2, Edit3, Tag, ArrowLeft, Trash2, AlertOctagon, Radio, CalendarDays, Factory, Save, ChevronLeft, ChevronRight, Grip, Smartphone } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface PickingListProps {
    order: ManufacturingOrder;
    onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
    onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<Material>) => void;
    onUpdateTimer: (orderId: string, timerState: TimerState) => void;
    onAddMaterial: (orderId: string, newMaterial: Material) => void;
    onDeleteMaterial: (orderId: string, materialId: string) => void;
    onToggleBlock: (orderId: string) => void;
    onToggleValidateMaterial?: (orderId: string, materialId: string) => void;
    onFinishOrder: (orderId: string) => void;
    onDeliverOrder: (orderId: string) => void;
    onRollbackStatus: (orderId: string) => void;
    onDeleteOrder?: (orderId: string) => void;
    onUpdateOrder?: (orderId: string, updates: Partial<ManufacturingOrder>) => void;
    onBack: () => void;
    canEdit: boolean;
    canDelete: boolean;
    canBlock: boolean;
    canDeliver: boolean;
    canResetPreparation: boolean;
    canChangePriority: boolean;
    canExport: boolean;
    users: User[];
    currentUser: User | null;
    globalSettings: GlobalSettings;
}

const format3Decimals = (val: number) => Number(val.toFixed(3));

export const PickingList: React.FC<PickingListProps> = ({
    order,
    onUpdateQuantity,
    onUpdateMaterialDetails,
    onUpdateTimer,
    onAddMaterial,
    onDeleteMaterial,
    onToggleBlock,
    onFinishOrder,
    onDeliverOrder,
    onRollbackStatus,
    onDeleteOrder,
    onUpdateOrder,
    onBack,
    canEdit,
    canDelete,
    canBlock,
    canDeliver,
    canResetPreparation,
    canChangePriority,
    canExport,
    users,
    currentUser,
    globalSettings
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [historyMaterial, setHistoryMaterial] = useState<Material | null>(null);
    const [inputErrorId, setInputErrorId] = useState<string | null>(null);
    const [inputWarningId, setInputWarningId] = useState<string | null>(null);
    const [isEditMode, setIsEditMode] = useState(false);
    const [isCancelConfirmOpen, setIsCancelConfirmOpen] = useState(false);
    const [isCancelBlockedOpen, setIsCancelBlockedOpen] = useState(false);
    const [isResetTimerConfirmOpen, setIsResetTimerConfirmOpen] = useState(false);
    const [isResetPrepConfirmOpen, setIsResetPrepConfirmOpen] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [newMaterialData, setNewMaterialData] = useState({
        location: 'Z-00',
        materialCode: '',
        designation: '',
        quantity: 1,
        unit: 'pcs'
    });
    const [showPriorityMenu, setShowPriorityMenu] = useState(false);
    const [showUserMenu, setShowUserMenu] = useState(false);

    const [localInputValues, setLocalInputValues] = useState<Record<string, string>>({});

    // Debounce timer for quantity updates to prevent excessive backend calls
    const debounceTimerRef = useRef<Record<string, NodeJS.Timeout>>({});
    const validatingMaterialsRef = useRef<Set<string>>(new Set());
    const [activeCardIndex, setActiveCardIndex] = useState<number>(0);
    const [isCardMode, setIsCardMode] = useState<boolean>(true); // mobile-first
    const [persistLoaded, setPersistLoaded] = useState(false);
    const [lastValidateTime, setLastValidateTime] = useState<number>(0);
    const [slideAnimDir, setSlideAnimDir] = useState<'left' | 'right' | null>(null);
    const [showExtraInfo, setShowExtraInfo] = useState(false); // mobile collapsed header
    const [isFinishing, setIsFinishing] = useState(false);

    const uapLabel = globalSettings.uapLabel || 'UAP';
    const launchDateLabel = globalSettings.launchDateLabel || 'Date de Lancement';

    useEffect(() => {
        if (!canEdit && isEditMode) setIsEditMode(false);
    }, [canEdit, isEditMode]);

    const assignedUser = useMemo(() => {
        return users.find(u => u.id === order.assignedToUserId);
    }, [order.assignedToUserId, users]);

    const timerStatus = order.timer?.status || 'idle';
    const storedSeconds = order.timer?.seconds || 0;
    const lastStartTime = order.timer?.lastStartTime;

    const [displaySeconds, setDisplaySeconds] = useState(storedSeconds);

    useEffect(() => {
        const checkWidth = () => setIsCardMode(window.innerWidth < 768);
        checkWidth();
        window.addEventListener('resize', checkWidth);
        return () => window.removeEventListener('resize', checkWidth);
    }, []);

    useEffect(() => {
        try {
            const saved = localStorage.getItem(`picking_${order.id}`);
            if (saved) {
                const parsed = JSON.parse(saved);
                if (typeof parsed.activeCardIndex === 'number') setActiveCardIndex(parsed.activeCardIndex);
            }
        } catch {}
        setPersistLoaded(true);
    }, [order.id]);

    useEffect(() => {
        if (!persistLoaded) return;
        try {
            localStorage.setItem(`picking_${order.id}`, JSON.stringify({
                activeCardIndex,
                displaySeconds,
                timerStatus: order.timer?.status,
                lastStartTime: order.timer?.lastStartTime,
            }));
        } catch {}
    }, [order.id, activeCardIndex, displaySeconds, timerStatus, persistLoaded]);

    // Sync Timer Visuals
    useEffect(() => {
        if (timerStatus === 'running' && lastStartTime) {
            const interval = setInterval(() => {
                const start = new Date(lastStartTime).getTime();
                const now = Date.now();
                const elapsed = Math.max(0, Math.floor((now - start) / 1000));
                setDisplaySeconds(storedSeconds + elapsed);
            }, 1000);
            return () => clearInterval(interval);
        } else {
            setDisplaySeconds(storedSeconds);
        }
    }, [timerStatus, storedSeconds, lastStartTime]);

    // RÈGLE : Seul le Magasinier peut manipuler les boutons DÉBUT / REPRENDRE / FIN / PAUSE
    const canOperateTimer = useMemo(() => {
        if (!currentUser) return false;
        return currentUser.role === 'warehouse';
    }, [currentUser]);

    const isWrongUser = useMemo(() => {
        if (!currentUser || currentUser.role === 'admin' || currentUser.role === 'supervisor') return false;
        if (!order.assignedToUserId) return true;
        return order.assignedToUserId !== currentUser.id;
    }, [order.assignedToUserId, currentUser]);

    const canChangeAssignment = useMemo(() => {
        if (!currentUser) return false;
        return currentUser.role === 'admin' || currentUser.role === 'supervisor';
    }, [currentUser]);

    const allLinesValidated = useMemo(() => {
        if (!order.materials || order.materials.length === 0) return true;
        return order.materials.every(m => m.isValidated);
    }, [order.materials]);

    // Bouton FIN : 
    // - warehouse : doit avoir toutes lignes validées
    // - admin/supervisor : peut terminer manuellement
    const canFinish = useMemo(() => {
        if (!currentUser) return false;
        if (currentUser.role === 'admin' || currentUser.role === 'supervisor') return true;
        return allLinesValidated;
    }, [currentUser, allLinesValidated]);

    const canResumeOrder = useMemo(() => {
        if (!currentUser) return false;
        return currentUser.role === 'admin' || currentUser.role === 'supervisor';
    }, [currentUser]);

    const hasSurplus = useMemo(() => {
        if (!order.materials) return false;
        return order.materials.some(m => m.pickedQuantity > m.quantity);
    }, [order.materials]);

    const handleStart = () => onUpdateTimer(order.id, {
        seconds: displaySeconds,
        status: 'running',
        lastStartTime: new Date().toISOString()
    });

    const handlePause = () => onUpdateTimer(order.id, {
        seconds: displaySeconds,
        status: 'paused',
        lastStartTime: undefined
    });

    const handleStop = () => {
        if (isFinishing) return; // Guard anti-double-clic
        if (!canFinish) return;
        setIsFinishing(true);
        // Check for shortages (picked < required)
        const shortages = order.materials.filter(m => m.pickedQuantity < m.quantity);
        
        if (shortages.length > 0) {
            // Allow finish with warnings - show confirmation with shortage count
            const proceed = window.confirm(
                `Attention : ${shortages.length} article(s) sont en manque.\n\n` +
                shortages.map(m => `- ${m.materialCode}: ${m.pickedQuantity}/${m.quantity}`).join('\n') +
                `\n\nVoulez-vous terminer quand même ?`
            );
            if (!proceed) return;
        }
        
        if (hasSurplus) {
            // Check for actual surplus (picked > required)
            const surpluses = order.materials.filter(m => m.pickedQuantity > m.quantity);
            const proceed = window.confirm(
                `Attention : ${surpluses.length} article(s) sont en SURPLUS.\n\n` +
                surpluses.map(m => `- ${m.materialCode}: ${m.pickedQuantity}/${m.quantity}`).join('\n') +
                `\n\nVoulez-vous terminer quand même ?`
            );
            if (!proceed) return;
        }

        // Calculate final time before stopping
        onUpdateTimer(order.id, {
            seconds: displaySeconds,
            status: 'finished',
            lastStartTime: undefined
        });

        try { localStorage.removeItem(`picking_${order.id}`); } catch {}
        onFinishOrder(order.id);
    };

    const handleAnnulerEtArchiverClick = () => {
        const lignesConsommees = order.materials.filter(m => m.pickedQuantity > 0);
        if (lignesConsommees.length > 0) return setIsCancelBlockedOpen(true);
        setIsCancelConfirmOpen(true);
    };

    const confirmCancelAction = () => {
        onUpdateTimer(order.id, { seconds: displaySeconds, status: 'finished', lastStartTime: undefined });
        if (onDeleteOrder) onDeleteOrder(order.id);
        setIsCancelConfirmOpen(false);
    };

    const handleAddSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const newMaterial: Material = {
            id: crypto.randomUUID(),
            materialCode: newMaterialData.materialCode || 'N/A',
            designation: newMaterialData.designation || 'Ajout Manuel',
            quantity: Number(newMaterialData.quantity),
            pickedQuantity: 0,
            replenishedQuantity: 0,
            unit: newMaterialData.unit,
            location: newMaterialData.location,
            history: [],
            isValidated: false
        };
        onAddMaterial(order.id, newMaterial);
        setIsAddModalOpen(false);
        setNewMaterialData({ location: 'Z-00', materialCode: '', designation: '', quantity: 1, unit: 'pcs' });
    };

    const handleChangePriority = (prio: OrderPriority) => {
        if (onUpdateOrder) onUpdateOrder(order.id, { priority: prio });
        setShowPriorityMenu(false);
    };

    const handleExportPDF = () => {
        const doc = new jsPDF();
        doc.setFontSize(18); doc.setTextColor(40); doc.text(`Fiche de Préparation`, 14, 20);
        doc.setFontSize(10); doc.setTextColor(100); doc.text(`Généré le: ${new Date().toLocaleString()}`, 130, 20);
        doc.setDrawColor(200); doc.line(14, 25, 196, 25);
        doc.setFontSize(12); doc.setTextColor(0);
        doc.text(`Ordre N°: ${order.workOrderNumber}`, 14, 35);
        doc.text(`Code Câble: ${order.productCode}`, 14, 42);
        doc.text(`Quantité à produire: ${order.targetQuantity}`, 14, 49);
        doc.text(`Préparateur: ${assignedUser ? assignedUser.fullName : 'Non assigné'}`, 14, 56);
        doc.text(`Priorité: ${order.priority === 'very_urgent' ? 'Très Urgent' : order.priority === 'urgent' ? 'Urgent' : 'Normal'}`, 120, 35);
        doc.text(`Statut: ${order.status === 'finished' ? 'Terminé' : order.status === 'delivered' ? 'Livré' : order.status === 'cancelled' ? 'Annulé' : 'En cours'}`, 120, 42);
        if (globalSettings.enableLaunchDate && order.launchDate) doc.text(`${launchDateLabel}: ${new Date(order.launchDate).toLocaleDateString()}`, 120, 49);
        if (globalSettings.enableUap && order.uap) doc.text(`${uapLabel}: ${order.uap}`, 120, 56);
        const tableColumn = ["Emplacement", "Code Matière", "Désignation", "Qté Req.", "Qté Prép.", "Unité"];
        const tableRows = sortedMaterials.map(m => [m.location, m.materialCode, m.designation, format3Decimals(m.quantity), format3Decimals(m.pickedQuantity), m.unit]);
        autoTable(doc, { startY: 65, head: [tableColumn], body: tableRows, theme: 'striped', headStyles: { fillColor: [59, 130, 246] }, styles: { fontSize: 9 } });
        doc.save(`Preparation_OF_${order.workOrderNumber}.pdf`);
    };

    const handleExportLabels = () => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 30] });
        sortedMaterials.forEach((mat, index) => {
            if (index > 0) doc.addPage();
            doc.setLineWidth(0.3); doc.rect(1, 1, 98, 28);
            doc.setFontSize(8); doc.text(`Code Câble: ${order.productCode}`, 3, 6); doc.line(1, 8, 99, 8);
            doc.setFontSize(9); doc.setFont("helvetica", "bold"); doc.text(`Code Composant: ${mat.materialCode}`, 3, 13); doc.line(1, 15, 99, 15);
            doc.setFont("helvetica", "normal"); doc.setFontSize(8);
            const designation = mat.designation.length > 50 ? mat.designation.substring(0, 50) + '...' : mat.designation;
            doc.text(`Désignation: ${designation}`, 3, 20); doc.line(1, 22, 99, 22);
            doc.line(65, 22, 65, 29); doc.setFont("helvetica", "bold"); doc.text(`Quantité: ${format3Decimals(mat.quantity)}`, 3, 27);
            doc.text(`EMP: ${mat.location}`, 67, 27);
        });
        doc.save(`Etiquettes_OF_${order.workOrderNumber}.pdf`);
    };

    const handlePrevCard = () => {
        if (activeCardIndex <= 0) return;
        setSlideAnimDir('right');
        setTimeout(() => {
            setActiveCardIndex(prev => Math.max(prev - 1, 0));
            setSlideAnimDir(null);
        }, 300);
    };

    const formatTimerValue = (totalSeconds: number) => {
        const h = Math.floor(totalSeconds / 3600);
        const m = Math.floor((totalSeconds % 3600) / 60);
        const s = totalSeconds % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

        const sortedMaterials = useMemo(() => {
        return [...(order.materials || [])]
            .filter(m => m.designation.toLowerCase().includes(searchTerm.toLowerCase()) || m.materialCode.toLowerCase().includes(searchTerm.toLowerCase()) || m.location.toLowerCase().includes(searchTerm.toLowerCase()))
            .sort((a, b) => {
                // 1. Tri principal : Location (natural sort alphanum�rique)
                const re = /(\d+)|(\D+)/g;
                const pa = a.location.match(re) || [];
                const pb = b.location.match(re) || [];
                const n = Math.min(pa.length, pb.length);
                for (let i = 0; i < n; i++) {
                    const ai = parseInt(pa[i], 10), bi = parseInt(pb[i], 10);
                    if (!isNaN(ai) && !isNaN(bi)) { if (ai !== bi) return ai - bi; }
                    else { const c = pa[i].localeCompare(pb[i]); if (c !== 0) return c; }
                }
                const locCompare = pa.length - pb.length;
                if (locCompare !== 0) return locCompare;

                // 2. Tri secondaire : MaterialCode (alphab�tique)
                const codeCompare = a.materialCode.localeCompare(b.materialCode);
                if (codeCompare !== 0) return codeCompare;

                // 3. Tri tertiaire : ID (stable, unique, d�terministe)
                return a.id.localeCompare(b.id);
            });
    }, [order.materials, searchTerm]);


    const progress = useMemo(() => {
        if (!order.materials || order.materials.length === 0) return 0;
        return Math.round((order.materials.filter(m => m.isValidated).length / order.materials.length) * 100);
    }, [order.materials]);

    const formatEstimatedTime = (minutes: number) => {
        if (!minutes) return "-- min";
        if (minutes < 60) return `${minutes} min`;
        return `${Math.floor(minutes / 60)}h ${minutes % 60}min`;
    };

    const isCustomFieldEditable = useMemo(() => ['pending', 'in_progress', 'blocked'].includes(order.status || 'pending'), [order.status]);

    if (!order) return null;

    return (
        <>
            <div id="picking-list-container" className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-full overflow-hidden relative">
                <div className="bg-white shadow-sm rounded-t-xl lg:rounded-none z-30">
                    <div className={`p-2 sm:p-4 border-b border-gray-100 transition-colors ${order.isBlocked ? 'bg-slate-100' : 'bg-white'}`}>
                        <div className="flex flex-col gap-1 sm:gap-3">
                            <div className="flex flex-wrap items-center justify-between gap-1 sm:gap-2 border-b border-gray-100 pb-1 sm:pb-3">
                                <div className="flex items-center gap-1 sm:gap-3 flex-wrap w-full md:w-auto">
                                    <button onClick={onBack} className="lg:hidden p-1 -ml-1 mr-1 text-gray-500 hover:bg-gray-100 rounded-full transition-colors"><ArrowLeft className="h-6 w-6" /></button>
                                    <h2 className="text-base sm:text-2xl font-bold text-gray-900 flex items-center gap-1 sm:gap-2"><Cable className="h-4 w-4 sm:h-6 sm:w-6 text-gray-600" /><span className="truncate max-w-[120px] sm:max-w-none">{order.productCode}</span></h2>
                                    <div className="flex flex-wrap items-center gap-1 sm:gap-2">
                                        <span className="bg-blue-100 text-blue-800 text-[10px] sm:text-xs font-bold px-1.5 py-0.5 rounded border border-blue-200 uppercase tracking-wide">OF: {order.workOrderNumber}</span>
                                        <div className="flex items-center gap-1 bg-gray-50 px-1.5 py-0.5 rounded border border-gray-100"><span className="font-medium text-[10px] sm:text-xs text-gray-500 uppercase">Qté:</span><span className="font-bold text-gray-900 text-xs sm:text-sm">{order.targetQuantity}</span></div>
                                        <div className="relative">
                                            <button onClick={() => canChangePriority && order.status !== 'cancelled' && setShowPriorityMenu(!showPriorityMenu)} className={`text-[10px] font-bold px-2 py-1 rounded uppercase flex items-center gap-1 transition-colors ${order.priority === 'very_urgent' ? 'bg-red-100 text-red-700 border border-red-200 hover:bg-red-200' : order.priority === 'urgent' ? 'bg-orange-100 text-orange-700 border-orange-200 hover:bg-orange-200' : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'} ${!canChangePriority || order.status === 'cancelled' ? 'cursor-not-allowed' : 'cursor-pointer'}`}>{order.priority === 'very_urgent' ? <Flame className="h-3 w-3" /> : <Zap className="h-3 w-3" />}<span className="hidden sm:inline">{order.priority === 'very_urgent' ? 'Très Urgent' : order.priority === 'urgent' ? 'Urgent' : 'Normal'}</span>{canChangePriority && order.status !== 'cancelled' && <ChevronDown className="h-3 w-3 ml-1 opacity-50" />}</button>
                                            {showPriorityMenu && canChangePriority && (
                                                <><div className="fixed inset-0 z-40" onClick={() => setShowPriorityMenu(false)}></div><div className="absolute top-full left-0 mt-1 w-32 bg-white rounded-lg shadow-xl border border-gray-200 z-50 py-1 animate-in zoom-in-95"><button onClick={() => handleChangePriority('normal')} className="w-full text-left px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50 flex items-center gap-2"><Zap className="h-3 w-3" /> Normal</button><button onClick={() => handleChangePriority('urgent')} className="w-full text-left px-3 py-2 text-xs font-medium text-orange-700 hover:bg-orange-50 flex items-center gap-2"><Zap className="h-3 w-3" /> Urgent</button><button onClick={() => handleChangePriority('very_urgent')} className="w-full text-left px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 flex items-center gap-2"><Flame className="h-3 w-3" /> Très Urgent</button></div></>
                                            )}
                                        </div>
                                        {order.status === 'cancelled' && <span className="bg-red-100 text-red-800 text-xs font-bold px-3 py-1.5 rounded border border-red-200 uppercase tracking-wide flex items-center gap-1 ml-1"><Archive className="h-3.5 w-3.5" /> OF ANNULÉ</span>}

                                        <div className="relative">
                                            <button
                                                onClick={() => canChangeAssignment && setShowUserMenu(!showUserMenu)}
                                                className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors ml-1 ${assignedUser ? 'bg-indigo-50 border-indigo-100 text-indigo-700' : 'bg-gray-50 border-gray-200 text-gray-400'} ${canChangeAssignment ? 'hover:bg-indigo-100 cursor-pointer shadow-sm' : 'cursor-default'}`}
                                            >
                                                <UserCircle2 className="h-3.5 w-3.5 flex-shrink-0" />
                                                <span className="font-bold text-xs uppercase hidden sm:inline">
                                                    {assignedUser ? assignedUser.fullName : 'Non assigné'}
                                                </span>
                                                <span className="font-bold text-xs uppercase sm:hidden">
                                                    {assignedUser ? assignedUser.username : '---'}
                                                </span>
                                                {canChangeAssignment && <ChevronDown className="h-3 w-3 ml-1 opacity-50" />}
                                            </button>
                                            {showUserMenu && canChangeAssignment && (
                                                <>
                                                    <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)}></div>
                                                    <div className="absolute top-full right-0 mt-1 w-48 bg-white rounded-lg shadow-xl border border-gray-200 z-50 py-1 animate-in zoom-in-95 max-h-60 overflow-y-auto custom-scrollbar">
                                                        <div className="px-3 py-1.5 text-[10px] font-black text-gray-400 uppercase border-b border-gray-100">Assigner à</div>
                                                        {users.filter(u => u.role === 'warehouse').map(u => (
                                                            <button
                                                                key={u.id}
                                                                onClick={() => {
                                                                    onUpdateOrder && onUpdateOrder(order.id, { assignedToUserId: u.id });
                                                                    setShowUserMenu(false);
                                                                }}
                                                                className={`w-full text-left px-3 py-2 text-xs font-medium hover:bg-indigo-50 flex items-center gap-2 ${order.assignedToUserId === u.id ? 'text-indigo-600 bg-indigo-50' : 'text-gray-700'}`}
                                                            >
                                                                <UserCircle2 className="h-3.5 w-3.5" /> {u.fullName}
                                                            </button>
                                                        ))}
                                                        <button
                                                            onClick={() => {
                                                                onUpdateOrder && onUpdateOrder(order.id, { assignedToUserId: undefined });
                                                                setShowUserMenu(false);
                                                            }}
                                                            className="w-full text-left px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 border-t border-gray-100 flex items-center gap-2"
                                                        >
                                                            <X className="h-3.5 w-3.5" /> Désassigner
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    {timerStatus === 'running' && isWrongUser && <span className="flex items-center gap-1.5 bg-red-600 text-white text-[10px] font-bold px-2 py-1 rounded-full animate-pulse shadow-sm"><Radio className="h-3 w-3" /> LIVE</span>}
                                    {(order.status === 'finished' || timerStatus === 'finished') && order.status !== 'cancelled' && <span className="bg-green-100 text-green-800 text-xs font-bold px-2 py-1 rounded border border-green-200 uppercase tracking-wide flex items-center gap-1"><Check className="h-3 w-3" /> Terminé</span>}
                                    {order.status === 'delivered' && <span className="bg-gray-100 text-gray-800 text-xs font-bold px-2 py-1 rounded border border-gray-200 uppercase tracking-wide flex items-center gap-1"><Truck className="h-3 w-3" /> Livré</span>}
                                    {order.isBlocked && order.status !== 'cancelled' && <span className="bg-slate-700 text-white text-xs font-bold px-2 py-1 rounded border border-slate-600 uppercase tracking-wide flex items-center gap-1 animate-in fade-in"><Lock className="h-3 w-3" /> BLOQUÉ</span>}
                                    <div className="flex items-center gap-1 bg-purple-50 px-2 py-1 rounded border border-purple-100 text-purple-700 ml-0 sm:ml-2"><Timer className="h-3.5 w-3.5" /><span className="font-bold text-xs">{formatEstimatedTime(order.estimatedTimeMinutes || (order.materials.length * 2))}</span></div>
                                </div>
                            </div>

                            {/* Mobile: toggle extra info */}
                            {isCardMode && (
                                <div className="flex items-center justify-between -mt-1 mb-1">
                                    <button 
                                        onClick={() => setShowExtraInfo(!showExtraInfo)} 
                                        className="flex items-center gap-1 text-[10px] font-bold text-gray-400 uppercase tracking-wider hover:text-gray-600 transition-colors"
                                    >
                                        <ChevronDown className={`h-3 w-3 transition-transform ${showExtraInfo ? 'rotate-0' : '-rotate-90'}`} />
                                        {showExtraInfo ? 'Moins d\'infos' : 'Détails OF'}
                                    </button>
                                    <div className="flex items-center gap-1">
                                        {order.isBlocked && order.status !== 'cancelled' && <span className="bg-slate-700 text-white text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-600 uppercase tracking-wide flex items-center gap-1"><Lock className="h-2.5 w-2.5" /></span>}
                                        {(order.status === 'finished' || timerStatus === 'finished') && order.status !== 'cancelled' && <span className="bg-green-100 text-green-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-green-200 uppercase tracking-wide flex items-center gap-1"><Check className="h-2.5 w-2.5" /></span>}
                                        {order.status === 'delivered' && <span className="bg-gray-100 text-gray-800 text-[10px] font-bold px-1.5 py-0.5 rounded border border-gray-200 uppercase tracking-wide"><Truck className="h-2.5 w-2.5 inline mr-0.5" />Livré</span>}
                                    </div>
                                </div>
                            )}

                            {(showExtraInfo || !isCardMode) && (
                                <div className="flex flex-wrap gap-3 py-1 animate-in fade-in slide-in-from-top-1">
                                    {globalSettings.enableLaunchDate && (
                                        <div className="flex items-center gap-2 bg-blue-50 px-2 py-1 rounded border border-blue-100"><CalendarDays className="h-3.5 w-3.5 text-blue-600" /><span className="text-[10px] font-bold text-blue-700 uppercase">{launchDateLabel} :</span><input type="date" value={order.launchDate || ''} onChange={(e) => onUpdateOrder && onUpdateOrder(order.id, { launchDate: e.target.value })} disabled={!isCustomFieldEditable} className={`bg-white border border-blue-200 rounded px-1 py-0.5 text-xs text-gray-700 focus:ring-1 focus:ring-blue-500 outline-none h-6 ${!isCustomFieldEditable ? 'cursor-not-allowed opacity-70 bg-gray-50' : ''}`} /></div>
                                    )}
                                    {globalSettings.enableUap && (
                                        <div className="flex items-center gap-2 bg-purple-50 px-2 py-1 rounded border border-purple-100"><Factory className="h-3.5 w-3.5 text-purple-600" /><span className="text-[10px] font-bold text-purple-700 uppercase">{uapLabel} :</span><select value={order.uap || ''} onChange={(e) => onUpdateOrder && onUpdateOrder(order.id, { uap: e.target.value })} disabled={!isCustomFieldEditable} className={`bg-white border border-purple-200 rounded px-1 py-0.5 text-xs text-gray-700 focus:ring-1 focus:ring-purple-500 outline-none h-6 min-w-[100px] ${!isCustomFieldEditable ? 'cursor-not-allowed opacity-70 bg-gray-50' : ''}`}><option value="">-- Sélectionner --</option>{(globalSettings.uapList || []).map((u, i) => (<option key={i} value={u}>{u}</option>))}{order.uap && !(globalSettings.uapList || []).includes(order.uap) && (<option value={order.uap}>{order.uap} (Archivé)</option>)}</select></div>
                                    )}
                                </div>
                            )}

                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-1 sm:gap-4">
                                <div className="flex items-center gap-1 sm:gap-3 w-full sm:w-auto">
                                    <div className={`font-mono text-base sm:text-3xl font-bold px-1 py-0.5 sm:px-4 sm:py-1.5 rounded border tracking-widest transition-colors flex-1 text-center sm:flex-none ${order.isBlocked ? 'bg-slate-200 text-slate-500 border-slate-300' : 'bg-gray-50 text-gray-900 border-gray-200'} flex items-center justify-center gap-1 sm:gap-2`}>
                                        {formatTimerValue(displaySeconds)}
                                        {currentUser && (currentUser.role === 'admin' || currentUser.role === 'supervisor') && (
                                            <button onClick={() => setIsResetTimerConfirmOpen(true)} disabled={timerStatus === 'running'} className={`p-0.5 sm:p-1 rounded-full transition-all ${timerStatus === 'running' ? 'text-gray-300 cursor-not-allowed opacity-50' : 'text-gray-400 hover:text-red-500 hover:bg-white/50 cursor-pointer'}`}><RotateCcw className="h-3 w-3 sm:h-5 sm:w-5" /></button>
                                        )}
                                    </div>
                                    <div className="flex items-center bg-white border border-gray-200 rounded-lg p-0.5 sm:p-1 no-print">
                                        {canEdit && <button onClick={() => setIsEditMode(!isEditMode)} disabled={timerStatus === 'running' && !isEditMode} className={`p-1 sm:p-2 rounded-md transition-colors ${isEditMode ? 'bg-yellow-100 text-yellow-700 border-yellow-300' : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'}`} title="Modifier"><Pencil className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></button>}
                                        {canBlock && order.status !== 'cancelled' && <button onClick={() => onToggleBlock(order.id)} disabled={timerStatus === 'running'} className={`p-1 sm:p-2 rounded-md transition-colors ${order.isBlocked ? 'bg-slate-700 text-white hover:bg-slate-800' : 'text-gray-400 hover:text-slate-600 hover:bg-slate-50'}`} title={order.isBlocked ? "Déverrouiller" : "Verrouiller"}>{order.isBlocked ? <Unlock className="h-3.5 w-3.5 sm:h-5 sm:w-5" /> : <Lock className="h-3.5 w-3.5 sm:h-5 sm:w-5" />}</button>}
                                        {canDelete && order.status !== 'cancelled' && <button onClick={handleAnnulerEtArchiverClick} disabled={timerStatus === 'running'} className={`p-1 sm:p-2 rounded-md transition-colors text-red-400 hover:text-red-600 hover:bg-red-50`} title="Supprimer"><Trash2 className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></button>}
                                        {canResetPreparation && <button onClick={() => setIsResetPrepConfirmOpen(true)} className="p-1 sm:p-2 rounded-md transition-colors text-orange-400 hover:text-orange-600 hover:bg-orange-50" title="Réinitialiser la préparation"><RotateCcw className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></button>}
                                        {canEdit && (
                                            <button
                                                onClick={() => setIsAddModalOpen(true)}
                                                disabled={timerStatus === 'running' || order.isBlocked || order.status === 'delivered' || order.status === 'cancelled'}
                                                className={`p-1 sm:p-2 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${isEditMode ? 'text-yellow-600 hover:bg-yellow-50' : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50'}`}
                                                title="Ajouter une ligne"
                                            >
                                                <Plus className="h-3.5 w-3.5 sm:h-5 sm:w-5" />
                                            </button>
                                        )}
                                        {canExport && <><button onClick={handleExportPDF} className="p-1 sm:p-2 rounded-md transition-colors text-gray-400 hover:text-blue-600 hover:bg-blue-50" title="Exporter PDF"><FileDown className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></button><button onClick={handleExportLabels} className="p-1 sm:p-2 rounded-md transition-colors text-gray-400 hover:text-green-600 hover:bg-green-50" title="Imprimer Étiquettes"><Tag className="h-3.5 w-3.5 sm:h-5 sm:w-5" /></button></>}
                                    </div>
                                </div>
                                <div className="h-6 w-px bg-gray-200 hidden sm:block no-print"></div>
                                <div className="flex items-center gap-1 sm:gap-2 w-full sm:w-auto overflow-x-auto no-scrollbar no-print">
                                    {order.status === 'delivered' ? (
                                        <div className="flex items-center gap-2">{canDeliver && <button onClick={() => onRollbackStatus(order.id)} disabled={!canResumeOrder} className={`flex items-center gap-1 px-4 py-2 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 rounded-lg text-sm font-medium transition-colors shadow-sm whitespace-nowrap ${!canResumeOrder ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}><RotateCcw className="h-4 w-4" /> Retour Stock</button>}</div>
                                    ) : order.isBlocked && order.status !== 'cancelled' ? (
                                        <div className="px-3 py-1.5 flex items-center gap-1 text-slate-500 font-medium text-sm italic whitespace-nowrap"><Ban className="h-4 w-4" /> En attente de déblocage</div>
                                    ) : order.status === 'cancelled' ? (
                                        <div className="px-3 py-1.5 flex items-center gap-1 text-gray-500 font-medium text-sm italic whitespace-nowrap"><Archive className="h-4 w-4" /> Ordre Annulé</div>
                                    ) : (
                                        <>{(timerStatus === 'finished' || order.status === 'finished') ? (
                                            <div className="flex items-center gap-2">
                                                <div className="text-sm font-bold text-green-600 px-3 py-2 border border-green-200 bg-green-50 rounded-lg flex items-center gap-1 whitespace-nowrap"><Check className="h-4 w-4" /> Préparation terminée</div>
                                                <button onClick={() => onRollbackStatus(order.id)} disabled={!canResumeOrder} className={`flex items-center gap-1 px-3 py-2 bg-orange-100 hover:bg-orange-200 text-orange-800 rounded-lg text-sm font-medium transition-colors border border-orange-200 ${!canResumeOrder ? 'opacity-50 cursor-not-allowed grayscale' : ''}`} title="Reprendre la préparation"><RotateCcw className="h-4 w-4" /></button>
                                                {canDeliver && <button onClick={() => !hasSurplus && onDeliverOrder(order.id)} disabled={hasSurplus} className={`flex items-center gap-1 px-4 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm whitespace-nowrap ${hasSurplus ? 'bg-slate-300 text-slate-500 cursor-not-allowed border border-slate-300' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}><Truck className="h-4 w-4" /> Livrer</button>}
                                            </div>
                                        ) : (
                                            <div className="flex gap-2 w-full sm:w-auto">
                                                {(timerStatus === 'idle' || timerStatus === 'paused') && (
                                                    <button
                                                        onClick={handleStart}
                                                        disabled={isWrongUser || !canOperateTimer}
                                                        className={`flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap ${(isWrongUser || !canOperateTimer) ? 'opacity-50 cursor-not-allowed bg-slate-400 hover:bg-slate-400' : ''}`}
                                                        title={!canOperateTimer ? "Réservé au Magasinier" : ""}
                                                    >
                                                        <Play className="h-4 w-4 sm:h-5 sm:w-5" /> {timerStatus === 'idle' ? 'DÉBUT' : 'REPRENDRE'}
                                                    </button>
                                                )}
                                                {timerStatus === 'running' && (
                                                    <button
                                                        onClick={isWrongUser || !canOperateTimer ? undefined : handlePause}
                                                        disabled={isWrongUser || !canOperateTimer}
                                                        className={`flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap ${(isWrongUser || !canOperateTimer) ? 'bg-red-50 text-red-400 border border-red-200 opacity-90 cursor-not-allowed' : 'bg-orange-500 hover:bg-orange-600 text-white'}`}
                                                        title={!canOperateTimer ? "Réservé au Magasinier" : ""}
                                                    >
                                                        {(isWrongUser || !canOperateTimer) ? (<><div className="relative flex h-2.5 w-2.5 sm:h-3 sm:w-3 mr-1"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span><span className="relative inline-flex rounded-full h-2.5 w-2.5 sm:h-3 sm:w-3 bg-red-500"></span></div> EN COURS</>) : (<><Pause className="h-4 w-4 sm:h-5 sm:w-5" /> PAUSE</>)}
                                                    </button>
                                                )}
                                                    <button
                                                    onClick={handleStop}
                                                    disabled={!canFinish || isFinishing}
                                                    className={`flex-1 sm:flex-none flex items-center justify-center gap-1 sm:gap-2 px-3 py-1.5 sm:px-6 sm:py-2 text-white rounded-lg text-xs sm:text-base font-bold transition-colors shadow-sm whitespace-nowrap ${!canFinish ? 'bg-slate-300 opacity-70 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700'}`}
                                                    title={!canFinish ? (currentUser?.role === 'warehouse' ? "Toutes les lignes doivent être validées" : "") : ""}
                                                >
                                                    <Square className="h-4 w-4 sm:h-5 sm:w-5" /> FIN
                                                </button>
                                            </div>
                                        )}</>
                                    )}
                                </div>
                            </div>

                            <div className="flex flex-col gap-1 sm:gap-2 mt-0 sm:mt-2 no-print">
                                <div className="relative w-full"><Search className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 h-3 w-3 sm:h-4 sm:w-4 text-gray-400" /><input type="text" placeholder="Rechercher matière..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-7 sm:pl-9 pr-3 sm:pr-4 py-1.5 sm:py-2 border border-gray-200 bg-gray-50 focus:bg-white rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors" /></div>
                                <div className="flex items-center gap-2 sm:gap-3"><div className="flex-1 h-1.5 sm:h-2.5 bg-gray-100 rounded-full overflow-hidden"><div className={`h-full transition-all duration-500 ease-out ${order.isBlocked || order.status === 'cancelled' ? 'bg-slate-400' : (progress === 100 ? 'bg-green-500' : 'bg-blue-600')}`} style={{ width: `${progress}%` }} /></div><span className="text-[10px] sm:text-xs font-bold text-gray-600 min-w-[2rem] sm:min-w-[2.5rem] text-right">{progress}%</span></div>
                            </div>
                        </div>
                    </div>
                    <div className="hidden md:grid bg-gray-50 border-b border-gray-200 px-6 py-3 grid-cols-12 gap-4 text-xs font-semibold text-gray-500 uppercase tracking-wider items-center"><div className="col-span-2">Emplacement</div><div className="col-span-2">Code Matière</div><div className="col-span-4">Désignation</div><div className="col-span-1 text-center">Qté Req.</div><div className="col-span-3 text-right">Qté Préparée & Validation</div></div>
                </div>

                <div className="relative flex-1 overflow-hidden flex flex-col bg-white">
                    {isCardMode && sortedMaterials.length > 0 ? (
                        <div className="flex flex-col h-full">
                            {/* Card navigation header */}
                            <div className="flex items-center justify-between px-3 py-2 bg-gray-50 border-b border-gray-200">
                                <button
                                    onClick={handlePrevCard}
                                    disabled={activeCardIndex === 0}
                                    className={`p-1.5 rounded-full transition-colors ${activeCardIndex === 0 ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600 hover:bg-gray-200'}`}
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <div className="flex items-center gap-1.5">
                                    <Grip className="h-3 w-3 text-gray-400" />
                                    <span className="text-[10px] font-bold text-gray-500 uppercase">
                                        {activeCardIndex + 1} / {sortedMaterials.length}
                                    </span>
                                </div>
                                <button
                                    onClick={() => setActiveCardIndex(prev => Math.min(prev + 1, sortedMaterials.length - 1))}
                                    disabled={activeCardIndex >= sortedMaterials.length - 1}
                                    className={`p-1.5 rounded-full transition-colors ${activeCardIndex >= sortedMaterials.length - 1 ? 'text-gray-300 cursor-not-allowed' : 'text-gray-600 hover:bg-gray-200'}`}
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>

                            {/* Current card */}
                            <div className="flex-1 overflow-y-auto p-3 sm:p-4 bg-gradient-to-b from-indigo-50/30 to-white">
                                {(() => {
                                    const material = sortedMaterials[activeCardIndex];
                                    if (!material) return null;
                                    return (
                                        <div key={material.id} className="bg-white rounded-xl border-2 border-indigo-200 shadow-lg p-3 sm:p-5 animate-in slide-in-from-right-2 fade-in duration-300">
                                            {/* Emplacement + Status badge */}
                                            <div className="flex items-center justify-between mb-3 sm:mb-4">
                                                <div className="flex items-center gap-1.5 sm:gap-2 bg-indigo-50 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full border border-indigo-100">
                                                    <MapPin className="h-3 w-3 sm:h-4 sm:w-4 text-indigo-600" />
                                                    <span className="font-bold text-[11px] sm:text-sm text-indigo-700">{material.location}</span>
                                                </div>
                                                <div className={`px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase ${
                                                    material.isValidated
                                                        ? 'bg-green-100 text-green-700 border border-green-200'
                                                        : 'bg-amber-100 text-amber-700 border border-amber-200'
                                                }`}>
                                                    {material.isValidated ? 'Validé' : 'En attente'}
                                                </div>
                                            </div>

                                            {/* Code matière + Désignation */}
                                            <div className="mb-3 sm:mb-4 pb-2 sm:pb-4 border-b border-gray-100">
                                                <div className="font-mono text-xs sm:text-sm font-bold text-gray-800 mb-0.5 sm:mb-1">{material.materialCode}</div>
                                                <div className="text-xs sm:text-sm text-gray-600 line-clamp-2">{material.designation}</div>
                                            </div>

                                            {/* Quantité Requise */}
                                            <div className="flex items-center justify-between mb-3 sm:mb-4 bg-blue-50 rounded-lg p-2 sm:p-3 border border-blue-100">
                                                <span className="text-[10px] sm:text-xs font-bold text-blue-700 uppercase">Qté Requise</span>
                                                <span className="text-base sm:text-lg font-bold text-blue-800">{format3Decimals(material.quantity)} {material.unit}</span>
                                            </div>

                                            {/* Quantité Préparée input - VIDE par défaut */}
                                            <div className="mb-2 sm:mb-3">
                                                <label className="text-[10px] sm:text-xs font-bold text-gray-500 uppercase mb-1 sm:mb-1.5 block">Quantité Préparée</label>
                                                <input
                                                    type="number"
                                                    inputMode="decimal"
                                                    step="0.001"
                                                    min="0"
                                                    disabled={material.isValidated || timerStatus === 'finished' || order.status === 'finished' || order.status === 'delivered' || order.isBlocked}
                                                    value={material.pickedQuantity > 0 ? format3Decimals(material.pickedQuantity) : ''}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        if (val !== '' && !/^[0-9]*\.?[0-9]*$/.test(val)) return;
                                                        const num = parseFloat(val);
                                                        if (num < 0) return;
                                                        onUpdateQuantity(order.id, material.id, isNaN(num) ? 0 : num);
                                                    }}
                                                    className={`w-full py-2 sm:py-3 px-3 sm:px-4 text-right text-base sm:text-lg font-bold border-2 rounded-lg outline-none transition-all focus:ring-2 focus:ring-indigo-500 ${
                                                        material.isValidated
                                                            ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed'
                                                            : material.pickedQuantity > material.quantity
                                                            ? 'border-red-400 bg-red-50 text-red-700'
                                                            : material.pickedQuantity >= material.quantity
                                                            ? 'border-green-300 bg-green-50 text-green-700'
                                                            : material.pickedQuantity > 0
                                                            ? 'border-amber-400 bg-amber-50 text-amber-700'
                                                            : 'border-gray-300 bg-white text-gray-900'
                                                    }`}
                                                />
                                            </div>

                                            {/* Bouton Valider / Corriger */}
                                            <div className="flex gap-2 mb-3 sm:mb-4">
                                                {material.isValidated ? (
                                                   <button
                                                       onClick={() => onUpdateMaterialDetails(order.id, material.id, { isValidated: false })}
                                                       className="flex-1 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all shadow-md flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white"
                                                   >
                                                       Corriger
                                                   </button>
                                                ) : (
                                                   <button
                                                       onClick={() => {
                                                           if (material.pickedQuantity <= 0 || material.pickedQuantity > material.quantity) return;
                                                           onUpdateMaterialDetails(order.id, material.id, { isValidated: true });
                                                           // Avancer à la carte suivante après validation
                                                           if (activeCardIndex < sortedMaterials.length - 1) {
                                                               setSlideAnimDir('left');
                                                               setTimeout(() => {
                                                                   setActiveCardIndex(prev => Math.min(prev + 1, sortedMaterials.length - 1));
                                                                   setSlideAnimDir(null);
                                                               }, 300);
                                                           }
                                                       }}
                                                       disabled={material.pickedQuantity <= 0 || material.pickedQuantity > material.quantity}
                                                       className={`flex-1 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-bold uppercase transition-all shadow-md flex items-center justify-center gap-2 ${
                                                           material.pickedQuantity > material.quantity
                                                               ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                                                               : material.pickedQuantity >= material.quantity
                                                               ? 'bg-green-600 hover:bg-green-700 text-white'
                                                               : 'bg-amber-500 hover:bg-amber-600 text-white'
                                                       } disabled:opacity-50 disabled:cursor-not-allowed`}
                                                   >
                                                       Valider
                                                   </button>
                                                )}

                                            </div>

                                            {/* Show history button for card */}
                                            <button
                                                onClick={() => setHistoryMaterial(material)}
                                                className="mt-3 w-full py-2 text-xs text-gray-400 hover:text-blue-600 transition-colors flex items-center justify-center gap-1"
                                            >
                                                <History className="h-3.5 w-3.5" /> Voir l'historique
                                            </button>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                        ) : sortedMaterials.length > 0 ? (
                            <div className="overflow-y-auto flex-1 p-0 custom-scrollbar pb-10">
                                <div className="divide-y divide-gray-100">
                                    {sortedMaterials.map((material) => {
                                        const isComplete = material.pickedQuantity >= material.quantity;
                                        const isPartiallyPicked = material.pickedQuantity > 0 && !isComplete;
                                        const isValidated = material.isValidated;
                                        const isQuantityInvalid = material.pickedQuantity > material.quantity;
                                        let rowBackgroundClass = 'hover:bg-gray-50';
                                        let borderClass = 'border-l-4 border-l-transparent';
                                        if (isValidated) {
                                            if (isComplete) { rowBackgroundClass = 'bg-green-100/60'; borderClass = 'border-l-4 border-l-green-500'; }
                                            else { rowBackgroundClass = 'bg-red-100/60'; borderClass = 'border-l-4 border-l-red-500'; }
                                        } else if (isPartiallyPicked) {
                                            rowBackgroundClass = 'bg-orange-50'; borderClass = 'border-l-4 border-l-orange-300';
                                        }

                                        const displayValue = material.pickedQuantity > 0 ? format3Decimals(material.pickedQuantity) : '';
                                        const inputValue = localInputValues[material.id] !== undefined
  ? localInputValues[material.id]
  : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : '');
                                        const isSurplus = material.pickedQuantity > material.quantity;
                                        return (
                                            <div key={material.id} className={`flex flex-col gap-3 p-4 border-b md:border-b-0 md:grid md:grid-cols-12 md:gap-4 md:px-6 md:py-3 items-center transition-colors ${rowBackgroundClass} ${borderClass} ${(order.isBlocked || order.status === 'cancelled') && !isEditMode ? 'opacity-70 grayscale-[0.5]' : ''}`}>
                                                <div className="w-full flex justify-between items-center md:hidden"><div className="flex items-center gap-2"><div className="flex items-center gap-1 font-medium text-gray-700 bg-gray-100 px-2 py-1 rounded text-sm"><MapPin className={`h-3.5 w-3.5 flex-shrink-0 ${isValidated ? 'text-green-600' : 'text-blue-500'}`} />{material.location}</div><div className="text-sm font-mono text-gray-600 font-bold">{material.materialCode}</div></div><div className="text-xs font-medium">Req: <span className="font-bold">{format3Decimals(material.quantity)}</span> {material.unit}</div></div>
                                                <div className="hidden md:flex col-span-2 items-center gap-2 font-medium text-gray-700"><MapPin className={`h-4 w-4 flex-shrink-0 ${isValidated ? 'text-green-600' : 'text-blue-500'}`} />{material.location}</div>
                                                <div className="hidden md:block col-span-2 text-sm font-mono text-gray-600 truncate">{material.materialCode}</div>
                                                <div className="w-full md:w-auto md:col-span-4"><div className="text-sm font-medium text-gray-900 line-clamp-2 md:line-clamp-1">{material.designation}</div></div>
                                                <div className="hidden md:flex col-span-1 text-center items-center justify-center">{isEditMode ? (<input type="number" min="0" value={material.quantity} onChange={(e) => onUpdateMaterialDetails(order.id, material.id, { quantity: Math.max(0, format3Decimals(parseFloat(e.target.value) || 0)) })} className="w-16 px-1 py-1 text-center border border-yellow-300 bg-yellow-50 rounded text-sm font-bold outline-none" />) : (<span className="text-sm font-bold text-gray-700">{format3Decimals(material.quantity)}</span>)}<span className="text-xs text-gray-400 ml-1">{material.unit}</span></div>
                                                <div className="w-full md:w-auto md:col-span-3 flex justify-between md:justify-end items-center gap-2">
                                                    <span className="md:hidden text-sm font-medium text-gray-500">Prép:</span>
                                                    <div className="flex items-center gap-2 flex-1 md:flex-none justify-end">
                                                        <button onClick={() => setHistoryMaterial(material)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors no-print"><History className="h-4 w-4" /></button>
                                                        <div className="relative w-20 md:w-24">
                                                            {inputErrorId === material.id && <div className="absolute -top-8 right-0 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded shadow-lg z-10 whitespace-nowrap after:content-[''] after:absolute after:top-full after:right-4 after:border-4 after:border-transparent after:border-t-red-600 animate-in fade-in slide-in-from-bottom-2 no-print">Max: {format3Decimals(material.quantity)} {material.unit}</div>}
                                                            {inputWarningId === material.id && !inputErrorId && !isValidated && <div className="absolute -top-10 right-0 bg-orange-100 text-orange-800 border border-orange-200 text-[10px] font-bold px-2 py-1 rounded shadow-lg z-10 w-48 text-center leading-tight after:content-[''] after:absolute after:top-full after:right-4 after:border-4 after:border-transparent after:border-t-orange-200 animate-in fade-in slide-in-from-bottom-2 no-print">Quantité inférieure au demandé</div>}
                                                            <input
                                                                type="text"
                                                                inputMode="decimal"
                                                                disabled={!isEditMode && (isValidated || timerStatus !== 'running' || isWrongUser || !canOperateTimer || order.status === 'finished' || order.status === 'delivered')}
                                                                value={inputValue}
                                                                onFocus={(e) => e.target.select()}
                                                                onChange={(e) => {
                                                                    const valStr = e.target.value; // Garder virgule ET point naturellement
                                                                    if (valStr !== '' && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return; // Regex permissive: virgule OU point

                                                                    // Update local state immediately for responsive UI
                                                                    setLocalInputValues(prev => ({ ...prev, [material.id]: valStr }));

                                                                    // const valNumRaw = parseFloat(valStr); // Pas d'arrondi imm�diat en saisie
                                                                    // if (valNumRaw < 0) return; // Fixed: use valStr check instead

                                                                    const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000; // Arrondi seulement � l'envoi

                                                                    // Validation checks
                                                                    if (!isEditMode) {
                                                                        if (valNum > material.quantity) {
                                                                            setInputErrorId(material.id);
                                                                            setTimeout(() => setInputErrorId(null), 2000);
                                                                        } else {
                                                                            setInputWarningId(valNum > 0 && valNum < material.quantity ? material.id : null);
                                                                        }
                                                                    }

                                                                    // Clear existing debounce timer for this material
                                                                    if (debounceTimerRef.current[material.id]) {
                                                                        clearTimeout(debounceTimerRef.current[material.id]);
                                                                    }

                                                                    // Set new debounce timer (500ms delay)
                                                                    debounceTimerRef.current[material.id] = setTimeout(() => {
                                                                        onUpdateQuantity(order.id, material.id, valNum);
                                                                        delete debounceTimerRef.current[material.id];
                                                                    }, 300); // 300ms au lieu de 500ms
                                                                }}
                                                                onBlur={() => {
                                                                    // Flush any pending debounced update immediately
                                                                    if (debounceTimerRef.current[material.id]) {
                                                                        clearTimeout(debounceTimerRef.current[material.id]);
                                                                        const valStr = localInputValues[material.id] || material.pickedQuantity.toString();
                                                                        const valNumRaw = parseFloat(valStr.replace(',', '.'));
                                                                        const valNum = isNaN(valNumRaw) ? 0 : Math.round(valNumRaw * 1000) / 1000;
                                                                        onUpdateQuantity(order.id, material.id, valNum);
                                                                        delete debounceTimerRef.current[material.id];
                                                                    }

                                                                    setLocalInputValues(prev => {
                                                                        const next = { ...prev };
                                                                        delete next[material.id];
                                                                        return next;
                                                                    });
                                                                }}
                                                                className={`w-full py-1.5 px-2 text-right border rounded-md text-sm font-bold focus:ring-2 outline-none transition-all ${isValidated ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed' : isQuantityInvalid ? 'border-red-400 bg-red-50 text-red-700 focus:ring-red-400' : isComplete ? 'border-green-300 bg-green-50 text-green-700 focus:ring-green-400' : isPartiallyPicked ? 'border-orange-300 bg-orange-50 text-orange-700 focus:ring-orange-400' : 'border-gray-300 focus:ring-blue-400'} ${isEditMode ? 'ring-2 ring-yellow-400 border-yellow-400' : ''}`}
                                                            />
                                                        </div>
                                                        <button
                                                            onClick={() => {
                                                                if (isQuantityInvalid) return;
                                                                const now = Date.now();
                                                                if (now - lastValidateTime < 500) return;
                                                                if (validatingMaterialsRef.current.has(material.id)) return;
                                                                validatingMaterialsRef.current.add(material.id);
                                                                setLastValidateTime(now);
                                                                onUpdateMaterialDetails(order.id, material.id, { isValidated: !isValidated });
                                                                setTimeout(() => validatingMaterialsRef.current.delete(material.id), 500);
                                                            }}
                                                            disabled={(!isEditMode && (timerStatus !== 'running' || isWrongUser || !canOperateTimer || order.status === 'finished' || order.status === 'delivered')) || isQuantityInvalid || validatingMaterialsRef.current.has(material.id)}
                                                            className={`flex items-center justify-center gap-2 px-4 py-3 sm:gap-1 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs font-bold uppercase transition-all shadow-sm no-print min-w-[100px] sm:min-w-0 ${isValidated ? 'bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200' : (isQuantityInvalid ? 'bg-red-600 text-white border border-red-700 cursor-not-allowed opacity-100 shadow-none' : 'bg-green-600 text-white hover:bg-green-700')} disabled:opacity-40 disabled:cursor-not-allowed disabled:grayscale-[0.5]`}
                                                        >
                                                            {isValidated ? <><Edit3 className="h-5 w-5 sm:h-3 sm:w-3" /><span>Corriger</span></> : isQuantityInvalid ? <><AlertTriangle className="h-5 w-5 sm:h-3 sm:w-3" /><span>Surplus</span></> : <><CheckCircle2 className="h-5 w-5 sm:h-3 sm:w-3" /><span>Valider</span></>}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ) : (<div className="overflow-y-auto flex-1 p-0 custom-scrollbar pb-10">
                            <div className="flex flex-col items-center justify-center h-64 text-gray-400"><AlertTriangle className="h-12 w-12 mb-4 opacity-20 text-orange-400" /><p className="font-medium text-gray-600">Aucune matière trouvée</p></div>
                        </div>)}
                        </div>

                        {historyMaterial &&(<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm no-print animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border border-gray-200 flex flex-col max-h-[80%]"><div className="flex items-center justify-between p-4 border-b border-gray-100 bg-gray-50 rounded-t-xl"><div><h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm uppercase"><History className="h-4 w-4 text-blue-600" />Historique d'ajout</h3><p className="text-[10px] text-gray-500 mt-0.5 font-mono">{historyMaterial.materialCode}</p></div><button onClick={() => setHistoryMaterial(null)} className="p-1 hover:bg-gray-200 rounded-full text-gray-500"><X className="h-5 w-5" /></button></div><div className="overflow-y-auto p-0 flex-1 custom-scrollbar">{historyMaterial.history && historyMaterial.history.length > 0 ? (<div className="divide-y divide-gray-100">{historyMaterial.history.slice().reverse().map((log) => { const diff = log.newQuantity - log.previousQuantity; const isAddition = log.newQuantity > log.previousQuantity; return (<div key={log.id} className="p-3 hover:bg-gray-50 flex items-center justify-between group transition-colors"><div className="flex flex-col"><span className={`text-lg font-bold ${isAddition ? 'text-green-600' : 'text-red-500'}`}>{isAddition ? '+' : ''}{format3Decimals(diff)}</span><span className="text-[10px] text-gray-400">{new Date(log.timestamp).toLocaleString()}</span></div><div className="text-right"><div className="text-[10px] font-bold bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full inline-block uppercase mb-1">{log.username || 'Système'}</div><div className="text-[9px] text-gray-300">{format3Decimals(log.previousQuantity)} → {format3Decimals(log.newQuantity)}</div></div></div>); })}</div>) : (<p className="text-center text-gray-400 text-sm py-8">Aucun historique disponible.</p>)}</div></div></div>)}

                {isAddModalOpen && (<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm no-print animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-md border border-gray-200 overflow-hidden"><div className="px-6 py-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center"><h3 className="font-bold text-gray-900">Ajouter une ligne manuelle</h3><button onClick={() => setIsAddModalOpen(false)} className="text-gray-400 hover:text-gray-600"><X className="h-5 w-5" /></button></div><form onSubmit={handleAddSubmit} className="p-6 space-y-4"><div className="grid grid-cols-2 gap-4"><div className="space-y-1"><label className="text-xs font-semibold text-gray-500 uppercase">Code Matière</label><input required type="text" placeholder="Ex: 020..." value={newMaterialData.materialCode} onChange={e => setNewMaterialData({ ...newMaterialData, materialCode: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none" /></div><div className="space-y-1"><label className="text-xs font-semibold text-gray-500 uppercase">Emplacement</label><input type="text" value={newMaterialData.location} onChange={e => setNewMaterialData({ ...newMaterialData, location: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none" /></div></div><div className="space-y-1"><label className="text-xs font-semibold text-gray-500 uppercase">Désignation</label><input required type="text" placeholder="Description..." value={newMaterialData.designation} onChange={e => setNewMaterialData({ ...newMaterialData, designation: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none" /></div><div className="grid grid-cols-2 gap-4"><div className="space-y-1"><label className="text-xs font-semibold text-gray-500 uppercase">Quantité</label><input required type="number" min="0.001" step="0.001" value={newMaterialData.quantity} onChange={e => setNewMaterialData({ ...newMaterialData, quantity: format3Decimals(Number(e.target.value)) })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none" /></div><div className="space-y-1"><label className="text-xs font-semibold text-gray-500 uppercase">Unité</label><input type="text" value={newMaterialData.unit} onChange={e => setNewMaterialData({ ...newMaterialData, unit: e.target.value })} className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none" /></div></div><div className="pt-2 flex gap-3"><button type="button" onClick={() => setIsAddModalOpen(false)} className="flex-1 py-2.5 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium text-sm transition-colors">Annuler</button><button type="submit" className="flex-1 py-2.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm transition-colors flex items-center justify-center gap-2 shadow-md"><Save className="h-4 w-4" /> Enregistrer</button></div></form></div></div>)}
                {isCancelBlockedOpen && (<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border-2 border-red-500 overflow-hidden"><div className="p-6 text-center"><div className="mx-auto w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4"><Ban className="h-6 w-6 text-red-600" /></div><h3 className="text-lg font-bold text-gray-900 mb-2">Action Impossible !</h3><div className="text-sm text-gray-600 space-y-2 mb-6"><p>Le système a détecté que le stock a déjà été entamé pour cet ordre.</p><div className="bg-red-50 p-3 rounded-lg border border-red-100 text-red-800 text-xs text-left"><strong>Raison :</strong> Au moins une ligne possède une quantité préparée supérieure à 0.</div><p>Veuillez remettre toutes les quantités préparées à 0 avant d'annuler.</p></div><button onClick={() => setIsCancelBlockedOpen(false)} className="w-full py-2.5 bg-slate-800 hover:bg-slate-800 text-white font-black rounded-lg transition-colors shadow-lg">J'ai compris</button></div></div></div>)}
                {isCancelConfirmOpen && (<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border border-gray-200 overflow-hidden"><div className="p-6"><div className="flex items-center gap-3 mb-4"><div className="w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center flex-shrink-0"><AlertOctagon className="h-5 v-5 text-orange-600" /></div><div><h3 className="text-lg font-bold text-gray-900">Annuler l'Ordre ?</h3><p className="text-xs text-gray-500 font-mono">OF: {order.workOrderNumber}</p></div></div><div className="text-sm text-gray-600 mb-6 bg-orange-50 p-3 rounded-lg border border-orange-100"><p className="font-bold text-orange-800 mb-1">Attention :</p><ul className="list-disc list-inside space-y-1 text-xs"><li>Cette action est <strong>irréversible</strong>.</li><li>L'ordre sera marqué comme <strong>ARCHIVÉ</strong>.</li><li>Le chronomètre sera arrêté définitivement.</li></ul></div><div className="flex gap-3"><button onClick={() => setIsCancelConfirmOpen(false)} className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors">Non, Retour</button><button onClick={confirmCancelAction} className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg transition-colors shadow-md flex items-center justify-center gap-2"><Trash2 className="h-4 w-4" /> Oui, Annuler</button></div></div></div></div>)}
                {isResetTimerConfirmOpen && (<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border border-gray-200 p-6 text-center"><div className="mx-auto w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mb-4"><RotateCcw className="h-6 w-6 text-gray-600" /></div><h3 className="text-lg font-bold text-gray-900 mb-2">Réinitialiser le Chrono ?</h3><p className="text-sm text-gray-500 mb-6">Le temps sera remis à <strong>00:00:00</strong> et le statut passera à "Début".</p><div className="flex gap-3"><button onClick={() => setIsResetTimerConfirmOpen(false)} className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition-colors">Annuler</button><button onClick={() => { onUpdateTimer(order.id, { seconds: 0, status: 'idle' }); setIsResetTimerConfirmOpen(false); }} className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg font-bold transition-colors shadow-md">Confirmer</button></div></div></div>)}
                {isResetPrepConfirmOpen && (<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in zoom-in-95"><div className="bg-white rounded-xl shadow-2xl w-full max-w-sm border-2 border-orange-500 overflow-hidden"><div className="p-6 text-center"><div className="mx-auto w-12 h-12 bg-orange-50 rounded-full flex items-center justify-center mb-4"><RotateCcw className="h-6 w-6 text-orange-600" /></div><h3 className="text-lg font-bold text-gray-900 mb-2">Réinitialiser la Préparation ?</h3><p className="text-sm text-gray-500 mb-4">Toutes les données de préparation seront effacées :</p><ul className="text-xs text-left bg-orange-50 rounded-lg p-3 mb-6 space-y-1 text-orange-800 border border-orange-100"><li>⚠️ Quantités préparées remises à <strong>0</strong></li><li>⚠️ Chronomètre réinitialisé</li><li>⚠️ Statut remis à <strong>"En Attente"</strong></li><li>⚠️ Historique effacé</li></ul><div className="flex gap-3"><button onClick={() => setIsResetPrepConfirmOpen(false)} className="flex-1 py-2.5 bg-white border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors">Annuler</button><button onClick={() => { const t={seconds:0,status:'idle'as any,lastStartTime:undefined}; const m=order.materials.map(x=>({...x,pickedQuantity:0,history:[],isValidated:false})); onUpdateTimer(order.id,t); onUpdateOrder?.(order.id,{status:'pending',materials:m}); setIsResetPrepConfirmOpen(false); }} className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-lg transition-colors shadow-md">Oui, Réinitialiser</button></div></div></div></div>)}
            </div>
        </>
    );
};







