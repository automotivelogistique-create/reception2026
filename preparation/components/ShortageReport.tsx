
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { AlertTriangle, Search, FileDown, History, Filter, PackageCheck, RotateCcw, Truck, CheckSquare, X, Save, Hash, Cable, Tag, Plus, ArrowRight, PackagePlus, Archive, AlertCircle, RefreshCw, ChevronDown, ChevronRight, FileSpreadsheet, FileText, Edit2, Layers, Eraser } from 'lucide-react';
import { ManageShortageModal } from './ManageShortageModal';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { ManufacturingOrder, ShortageStatus, ReplenishmentLog, User, Material } from '../types';
import { utils, writeFile } from 'xlsx';

const generateUUID = () => {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
        try { return crypto.randomUUID(); } catch (e) { }
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
        const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
};

export type GroupByCriteria = 'none' | 'productCode' | 'materialCode' | 'status';

interface ShortageRow {
    materialId: string;
    orderId: string;
    workOrderNumber: string;
    productCode: string;
    targetQuantity: number;
    materialCode: string;
    designation: string;
    unit: string;
    requiredQty: number;
    preparedQty: number;
    initialMissingQty: number;
    replenishedQty: number;
    abandonedQty: number;
    remainingMissingQty: number;
    status: ShortageStatus;
    orderStatus: string;
    receivedQuantity: number;
    packageNumber: string;
    replenishmentHistory: ReplenishmentLog[];
    abandonmentHistory: ReplenishmentLog[];
    isShortageResolved?: boolean;
}

interface ShortageReportProps {
    orders: ManufacturingOrder[];
    onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
    onUpdateShortage: (orderId: string, materialId: string, updates: any) => void;
    onBulkUpdateShortage: (updates: Array<{ orderId: string, materialId: string, data: any }>) => void;
    onAddMaterial: (orderId: string, material: Material) => void;
    onResetReceptions?: () => void;
    canExport: boolean;
    canManage: boolean;
    currentUser: User | null;
}

const format3Decimals = (val: number) => Number(val.toFixed(3));

const ShortageRowItem: React.FC<{
    row: ShortageRow;
    isSelected: boolean;
    isEditMode: boolean;
    showArchived: boolean;
    canManage: boolean;
    onToggleRow: (row: ShortageRow) => void;
    onStatusChange: (row: ShortageRow, status: ShortageStatus) => void;
    onUpdateReplenished: (row: ShortageRow, newQty: number, historyLog: ReplenishmentLog | null) => void;
    onUndoArchive: (row: ShortageRow) => void;
    onOpenModal: (row: ShortageRow) => void;
    onPrintLabel: (row: ShortageRow) => void;
    currentUser?: User | null;
}> = ({
    row, isSelected, isEditMode, showArchived, canManage,
    onToggleRow, onStatusChange, onUpdateReplenished, onUndoArchive, onOpenModal, onPrintLabel, currentUser
}) => {
        const [localReplenished, setLocalReplenished] = useState(row.replenishedQty.toString());
        const [localRemaining, setLocalRemaining] = useState(row.remainingMissingQty.toString());
        const [showHistory, setShowHistory] = useState(false);
        const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({});
        const historyIconRef = useRef<HTMLDivElement>(null);

        useEffect(() => {
            setLocalReplenished(row.replenishedQty.toString());
            setLocalRemaining(row.remainingMissingQty.toString());
        }, [row.replenishedQty, row.remainingMissingQty]);

        const toggleHistory = (e: React.MouseEvent) => {
            e.stopPropagation();
            if (showHistory) return setShowHistory(false);
            if (historyIconRef.current) {
                const rect = historyIconRef.current.getBoundingClientRect();
                let left = rect.left + (rect.width / 2) - 200;
                if (left < 10) left = 10;
                if (left + 280 > window.innerWidth) left = window.innerWidth - 290;
                setTooltipStyle({ position: 'fixed', top: `${rect.bottom + 5}px`, left: `${left}px`, zIndex: 9999 });
                setShowHistory(true);
            }
        };

        const getStatusBadge = (status: ShortageStatus) => {
            switch (status) {
                case 'replenished': return <span className="bg-green-100 text-green-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-green-200 uppercase">Clôturé</span>;
                case 'partially_replenished': return <span className="bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-blue-200 uppercase">Partiel</span>;
                case 'semi_finished': return <span className="bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-purple-200 uppercase">Semi-Fini</span>;
                case 'archived': return <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-gray-200 uppercase">Archivé</span>;
                case 'cancelled': return <span className="bg-red-50 text-red-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-red-200 uppercase line-through">Annulé</span>;
                default: return <span className="bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full text-[10px] font-bold border border-yellow-200 uppercase">En attente</span>;
            }
        };

        const handleInputStrChange = (valStr: string, setter: (v: string) => void) => {
            const cleaned = valStr.replace(',', '.');
            if (cleaned === '' || /^[0-9]*\.?[0-9]*$/.test(cleaned)) {
                setter(cleaned);
            }
        };

        const handleReplenishedBlur = () => {
            let valRaw = parseFloat(localReplenished);
            if (isNaN(valRaw) || valRaw < 0) valRaw = 0;
            const val = Math.round(valRaw * 1000) / 1000;
            if (val > row.initialMissingQty) {
                setLocalReplenished(row.replenishedQty.toString());
                return;
            }
            if (Math.abs(val - row.replenishedQty) > 0.0001) {
                const diff = val - row.replenishedQty;
                let log: ReplenishmentLog | null = null;
                if (currentUser) log = { id: generateUUID(), timestamp: new Date().toISOString(), quantityAdded: diff, userId: currentUser.id, username: currentUser.username };
                onUpdateReplenished(row, val, log);
            } else { setLocalReplenished(val.toString()); }
        };

        const handleRemainingBlur = () => {
            let remainingRaw = parseFloat(localRemaining);
            if (isNaN(remainingRaw) || remainingRaw < 0) remainingRaw = 0;
            const remaining = Math.round(remainingRaw * 1000) / 1000;
            if (remaining > row.initialMissingQty) {
                setLocalRemaining(row.remainingMissingQty.toString());
                return;
            }
            const newReplenished = Math.round((row.initialMissingQty - remaining) * 1000) / 1000;
            if (Math.abs(newReplenished - row.replenishedQty) > 0.0001) {
                const diff = newReplenished - row.replenishedQty;
                let log: ReplenishmentLog | null = null;
                if (currentUser) log = { id: generateUUID(), timestamp: new Date().toISOString(), quantityAdded: diff, userId: currentUser.id, username: currentUser.username };
                onUpdateReplenished(row, newReplenished, log);
            } else { setLocalRemaining(remaining.toString()); }
        };

        const allHistory = useMemo(() => {
            const hist = [...(row.replenishmentHistory || [])];
            (row.abandonmentHistory || []).forEach(h => hist.push({ ...h, username: `${h.username} (ABANDON)` }));
            return hist.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
        }, [row.replenishmentHistory, row.abandonmentHistory]);

        return (
            <div className={`flex flex-col md:grid md:grid-cols-12 gap-3 p-4 md:px-6 md:py-3 border-b border-gray-100 transition-colors relative ${isSelected ? 'bg-blue-50/40' : 'hover:bg-gray-50'} ${showArchived ? 'opacity-80' : ''}`}>
                <div className="md:col-span-1 flex items-center justify-center absolute top-4 left-4 md:static"><input type="checkbox" checked={isSelected} onChange={() => onToggleRow(row)} className="h-5 w-5 md:h-4 md:w-4 text-blue-600 rounded border-gray-300 focus:ring-blue-500 cursor-pointer" /></div>
                <div className="md:hidden ml-8 flex justify-between items-start mb-2"><div><div className="font-bold text-gray-900 text-sm">{row.productCode}</div><div className="text-xs text-gray-500 flex items-center gap-1 font-mono"><Hash className="h-3 w-3" /> {row.workOrderNumber}</div></div><div>{isEditMode ? (<select value={row.status} onChange={(e) => onStatusChange(row, e.target.value as ShortageStatus)} className="text-[10px] font-bold uppercase p-1 rounded border border-gray-300 outline-none bg-white max-w-[100px]">{['pending', 'partially_replenished', 'replenished', 'semi_finished', 'archived', 'cancelled'].map(s => <option key={s} value={s}>{s}</option>)}</select>) : getStatusBadge(row.status)}</div></div>
                <div className="hidden md:block md:col-span-1"><span className="font-bold text-gray-900 text-xs flex items-center gap-1 truncate" title={row.productCode}><Cable className="h-3 w-3 text-gray-400" />{row.productCode}</span></div>
                <div className="hidden md:block md:col-span-1"><span className="text-xs font-mono text-gray-500 flex items-center gap-1 truncate" title={row.workOrderNumber}><Hash className="h-3 w-3" />{row.workOrderNumber}</span></div>
                <div className="col-span-12 md:col-span-3 flex flex-col justify-center mb-2 md:mb-0 ml-8 md:ml-0"><div className="flex items-baseline gap-2"><span className="text-sm md:text-xs font-mono font-bold text-gray-800 truncate" title={row.materialCode}>{row.materialCode}</span><span className="md:hidden text-xs font-bold text-red-600 bg-red-50 px-1.5 rounded">-{format3Decimals(row.remainingMissingQty)}</span></div>{row.orderStatus === 'delivered' && (<div className="my-1"><span className="inline-flex items-center gap-1 bg-gray-100 text-gray-600 border border-gray-200 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase"><Truck className="h-3 w-3" />LIVRÉ</span></div>)}<p className="text-xs md:text-[10px] text-gray-600 md:text-gray-500 line-clamp-2 md:line-clamp-1 leading-tight" title={row.designation}>{row.designation}</p></div>
                <div className="hidden md:flex md:col-span-1 items-center justify-center">{isEditMode ? (<select value={row.status} onChange={(e) => onStatusChange(row, e.target.value as ShortageStatus)} className="text-[10px] font-bold uppercase p-1 rounded border border-gray-300 outline-none bg-white w-full"><option value="pending">En attente</option><option value="partially_replenished">Partiel</option><option value="replenished">Clôturé</option><option value="semi_finished">Semi-Fini</option><option value="archived">Archivé</option><option value="cancelled">Annulé</option></select>) : getStatusBadge(row.status)}</div>
                <div className="col-span-12 md:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-0 bg-gray-50 md:bg-transparent p-2 md:p-0 rounded-lg border md:border-none border-gray-100">
                    <div className="flex flex-row justify-between md:flex-col md:justify-center md:items-center text-center md:border-l md:border-gray-100 md:border-dashed px-2 md:px-0"><span className="md:hidden text-xs text-gray-500 font-medium">Reçu (Import)</span>{row.receivedQuantity > 0 ? (<span className="text-xs font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-100 block w-fit md:mx-auto">{format3Decimals(row.receivedQuantity)}</span>) : (<span className="text-gray-300 text-[10px]">-</span>)}</div>
                    <div className="flex flex-row justify-between md:flex-col md:justify-center md:items-center text-center md:border-r md:border-gray-100 md:border-dashed px-2 md:px-0"><span className="md:hidden text-xs text-gray-500 font-medium">Colis N°</span>{row.packageNumber ? (<div className="flex flex-wrap justify-end md:justify-center gap-1">{row.packageNumber.split(',').map((pkg, idx) => (<span key={idx} className="text-[10px] font-mono text-gray-600 bg-white md:bg-gray-50 px-1.5 py-0.5 rounded border border-gray-200 whitespace-nowrap" title={pkg.trim()}>{pkg.trim()}</span>))}</div>) : (<span className="text-gray-300 text-[10px]">-</span>)}</div>
                    <div className="flex flex-row justify-between md:flex-col md:justify-center md:items-center text-center px-2 md:px-0 relative group"><span className="md:hidden text-xs text-gray-500 font-medium">Flux Réel</span><div className="flex items-center justify-end md:justify-center gap-1">{isEditMode ? (<input type="text" inputMode="decimal" value={localReplenished} onChange={(e) => handleInputStrChange(e.target.value, setLocalReplenished)} onBlur={handleReplenishedBlur} className="w-16 px-1 py-0.5 text-center text-xs font-medium text-blue-700 bg-white md:bg-blue-50 border border-blue-300 rounded outline-none" />) : (row.replenishedQty > 0 ? (<span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded">+{format3Decimals(row.replenishedQty)}</span>) : (<span className="text-gray-300 text-xs">-</span>))} {allHistory.length > 0 && (<div className="relative" ref={historyIconRef}><History className={`h-3.5 w-3.5 cursor-pointer transition-colors ${showHistory ? 'text-blue-600' : 'text-gray-400 hover:text-blue-600'}`} onClick={toggleHistory} />{showHistory && (<><div className="fixed inset-0 z-[9998]" onClick={(e) => { e.stopPropagation(); setShowHistory(false); }}></div><div className="fixed bg-white rounded-lg shadow-2xl border border-gray-200 p-3 text-left w-72 animate-in fade-in zoom-in-95 z-[9999]" style={tooltipStyle}><div className="text-[10px] font-bold text-gray-500 uppercase border-b border-gray-100 pb-1 mb-1 flex justify-between"><span>Historique d'ajout</span><span className="text-gray-300 text-[9px]">{allHistory.length} entrée(s)</span></div><div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar">{allHistory.slice().reverse().map((log) => (<div key={log.id} className="text-xs flex justify-between items-start text-gray-700 hover:bg-gray-50 p-1 rounded transition-colors"><div><span className={`font-bold ${log.quantityAdded > 0 ? 'text-green-600' : 'text-red-600'}`}>{log.quantityAdded > 0 ? '+' : ''}{format3Decimals(log.quantityAdded)}</span><span className="text-[9px] text-gray-400 block">{new Date(log.timestamp).toLocaleString()}</span></div><div className="text-[9px] bg-gray-100 px-1.5 py-0.5 rounded text-gray-600 font-medium border border-gray-200 max-w-[100px] truncate">{log.username}</div></div>))}</div></div></>)}</div>)}</div>{row.abandonedQty > 0 && <span className="text-[8px] text-purple-600 font-black uppercase mt-0.5 block">Abd: {format3Decimals(row.abandonedQty)}</span>}</div>
                    <div className="flex flex-row justify-between md:flex-col md:justify-center md:items-center text-center font-bold px-2 md:px-0"><span className="md:hidden text-xs text-gray-500 font-medium">Reste à faire</span>{isEditMode ? (<input type="text" inputMode="decimal" value={localRemaining} onChange={(e) => handleInputStrChange(e.target.value, setLocalRemaining)} onBlur={handleRemainingBlur} className={`w-16 px-1 py-0.5 text-center text-xs font-bold rounded outline-none ${parseFloat(localRemaining) <= 0 ? 'bg-green-50 text-green-700 border border-green-300' : 'bg-red-50 text-red-700 border border-red-300'}`} />) : (row.remainingMissingQty <= 0 ? (<span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold whitespace-nowrap bg-green-100 text-green-700">OK</span>) : (<span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-bold whitespace-nowrap ${showArchived ? 'bg-gray-100 text-gray-500 line-through' : 'bg-red-100 text-red-700'}`}>-{format3Decimals(row.remainingMissingQty)}</span>))}</div>
                </div>
                {canManage && (
                    <div className="col-span-12 md:col-span-1 flex justify-end items-center gap-2 mt-1 md:mt-0">
                        {showArchived ? (
                            <button type="button" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onUndoArchive(row); }} className="p-2 bg-white border border-gray-300 hover:bg-blue-50 hover:text-blue-600 text-gray-500 rounded-lg shadow-sm transition-colors cursor-pointer"><RotateCcw className="h-4 w-4" /></button>
                        ) : (
                            <>
                                <button onClick={() => onPrintLabel(row)} className="p-2 md:p-1.5 bg-white border border-gray-300 hover:bg-gray-50 hover:text-blue-600 text-gray-500 rounded-md shadow-sm transition-colors"><Tag className="h-4 w-4" /></button>
                                <button onClick={() => onOpenModal(row)} className="flex items-center gap-1 px-4 md:px-3 py-2 md:py-1.5 bg-slate-800 hover:bg-slate-700 text-white rounded text-xs font-medium transition-colors shadow-sm"><Truck className="h-3 w-3" /><span>Traiter</span></button>
                            </>
                        )}
                    </div>
                )}
            </div>
        );
    };

export const ShortageReport: React.FC<ShortageReportProps> = ({
    orders, onUpdateQuantity, onUpdateShortage, onBulkUpdateShortage, onAddMaterial, onResetReceptions, canExport, canManage, currentUser
}) => {
    const [searchTerm, setSearchTerm] = useState('');
    const [modalOpen, setModalOpen] = useState(false);
    const [selectedShortage, setSelectedShortage] = useState<ShortageRow | null>(null);
    const [replenishInput, setReplenishInput] = useState<string>('');
    const [abandonInput, setAbandonInput] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [showArchived, setShowArchived] = useState(false);
    const [statusFilter, setStatusFilter] = useState<ShortageStatus | 'all'>('all');
    const [isEditMode, setIsEditMode] = useState(false);
    const [groupBy, setGroupBy] = useState<GroupByCriteria>('none');
    const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [showExportMenu, setShowExportMenu] = useState(false);
    const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);

    const theme = useMemo(() => showArchived ? { bgHeader: 'bg-slate-50', textTitle: 'text-slate-800', badgeBg: 'bg-slate-200', badgeText: 'text-slate-700', tableHeader: 'bg-slate-100 text-slate-700', accentColor: 'text-slate-700' } : { bgHeader: 'bg-red-50', textTitle: 'text-red-800', badgeBg: 'bg-red-100', badgeText: 'text-red-800', tableHeader: 'bg-red-50/50 text-red-800', accentColor: 'text-red-700' }, [showArchived]);

    const toggleGroup = (key: string) => setCollapsedGroups(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
    const getRowKey = (row: ShortageRow) => `${row.orderId}_${row.materialId}`;

    const shortageRows = useMemo(() => {
        const rows: ShortageRow[] = [];
        orders.forEach(order => {
            if (order.status === 'cancelled') return;
            const isPrepCycleFinished = ['finished', 'delivered'].includes(order.status) || (order.timer && order.timer.status === 'finished');
            if (!isPrepCycleFinished) return;

            order.materials.forEach(mat => {
                const isResolved = mat.isShortageResolved === true;
                const abandoned = mat.abandonedQuantity || 0;
                const physicalMissing = mat.quantity - mat.pickedQuantity;
                // Include both:
                // 1. Non-validated items with missing quantity
                // 2. Validated items where picked < required (shortage was validated but not resolved)
                const isCurrentlyMissing = physicalMissing - abandoned > 0.0001;
                const isShortageValidated = mat.isValidated === true && mat.pickedQuantity < mat.quantity;

                if ((!showArchived && (isCurrentlyMissing || isShortageValidated) && !isResolved) || (showArchived && isResolved)) {
                    const replenished = mat.replenishedQuantity || 0;
                    const initialMissing = Math.round((mat.quantity - (mat.pickedQuantity - replenished)) * 1000) / 1000;
                    const remaining = Math.round((mat.quantity - mat.pickedQuantity - abandoned) * 1000) / 1000;

                    rows.push({
                        orderId: order.id, workOrderNumber: order.workOrderNumber, productCode: order.productCode, targetQuantity: order.targetQuantity, orderStatus: order.status,
                        materialId: mat.id, materialCode: mat.materialCode, designation: mat.designation, unit: mat.unit, requiredQty: mat.quantity, preparedQty: mat.pickedQuantity,
                        initialMissingQty: initialMissing,
                        replenishedQty: replenished,
                        abandonedQty: abandoned,
                        remainingMissingQty: remaining,
                        status: mat.shortageStatus || 'pending', receivedQuantity: mat.receivedQuantity || 0, packageNumber: mat.packageNumber || '',
                        replenishmentHistory: mat.replenishmentHistory || [],
                        abandonmentHistory: mat.abandonmentHistory || []
                    });
                }
            });
        });
        return rows.filter(r => (r.materialCode.toLowerCase().includes(searchTerm.toLowerCase()) || r.designation.toLowerCase().includes(searchTerm.toLowerCase()) || r.workOrderNumber.toLowerCase().includes(searchTerm.toLowerCase()) || r.productCode.toLowerCase().includes(searchTerm.toLowerCase()) || r.packageNumber.toLowerCase().includes(searchTerm.toLowerCase())) && (statusFilter === 'all' || r.status === statusFilter));
    }, [orders, searchTerm, showArchived, statusFilter]);

    const groupedRows = useMemo<Record<string, ShortageRow[]> | null>(() => {
        if (groupBy === 'none') return null;
        const groups: Record<string, ShortageRow[]> = {};
        shortageRows.forEach(row => {
            const key = groupBy === 'productCode' ? row.productCode : groupBy === 'materialCode' ? row.materialCode : row.status;
            if (!groups[key]) groups[key] = [];
            groups[key].push(row);
        });
        return groups;
    }, [shortageRows, groupBy]);

    /* REMOVED: handleReplenishInputChange, handleAbandonInputChange (managed in modal) */

    const handleReplenishSubmit = (qty: number) => {
        if (!selectedShortage) return;
        if (qty <= 0) return setError("Veuillez entrer une quantité valide.");
        if (qty > selectedShortage.remainingMissingQty + 0.001) {
            alert(`La quantité ne peut pas excéder le reste à faire (${selectedShortage.remainingMissingQty}).`);
            return;
        }
        const newTotalReplenished = Math.round((selectedShortage.replenishedQty + qty) * 1000) / 1000;
        const isFullyReplenished = Math.round((newTotalReplenished + selectedShortage.abandonedQty) * 1000) / 1000 >= selectedShortage.initialMissingQty - 0.001;
        let newStatus: ShortageStatus = isFullyReplenished ? 'replenished' : 'partially_replenished';
        const updates: any = { replenishedQuantity: newTotalReplenished, shortageStatus: newStatus, isShortageResolved: isFullyReplenished };
        if (currentUser) updates.replenishmentHistory = [...(selectedShortage.replenishmentHistory || []), { id: generateUUID(), timestamp: new Date().toISOString(), quantityAdded: qty, userId: currentUser.id, username: currentUser.username }];
        onUpdateShortage(selectedShortage.orderId, selectedShortage.materialId, updates);
        setModalOpen(false);
    };

    const handleAbandonSubmit = (qty: number) => {
        if (!selectedShortage) return;
        if (qty <= 0) return setError("Veuillez entrer une quantité valide.");
        if (qty > selectedShortage.remainingMissingQty + 0.001) {
            alert(`L'abandon ne peut pas excéder le reste à faire (${selectedShortage.remainingMissingQty}).`);
            return;
        }

        const newTotalAbandoned = Math.round((selectedShortage.abandonedQty + qty) * 1000) / 1000;
        const isFullyResolved = Math.round((newTotalAbandoned + selectedShortage.replenishedQty) * 1000) / 1000 >= selectedShortage.initialMissingQty - 0.001;

        const updates: any = {
            abandonedQuantity: newTotalAbandoned,
            shortageStatus: isFullyResolved ? 'semi_finished' : 'partially_replenished',
            isShortageResolved: isFullyResolved
        };
        if (currentUser) {
            updates.abandonmentHistory = [
                ...(selectedShortage.abandonmentHistory || []),
                { id: generateUUID(), timestamp: new Date().toISOString(), quantityAdded: qty, userId: currentUser.id, username: `${currentUser.username}` }
            ];
        }
        onUpdateShortage(selectedShortage.orderId, selectedShortage.materialId, updates);
        setModalOpen(false);
    };

    const handleToggleRow = (row: ShortageRow) => {
        const key = getRowKey(row);
        setSelectedIds(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
    };

    const handleInlineStatusChange = (row: ShortageRow, status: ShortageStatus) => { onUpdateShortage(row.orderId, row.materialId, { shortageStatus: status }); };

    const handleUpdateReplenished = (row: ShortageRow, newQty: number, historyLog: ReplenishmentLog | null) => {
        const isFullyResolved = Math.round((newQty + row.abandonedQty) * 1000) / 1000 >= row.initialMissingQty - 0.001;
        const updates: any = { replenishedQuantity: newQty, shortageStatus: isFullyResolved ? 'replenished' : 'partially_replenished', isShortageResolved: isFullyResolved };
        if (historyLog) updates.replenishmentHistory = [...(row.replenishmentHistory || []), historyLog];
        onUpdateShortage(row.orderId, row.materialId, updates);
    };

    const handleUndoArchive = (row: ShortageRow) => {
        onUpdateShortage(row.orderId, row.materialId, {
            isShortageResolved: false,
            shortageStatus: 'pending',
            abandonedQuantity: 0
        });
    };

    const openManageModal = (row: ShortageRow) => {
        setSelectedShortage(row);
        /* removed reset inputs */
        setError(null);
        setModalOpen(true);
    };

    const handleForceClose = () => {
        if (!selectedShortage) return;
        const updates: any = {
            isShortageResolved: true,
            shortageStatus: 'semi_finished',
            // On considère que tout le reste est abandonné
            abandonedQuantity: Math.round((selectedShortage.requiredQty - selectedShortage.preparedQty) * 1000) / 1000
        };
        if (currentUser) {
            updates.abandonmentHistory = [
                ...(selectedShortage.abandonmentHistory || []),
                {
                    id: generateUUID(),
                    timestamp: new Date().toISOString(),
                    quantityAdded: updates.abandonedQuantity - selectedShortage.abandonedQty,
                    userId: currentUser.id,
                    username: `${currentUser.username} (FORCÉ)`
                }
            ];
        }
        onUpdateShortage(selectedShortage.orderId, selectedShortage.materialId, updates);
        setModalOpen(false);
    };

    const getRowsToExport = () => {
        if (selectedIds.size === 0) return shortageRows;
        return shortageRows.filter(r => selectedIds.has(getRowKey(r)));
    };

    const handlePrintLabel = (row: ShortageRow) => {
        const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [100, 30] });
        doc.setLineWidth(0.3); doc.rect(1, 1, 98, 28);
        doc.setFontSize(8); doc.text(`Code Câble: ${row.productCode} / OF: ${row.workOrderNumber}`, 3, 6); doc.line(1, 8, 99, 8);
        doc.setFontSize(9); doc.setFont("helvetica", "bold"); doc.text(`Code Composant: ${row.materialCode}`, 3, 13); doc.line(1, 15, 99, 15);
        doc.setFont("helvetica", "normal"); doc.setFontSize(8);
        const d = row.designation.length > 50 ? row.designation.substring(0, 50) + '...' : row.designation;
        doc.text(`Désignation: ${d}`, 3, 20); doc.line(1, 22, 99, 22);
        doc.line(65, 22, 65, 29); doc.setFont("helvetica", "bold"); doc.text(`Qté Traitée: ${format3Decimals(row.replenishedQty)}`, 3, 27);
        doc.setFont("helvetica", "normal"); doc.text(`${new Date().toLocaleDateString()}`, 67, 27);
        doc.save(`Etiquette_Manquant_${row.materialCode}.pdf`);
    };

    return (
        <div id="shortage-report-container" className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-[calc(100vh-8rem)] overflow-hidden relative">
            <div className={`p-4 md:p-6 border-b border-gray-100 ${theme.bgHeader} flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 transition-colors duration-300 no-print-header`}>
                <div className="w-full sm:w-auto">
                    <div className="flex items-center gap-2 mb-1">
                        <span className={`${theme.badgeBg} ${theme.badgeText} text-xs font-bold px-2 py-1 rounded border border-gray-200 uppercase tracking-wide flex items-center gap-1`}>
                            {showArchived ? <Archive className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                            {showArchived ? "Archives" : "Anomalies"}
                        </span>
                    </div>
                    <h2 className={`text-xl md:text-2xl font-bold ${theme.textTitle} break-words`}>
                        {showArchived ? "Manquants Archivés" : "Lignes Manquantes"}
                        <span className="text-gray-400 font-medium text-lg ml-2">– {shortageRows.length}</span>
                    </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                    {onResetReceptions && !showArchived && (<button onClick={() => setIsResetConfirmOpen(true)} className="flex items-center justify-center gap-2 px-3 py-2 bg-white text-purple-700 border border-purple-200 rounded-lg hover:bg-purple-50 text-sm font-bold shadow-sm whitespace-nowrap"><Eraser className="h-4 w-4" /><span className="hidden lg:inline">Vider Récep.</span></button>)}
                    {canExport && (<div className="relative"><button onClick={() => setShowExportMenu(!showExportMenu)} className={`flex items-center justify-center gap-2 px-3 py-2 bg-slate-800 text-white border border-slate-900 rounded-lg hover:bg-slate-900 text-sm font-bold transition-all active:scale-95`}><FileDown className="h-4 w-4" /><span className="hidden sm:inline">Exporter</span><ChevronDown className="h-3 w-3 opacity-70" /></button>{showExportMenu && (<><div className="fixed inset-0 z-40" onClick={() => setShowExportMenu(false)}></div><div className="absolute top-full right-0 mt-2 bg-white rounded-lg shadow-xl border border-gray-100 min-w-[200px] z-50 overflow-hidden animate-in fade-in zoom-in-95"><div className="p-1"><button onClick={() => { const data = getRowsToExport().map(r => ({ 'Câble': r.productCode, 'OF': r.workOrderNumber, 'Matière': r.materialCode, 'État': r.status, 'Reçu': r.receivedQuantity, 'Manquant': r.initialMissingQty, 'Reste': r.remainingMissingQty })); const ws = utils.json_to_sheet(data); const wb = utils.book_new(); utils.book_append_sheet(wb, ws, "Manquants"); writeFile(wb, `Manquants_${new Date().toLocaleDateString()}.xlsx`); setShowExportMenu(false); }} className="flex items-center gap-3 w-full px-4 py-3 text-sm text-gray-700 hover:bg-green-50 rounded-md transition-colors"><FileSpreadsheet className="h-4 w-4" />Excel (.xlsx)</button><button onClick={() => { const rows = getRowsToExport(); const doc = new jsPDF('landscape'); autoTable(doc, { head: [["Câble", "OF", "Matière", "État", "Reste"]], body: rows.map(r => [r.productCode, r.workOrderNumber, r.materialCode, r.status, r.remainingMissingQty]), startY: 20 }); doc.save(`Manquants_${new Date().toLocaleDateString()}.pdf`); setShowExportMenu(false); }} className="flex items-center gap-3 w-full px-4 py-3 text-sm text-gray-700 hover:bg-red-50 rounded-md transition-colors"><FileText className="h-4 w-4" />PDF (.pdf)</button></div></div></>)}</div>)}
                    {canManage && (<button onClick={() => setIsEditMode(!isEditMode)} className={`flex items-center gap-2 px-3 py-2 border rounded-lg text-sm font-medium shadow-sm transition-all active:scale-95 ${isEditMode ? 'bg-yellow-100 text-yellow-700 border-yellow-300' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`}><Edit2 className="h-4 w-4" /><span className="hidden sm:inline">{isEditMode ? 'Terminer' : 'Modifier'}</span></button>)}
                    <div className="relative min-w-[140px]"><div className="absolute inset-y-0 left-0 pl-2 flex items-center pointer-events-none"><Layers className="h-4 w-4 text-gray-400" /></div><select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupByCriteria)} className="pl-8 pr-8 py-2 w-full border border-gray-200 rounded-lg text-sm appearance-none cursor-pointer bg-white focus:ring-blue-500 truncate"><option value="none">Pas de groupe</option><option value="productCode">Par Câble</option><option value="materialCode">Par Matière</option><option value="status">Par État</option></select></div>
                    <button type="button" onClick={() => setShowArchived(!showArchived)} className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border transition-all shadow-sm ${showArchived ? 'bg-red-50 text-red-700 border-red-200' : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'}`}><History className="h-4 w-4" /><span className="hidden sm:inline">{showArchived ? "Actifs" : "Historique"}</span></button>
                </div>
                <div className="w-full sm:w-auto relative mt-2 sm:mt-0">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input type="text" placeholder="Rechercher..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className={`w-full sm:w-64 pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 ${showArchived ? 'focus:ring-slate-500' : 'focus:ring-red-500'}`} />
                </div>
            </div>
            <div className={`hidden md:grid ${theme.tableHeader} border-b border-gray-200 px-6 py-3 grid-cols-12 gap-2 text-xs font-semibold text-gray-600 uppercase tracking-wider items-center transition-colors duration-300`}>
                <div className="col-span-1 text-center no-print-col flex justify-center">
                    <input type="checkbox" checked={shortageRows.length > 0 && shortageRows.every(r => selectedIds.has(getRowKey(r)))} onChange={() => { if (selectedIds.size === shortageRows.length) setSelectedIds(new Set()); else setSelectedIds(new Set(shortageRows.map(r => getRowKey(r)))); }} className="h-4 w-4 text-blue-600 rounded border-gray-300 cursor-pointer" />
                </div>
                <div className="col-span-1">Câble</div>
                <div className="col-span-1">OF</div>
                <div className="col-span-3">Matière</div>
                <div className="col-span-1 text-center">État</div>
                <div className="col-span-1 text-center text-purple-700 border-l border-gray-200 border-dashed">Qté Reçue</div>
                <div className="col-span-1 text-center text-purple-700 border-r border-gray-200 border-dashed">Colis</div>
                <div className="col-span-1 text-center">Flux Réel</div>
                <div className={`col-span-1 text-center ${theme.accentColor}`}>Reste</div>
                {canManage && <div className="col-span-1 text-right no-print-col">Action</div>}
            </div>
            <div className="overflow-y-auto flex-1 p-0 divide-y divide-gray-100 bg-white mb-16 md:mb-0">
                {shortageRows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-12">
                        <AlertCircle className="h-12 w-12 mb-4 opacity-20" />
                        <p className="font-medium text-gray-600 text-lg">Aucun élément à afficher.</p>
                        <p className="text-sm text-gray-400 mt-1">Vérifiez que vos ordres ont bien été clôturés (bouton FIN).</p>
                    </div>
                ) : (
                    groupBy === 'none' || !groupedRows ?
                        shortageRows.map(row => (<ShortageRowItem key={getRowKey(row)} row={row} isSelected={selectedIds.has(getRowKey(row))} isEditMode={isEditMode} showArchived={showArchived} canManage={canManage} currentUser={currentUser} onToggleRow={handleToggleRow} onStatusChange={handleInlineStatusChange} onUpdateReplenished={handleUpdateReplenished} onUndoArchive={handleUndoArchive} onOpenModal={openManageModal} onPrintLabel={handlePrintLabel} />)) :
                        Object.entries(groupedRows as Record<string, ShortageRow[]>).map(([key, rows]) => (
                            <div key={key} className="border-b border-gray-100">
                                <button onClick={() => toggleGroup(key)} className="w-full flex items-center justify-between px-4 md:px-6 py-3 bg-gray-50 hover:bg-gray-100 transition-colors text-left">
                                    <div className="flex items-center gap-3">
                                        <span className="font-bold text-gray-800 text-sm">{key}</span>
                                        <span className="bg-white border border-gray-200 text-gray-500 px-2 py-0.5 rounded-full text-xs font-medium">{rows.length}</span>
                                    </div>
                                    <div className="print:hidden">{collapsedGroups.has(key) ? <ChevronRight className="h-4 w-4 text-gray-400" /> : <ChevronDown className="h-4 w-4 text-gray-400" />}</div>
                                </button>
                                <div className={`${collapsedGroups.has(key) ? 'hidden' : 'block'} bg-white divide-y divide-gray-50 border-l-4 border-gray-100`}>
                                    {rows.map(row => (<ShortageRowItem key={getRowKey(row)} row={row} isSelected={selectedIds.has(getRowKey(row))} isEditMode={isEditMode} showArchived={showArchived} canManage={canManage} currentUser={currentUser} onToggleRow={handleToggleRow} onStatusChange={handleInlineStatusChange} onUpdateReplenished={handleUpdateReplenished} onUndoArchive={handleUndoArchive} onOpenModal={openManageModal} onPrintLabel={handlePrintLabel} />))}
                                </div>
                            </div>
                        ))
                )}
            </div>

            {modalOpen && selectedShortage && (
                <ManageShortageModal
                    isOpen={modalOpen}
                    onClose={() => setModalOpen(false)}
                    order={orders.find(o => o.id === selectedShortage.orderId)!}
                    material={{
                        id: selectedShortage.materialId,
                        materialCode: selectedShortage.materialCode,
                        quantity: selectedShortage.requiredQty,
                        pickedQuantity: selectedShortage.preparedQty,
                        abandonedQuantity: selectedShortage.abandonedQty || 0,
                        replenishedQuantity: selectedShortage.replenishedQty || 0
                    } as Material}
                    onIncrementLink={handleReplenishSubmit}
                    onAbandonLink={handleAbandonSubmit}
                    onForceClose={handleForceClose}
                />
            )}

            {isResetConfirmOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-sm border border-gray-200 animate-in zoom-in-95">
                        <div className="flex items-center gap-3 mb-4 text-purple-600">
                            <Eraser className="h-6 w-6" />
                            <h3 className="text-lg font-bold">Réinitialiser Réceptions ?</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-6">Cela videra toutes les données importées de "Qté Reçue" et "N° Colis". Cette action est définitive.</p>
                        <div className="flex gap-3">
                            <button onClick={() => setIsResetConfirmOpen(false)} className="flex-1 py-2 bg-gray-100 rounded-lg font-bold text-gray-700 hover:bg-gray-200">Annuler</button>
                            <button onClick={() => { onResetReceptions?.(); setIsResetConfirmOpen(false); }} className="flex-1 py-2 bg-purple-600 text-white rounded-lg font-bold hover:bg-purple-700">Confirmer</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
