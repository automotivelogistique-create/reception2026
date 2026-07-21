import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ReconciliationStatus, ScannedItem, SessionMetadata, AppMode, InvoiceItem, QcDefectCriterion, QcProcedure, QualityRedListEntry } from '../types';
import { ReconciliationTable } from './ReconciliationTable';
import { UnifiedSearchScan } from './UnifiedSearchScan';

import { Scan, CheckCheck, History, FileText, Clock, AlertTriangle, Home, Filter, X, Box, Check, ShieldAlert, ShieldCheck, Shield, CheckCircle, XCircle, AlertCircle, Clock as ClockIcon, Search, ArrowLeft, ThumbsDown, Save, Eye, Ruler, FileText as FileTextIcon, Package, Calendar, Flag, Award, Unlock } from 'lucide-react';

const qcStatusOrder = { pending: 0, rejected: 1, none: 2, approved: 3 } as const;

const NON_CONFORMITY_TYPES = [
  'Defaut dimensionnel', 'Defaut esthetique', 'Defaut matiere',
  'Erreur reference', 'Erreur quantite', 'Emballage degrade',
  'Non-conforme documentaire', 'Conformite FIFO non respectee', 'Autre',
];

const DECISION_TYPES = ['Retour fournisseur', 'Tri', 'Mise au rebut', 'Derogation'];

interface DesktopReceptionViewProps {
  reconciliationData: ReconciliationStatus[];
  filteredData: ReconciliationStatus[];
  invoiceItems: import('../types').InvoiceItem[];
  scannedItems: ScannedItem[];
  sessionMeta: SessionMetadata;
  recentActivity: ScannedItem[];
  appMode: AppMode;
  uiConfig: { bgColor: string; themeColor: string; borderColor: string; bgLight: string; shadowColor: string; validateBtn: string; mainIcon: React.ComponentType<any>; };
  isValidated: boolean;
  canEdit: boolean;
  user: string;
  hasRight: (id: string) => boolean;
  anomalyCount: number;
  filterEcartOnly: boolean;
  onToggleFilter: (v: boolean) => void;
  onScan: (code: string, qty?: number, orderNum?: string) => void;
  onEditItem: (item: ReconciliationStatus) => void;
  onValidate: () => void;
  onExport: () => void;
  onOpenReliquatReport: () => void;
  onExitSession: () => void;
  onLogout: () => void;
  onQcDecision?: (scanId: string, qcStatus: 'approved' | 'rejected', details?: { 
    nonConformityType?: string; 
    decisionType?: string; 
    rejectedQuantity?: number;
    conformingQuantity?: number;
    nonConformingQuantity?: number;
  }) => void;
  onReceptionFromQc?: (code: string, orderNumber: string | undefined, quantity: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: QcProcedure }) => void;
  redList?: string[];
  redListEntries?: QualityRedListEntry[];
  onCloseRedList?: (entryId: string) => void;
}

export const DesktopReceptionView: React.FC<DesktopReceptionViewProps> = ({
  reconciliationData, invoiceItems, filteredData, sessionMeta, recentActivity, appMode, uiConfig,
  isValidated, canEdit, user, hasRight, anomalyCount, filterEcartOnly, onToggleFilter,
  onScan, onEditItem, onValidate, onExport, onOpenReliquatReport, onExitSession, onLogout,
  onQcDecision, onReceptionFromQc, redList, scannedItems, redListEntries, onCloseRedList,
}) => {
  const recentDisplay = recentActivity.slice(0, 10);
  const hasPendingQc = useMemo(() => scannedItems.some(s => 
    (s.requiresQC || redList.includes(s.code.toUpperCase())) && 
    (!s.qcStatus || s.qcStatus === 'pending' || (s.qcStatus === 'rejected' && (s.nonConformingQuantity ?? 0) > 0))
  ), [scannedItems, redList]);
  const hasQcNonConforming = useMemo(() => scannedItems.some(s => 
    (s.requiresQC || redList.includes(s.code.toUpperCase())) && 
    s.qcStatus === 'rejected' && (s.nonConformingQuantity ?? 0) > 0
  ), [scannedItems, redList]);

  // Articles à contrôler : croisement invoiceItems + redList
  const itemsToControl = useMemo(() => {
    const redSet = new Set(redList.map(c => c.toUpperCase()));
    return invoiceItems
      .filter(item => redSet.has(item.code.toUpperCase()))
      .map(item => {
        const scans = scannedItems.filter(s => s.code.toUpperCase() === item.code.toUpperCase());
        const hasQcPending = scans.some(s => s.qcStatus === 'pending');
        const hasQcApproved = scans.some(s => s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0);
        const hasQcRejected = scans.some(s => s.qcStatus === 'rejected' && (s.nonConformingQuantity ?? 0) > 0);
        const totalScanned = scans.reduce((sum, s) => sum + s.quantity, 0);
        
        let qcStatus: 'pending' | 'approved' | 'rejected' | 'none' = 'none';
        if (hasQcPending) qcStatus = 'pending';
        else if (hasQcRejected) qcStatus = 'rejected';
        else if (hasQcApproved) qcStatus = 'approved';
        
        return {
          item,
          totalScanned,
          qcStatus,
          scans,
        };
      })
      .sort((a, b) => {
        // Trier:qcStatusOrder = { pending: 0, rejected: 1, none: 2, approved: 3 };
        return (qcStatusOrder[a.qcStatus] - qcStatusOrder[b.qcStatus]);
      });
  }, [invoiceItems, redList, scannedItems]);

  const [selectedArticle, setSelectedArticle] = useState<ReconciliationStatus | null>(null);
  const [qtyInput, setQtyInput] = useState(1);
  const qtyInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectedArticle && qtyInputRef.current) {
      qtyInputRef.current.focus();
      qtyInputRef.current.select();
    }
  }, [selectedArticle]);

  const isQcBlocked = useMemo(() => {
    if (!selectedArticle) return false;
    const code = selectedArticle.item.code.toUpperCase();
    if (!redList || !redList.includes(code)) return false;
    return !scannedItems.some(s =>
      s.code.toUpperCase() === code && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
    );
  }, [selectedArticle, redList, scannedItems]);

  // QC detail panel state
  const [qcSelection, setQcSelection] = useState<{
    code: string;
    invoiceItem: InvoiceItem;
    scans: ScannedItem[];
    criteria: QcDefectCriterion[];
    redListEntry?: QualityRedListEntry;
  } | null>(null);
  const [qcCriteriaResults, setQcCriteriaResults] = useState<Record<string, 'pass' | 'fail'>>({});
  const [qcConformeQty, setQcConformeQty] = useState<number | ''>('');
  const [qcNonConformeQty, setQcNonConformeQty] = useState<number | ''>('');
  const [qcNonConformityType, setQcNonConformityType] = useState('');
  const [qcDecisionType, setQcDecisionType] = useState('');
  const [qcDone, setQcDone] = useState(false);
  const [receptionQty, setReceptionQty] = useState<number | ''>('');
  const [showCloseModal, setShowCloseModal] = useState(false);

  const handleDirectBarcode = (raw: string) => {
    const parts = raw.split(';');
    const code = parts[0].trim();
    const orderNum = parts.length >= 3 ? parts[1].trim() : undefined;
    const qty = parseInt(parts[parts.length - 1]) || 1;
    onScan(code, qty, orderNum);
    if (redList?.includes(code.toUpperCase()) && !qcSelection) {
      const invoiceItem = invoiceItems.find(i => i.code.toUpperCase() === code.toUpperCase());
      if (invoiceItem) {
        handleSelectForQc({ item: invoiceItem, scans: scannedItems.filter(s => s.code.toUpperCase() === code.toUpperCase()) });
      }
    }
  };

  const handleSelectArticle = (article: ReconciliationStatus) => {
    const code = article.item.code.toUpperCase();
    if (redList?.includes(code)) {
      const invoiceItem = invoiceItems.find(i => i.code.toUpperCase() === code);
      if (invoiceItem) {
        handleSelectForQc({ item: invoiceItem, scans: scannedItems.filter(s => s.code.toUpperCase() === code) });
        return;
      }
    }
    setSelectedArticle(article);
    setQtyInput(1);
  };

  const handleConfirmQty = () => {
    if (!selectedArticle || isQcBlocked) return;
    onScan(selectedArticle.item.code, qtyInput, selectedArticle.item.orderNumber);
    setSelectedArticle(null);
    setQtyInput(1);
  };

  // QC helpers
  const allCriteriaDone = qcSelection ? qcSelection.criteria.every(c => qcCriteriaResults[c.id] !== undefined) : false;
  const anyCriteriaFailed = qcSelection ? qcSelection.criteria.some(c => qcCriteriaResults[c.id] === 'fail') : false;
  const totalScanned = qcSelection ? qcSelection.scans.reduce((s, sc) => s + sc.quantity, 0) : 0;
  const parsedConforme = qcConformeQty === '' ? 0 : qcConformeQty;
  const parsedNonConforme = qcNonConformeQty === '' ? 0 : qcNonConformeQty;
  const maxReception = totalScanned - parsedNonConforme;

  const handleSelectForQc = useCallback((ctrl: { item: InvoiceItem; scans: ScannedItem[] }) => {
    const entry = (redListEntries || []).find(e => e.article_code.toUpperCase() === ctrl.item.code.toUpperCase());
    setQcSelection({
      code: ctrl.item.code,
      invoiceItem: ctrl.item,
      scans: ctrl.scans,
      criteria: entry?.criteria || [],
      redListEntry: entry,
    });
    setQcCriteriaResults({});
    setQcConformeQty('');
    setQcNonConformeQty('');
    setQcNonConformityType('');
    setQcDecisionType('');
    setQcDone(false);
    setReceptionQty('');
    setShowCloseModal(false);
  }, [redListEntries, scannedItems]);

  const handleTableRowClick = useCallback((row: ReconciliationStatus) => {
    if (!canEdit) return;
    const code = row.item.code.toUpperCase();
    if (redList.includes(code) && !scannedItems.some(s =>
      s.code.toUpperCase() === code && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
    )) {
      const ctrl = itemsToControl.find(c => c.item.code.toUpperCase() === code);
      if (ctrl) { handleSelectForQc(ctrl); return; }
    }
    onEditItem(row);
  }, [canEdit, redList, scannedItems, itemsToControl, onEditItem, handleSelectForQc]);

  const handleQcValidate = () => {
    if (!qcSelection || !allCriteriaDone) return;
    const cQty = qcConformeQty === '' ? 0 : qcConformeQty;
    const nQty = qcNonConformeQty === '' ? 0 : qcNonConformeQty;
    const qcStatus = anyCriteriaFailed ? 'rejected' : 'approved';

    const targetScan = qcSelection.scans.find(s => !s.qcStatus || s.qcStatus === 'pending') || qcSelection.scans[0];
    if (targetScan && onQcDecision) {
      onQcDecision(targetScan.id, qcStatus, {
        conformingQuantity: cQty,
        nonConformingQuantity: nQty,
        nonConformityType: anyCriteriaFailed ? qcNonConformityType : undefined,
        decisionType: anyCriteriaFailed ? qcDecisionType : undefined,
        rejectedQuantity: nQty,
      });
    }
    setQcDone(true);

    if (!anyCriteriaFailed && qcSelection.redListEntry && qcSelection.redListEntry.success_counter >= 2) {
      setShowCloseModal(true);
    }
  };

  const handleQcReception = () => {
    if (!qcSelection || receptionQty === '' || receptionQty === 0) return;
    const nQty = qcNonConformeQty === '' ? 0 : qcNonConformeQty;
    const cQty = qcConformeQty === '' ? 0 : qcConformeQty;
    onReceptionFromQc?.(qcSelection.code, qcSelection.invoiceItem.orderNumber, receptionQty as number, {
      status: anyCriteriaFailed ? 'rejected' : 'approved',
      conformingQuantity: cQty,
      nonConformingQuantity: nQty,
      procedure: { checks: [], startedAt: new Date().toISOString(), remarks: '' },
    });
    setQcSelection(null);
  };

  const handleCloseRedListConfirm = () => {
    if (qcSelection?.redListEntry && onCloseRedList) {
      onCloseRedList(qcSelection.redListEntry.id);
    }
    setShowCloseModal(false);
    setQcSelection(null);
  };

  const getCategoryIcon = (typeDefaut: string) => {
    const t = typeDefaut.toUpperCase();
    if (t.includes('VISUEL')) return <Eye size={14} />;
    if (t.includes('DIMENSION') || t.includes('COTE')) return <Ruler size={14} />;
    if (t.includes('DOCUMENT') || t.includes('FICHE')) return <FileTextIcon size={14} />;
    if (t.includes('EMBALLAGE') || t.includes('PACKAG')) return <Package size={14} />;
    if (t.includes('FIFO')) return <Calendar size={14} />;
    return <Flag size={14} />;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* ── Internal Desktop Header Bar ── */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 px-5 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-slate-800">
            Session <span className="text-indigo-600">{sessionMeta.reference}</span>
          </h2>
          {isValidated ? (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
              <CheckCheck size={12} className="mr-1" /> Clôturé
            </span>
          ) : (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-600 border border-slate-200">
              <Clock size={12} className="mr-1" /> En Cours
            </span>
          )}
          <span className="text-xs text-slate-400 ml-1">| {sessionMeta.thirdParty}</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => onToggleFilter(!filterEcartOnly)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border ${
              filterEcartOnly
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
            }`}
          >
            <Filter size={14} />
            Écarts uniquement
            {filterEcartOnly && <X size={14} className="ml-0.5" onClick={(e) => { e.stopPropagation(); onToggleFilter(false); }} />}
          </button>

          {hasRight('exporter_donnees_pdf_excel') && (
            <button onClick={onExport}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-xs font-bold hover:bg-emerald-700 transition-colors"
            >
              <FileText size={14} />
              Export Excel
            </button>
          )}

            {hasRight('generate_reliquat_report') && (
            <button onClick={onOpenReliquatReport}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold hover:bg-rose-100 transition-colors"
            >
              <AlertTriangle size={14} />
              Rapport Litige
            </button>
          )}

          <button onClick={onExitSession}
            className="flex items-center gap-1.5 px-3 py-1.5 text-slate-500 hover:text-slate-800 border border-slate-200 rounded-lg text-xs font-bold hover:bg-slate-50 transition-colors"
          >
            <Home size={14} />
            Sessions
          </button>
        </div>
      </div>

      {/* ── Grid Layout: 3 cols table + 1 col sidebar ── */}
      <div className="lg:grid lg:grid-cols-4 gap-6">
        {/* Left: Scan + Table (col-span-3) */}
        <div className="lg:col-span-3 flex flex-col gap-4">
          {/* Scan Zone */}
          {hasRight('scan_articles') && (
            <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200">
              <div className="flex items-center gap-3 mb-3">
                <div className={`${uiConfig.bgColor} p-2 rounded-lg`}>
                  <Scan size={20} className="text-white" />
                </div>
                <h3 className="font-bold text-slate-700 text-sm">Zone de Saisie & Scan Tactile</h3>
              </div>

              {!selectedArticle ? (
                <UnifiedSearchScan
                  articles={reconciliationData}
                  onSelectArticle={handleSelectArticle}
                  onBarcodeDetect={handleDirectBarcode}
                  disabled={isValidated}
                />
              ) : (
                /* Quantity Confirmation */
                <div className="bg-white p-4 rounded-2xl shadow-md border-2 border-indigo-100 animate-in fade-in zoom-in-95 duration-200">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <div className="text-xs text-indigo-500 font-bold uppercase mb-1">Article Sélectionné</div>
                      <h3 className="font-bold text-slate-800 text-lg">{selectedArticle.item.code}</h3>
                      <p className="text-sm text-slate-500 line-clamp-1">{selectedArticle.item.designation}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setSelectedArticle(null); setQtyInput(1); }}
                      className="p-1 hover:bg-slate-100 rounded-full text-slate-400"
                    >
                      <X size={20} />
                    </button>
                  </div>

                  {isQcBlocked && (
                    <div className="mb-3 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2">
                      <ShieldAlert size={18} className="text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm font-bold text-rose-800">Contrôle Qualité Requis</p>
                        <p className="text-xs text-rose-700 mt-0.5">
                          Cet article est sur la <strong>Liste Rouge</strong>. La réception quantitative est bloquée tant que le contrôle qualité n'est pas approuvé.
                          Rendez-vous dans l'onglet <strong>Qualité</strong> pour effectuer la validation.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3 items-end">
                    <div className="flex-1">
                      <label className="block text-xs font-bold text-slate-500 mb-1">Quantité Reçue</label>
                      <div className="relative">
                        <Box size={20} className="absolute top-3 left-3 text-slate-400" />
                        <input
                          ref={qtyInputRef}
                          type="number"
                          min="1"
                          value={qtyInput}
                          onChange={(e) => setQtyInput(parseInt(e.target.value) || 0)}
                          className={`block w-full pl-10 pr-4 py-3 rounded-xl text-lg font-bold focus:outline-none focus:ring-4 ${
                            isQcBlocked
                              ? 'bg-rose-50 border-2 border-rose-300 text-rose-500 cursor-not-allowed'
                              : 'bg-white border-2 border-indigo-500 text-indigo-700 focus:ring-indigo-100'
                          }`}
                          disabled={isQcBlocked}
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleConfirmQty}
                      disabled={isQcBlocked}
                      className={`flex-shrink-0 px-6 py-3 rounded-xl font-bold shadow-lg transition-all flex items-center gap-2 ${
                        isQcBlocked
                          ? 'bg-rose-300 text-white cursor-not-allowed'
                          : 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-indigo-200'
                      }`}
                    >
                      {isQcBlocked ? <ShieldAlert size={20} /> : <Check size={20} />}
                      {isQcBlocked ? 'QC Requis' : 'Confirmer'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Reconciliation Table */}
          <div className="flex-1 min-h-[300px] lg:min-h-0 relative">
            <ReconciliationTable
              data={filteredData}
              onRowClick={(row) => handleTableRowClick(row)}
              onEdit={(row) => canEdit && onEditItem(row)}
              readOnly={!canEdit}
              redList={redList}
              scannedItems={scannedItems}
            />
          </div>
        </div>

        {/* Right: History + Finalization (col-span-1) */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          {/* QC Panel — List or Detail mode */}
          {!qcSelection ? (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
              <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Shield size={14} className="text-rose-600" />
                  <h3 className="font-semibold text-slate-700 text-sm">Articles à Contrôler</h3>
                  <span className="text-xs font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full">{itemsToControl.length}</span>
                </div>
              </div>
              <div className="overflow-auto max-h-[250px] custom-scrollbar">
                {itemsToControl.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    <ShieldCheck size={24} className="mx-auto mb-2 opacity-30" />
                    Aucun article à contrôler
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {itemsToControl.map((ctrl, idx) => (
                      <li key={idx}
                        onClick={() => handleSelectForQc(ctrl)}
                        className="p-3 hover:bg-indigo-50 cursor-pointer flex justify-between items-center text-sm transition-colors">
                        <div className="overflow-hidden mr-2 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-800 block truncate max-w-[120px]">{ctrl.item.code}</span>
                            <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              ctrl.qcStatus === 'pending' ? 'bg-amber-100 text-amber-700' :
                              ctrl.qcStatus === 'rejected' ? 'bg-rose-100 text-rose-700' :
                              ctrl.qcStatus === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                              'bg-slate-100 text-slate-600'
                            }`}>
                              {ctrl.qcStatus === 'pending' ? 'EN ATTENTE' : 
                               ctrl.qcStatus === 'rejected' ? 'NON CONFORME' : 
                               ctrl.qcStatus === 'approved' ? 'APPROUVÉ' : 'À FAIRE'}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400 truncate">{ctrl.item.designation}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-mono text-slate-500 bg-slate-50 px-2 py-0.5 rounded">
                            {ctrl.totalScanned}/{ctrl.item.expectedQuantity}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            /* QC Detail Panel */
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
              <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button onClick={() => setQcSelection(null)}
                    className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-200 rounded-lg transition-colors">
                    <ArrowLeft size={16} />
                  </button>
                  <h3 className="font-semibold text-slate-700 text-sm">Contrôle: {qcSelection.code}</h3>
                </div>
                {qcSelection.redListEntry && (
                  <span className="text-[9px] text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded font-bold">
                    {qcSelection.redListEntry.success_counter}/3 lots
                  </span>
                )}
              </div>
              <div className="overflow-y-auto max-h-[400px] custom-scrollbar p-3 space-y-3">

                {/* Informations article */}
                <div className="text-xs text-slate-500">
                  <p className="text-[10px] text-slate-400 truncate">{qcSelection.invoiceItem.designation}</p>
                  <p>Scanné: <strong>{totalScanned}</strong> | Attendu: <strong>{qcSelection.invoiceItem.expectedQuantity}</strong></p>
                </div>

                {/* Critères dynamiques */}
                {qcSelection.criteria.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-bold text-slate-500 uppercase">Critères de contrôle</p>
                    {qcSelection.criteria.map(criterion => {
                      const result = qcCriteriaResults[criterion.id];
                      return (
                        <div key={criterion.id} className={`p-2.5 rounded-lg border transition-colors ${
                          result === 'pass' ? 'bg-emerald-50 border-emerald-200' :
                          result === 'fail' ? 'bg-rose-50 border-rose-200' :
                          'bg-slate-50 border-slate-200'
                        }`}>
                          <div className="flex items-center justify-between mb-1">
                            <div className="flex items-center gap-1.5">
                              <span className={result === 'pass' ? 'text-emerald-600' : result === 'fail' ? 'text-rose-600' : 'text-slate-400'}>
                                {getCategoryIcon(criterion.typeDefaut)}
                              </span>
                              <span className="text-[10px] font-bold text-slate-600">{criterion.typeDefaut}</span>
                              {criterion.isBlocking && <span className="text-[8px] font-bold text-rose-500 bg-rose-50 px-1 rounded">Bloquant</span>}
                            </div>
                            <div className="flex items-center gap-1">
                              <button onClick={() => setQcCriteriaResults(prev => ({ ...prev, [criterion.id]: 'pass' }))}
                                className={`p-1 rounded transition-colors ${result === 'pass' ? 'bg-emerald-200 text-emerald-800' : 'bg-slate-100 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'}`}
                                title="Conforme">
                                <CheckCircle size={12} />
                              </button>
                              <button onClick={() => setQcCriteriaResults(prev => ({ ...prev, [criterion.id]: 'fail' }))}
                                className={`p-1 rounded transition-colors ${result === 'fail' ? 'bg-rose-200 text-rose-800' : 'bg-slate-100 text-slate-400 hover:bg-rose-50 hover:text-rose-600'}`}
                                title="Non-conforme">
                                <XCircle size={12} />
                              </button>
                            </div>
                          </div>
                          <p className="text-[9px] text-slate-600">{criterion.description}</p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-3 text-center text-xs text-slate-400 bg-slate-50 rounded-lg">
                    Aucun critère configuré pour cet article
                  </div>
                )}

                {/* Quantités conformes / non-conformes */}
                {!qcDone && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Qté CONFORME</label>
                      <input type="text" inputMode="numeric"
                        value={qcConformeQty}
                        onChange={(e) => {
                          const v = e.target.value;
                          const val = v === '' ? '' : Math.max(0, parseInt(v) || 0);
                          setQcConformeQty(val);
                          if (val !== '' && qcNonConformeQty === '') {
                            setQcNonConformeQty(0);
                          }
                        }}
                        className="w-full px-2.5 py-2 text-sm border border-emerald-300 rounded-lg bg-white focus:border-emerald-500 outline-none text-center font-bold"
                        placeholder="0" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Qté NON-CONFORME</label>
                      <input type="text" inputMode="numeric"
                        value={qcNonConformeQty}
                        onChange={(e) => {
                          const v = e.target.value;
                          const val = v === '' ? '' : Math.max(0, parseInt(v) || 0);
                          setQcNonConformeQty(val);
                          if (val !== '' && qcConformeQty === '') {
                            setQcConformeQty(0);
                          }
                        }}
                        className="w-full px-2.5 py-2 text-sm border border-rose-300 rounded-lg bg-white focus:border-rose-500 outline-none text-center font-bold"
                        placeholder="0" />
                    </div>
                  </div>
                )}

                {/* Formulaire rejet si critère échoué */}
                {anyCriteriaFailed && !qcDone && (
                  <div className="space-y-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg">
                    <p className="text-[10px] font-bold text-rose-700">Détails du rejet</p>
                    <select value={qcNonConformityType}
                      onChange={(e) => setQcNonConformityType(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none">
                      <option value="">Type de non-conformité *</option>
                      {NON_CONFORMITY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                    <select value={qcDecisionType}
                      onChange={(e) => setQcDecisionType(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none">
                      <option value="">Décision</option>
                      {DECISION_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                )}

                {/* Bouton valider QC */}
                {!qcDone && (
                  <button onClick={handleQcValidate}
                    disabled={!allCriteriaDone}
                    className="w-full py-2.5 rounded-xl font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200">
                    <CheckCheck size={18} />
                    Valider le contrôle
                  </button>
                )}

                {/* Message QC fait */}
                {qcDone && !showCloseModal && (
                  <div className={`p-3 rounded-xl flex items-center gap-2 text-xs font-bold ${
                    anyCriteriaFailed ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  }`}>
                    {anyCriteriaFailed ? <X size={16} /> : <CheckCheck size={16} />}
                    {anyCriteriaFailed ? 'Contrôle non-conforme' : 'Contrôle validé'}
                  </div>
                )}

                {/* Réception quantitative après QC */}
                {qcDone && !showCloseModal && !anyCriteriaFailed && (
                  <div className="p-3 bg-white border border-indigo-100 rounded-xl space-y-2">
                    <p className="text-xs font-bold text-slate-700">Réception quantitative</p>
                    <p className="text-[10px] text-slate-500">
                      Max autorisé: <strong className="text-emerald-700">{Math.max(0, maxReception)}</strong>
                      {parsedNonConforme > 0 && <span className="text-rose-600"> ({parsedNonConforme} non-conforme(s))</span>}
                    </p>
                    <div className="flex items-center gap-2">
                      <input type="number" min="0" max={Math.max(0, maxReception)}
                        value={receptionQty}
                        onChange={(e) => {
                          const val = e.target.value === '' ? '' : Math.min(Math.max(0, maxReception), Math.max(0, parseInt(e.target.value) || 0));
                          setReceptionQty(val as any);
                        }}
                        placeholder="0"
                        className="flex-1 px-3 py-2.5 text-lg font-bold border-2 border-indigo-500 rounded-xl bg-white focus:outline-none focus:ring-4 focus:ring-indigo-100 text-center" />
                      <button onClick={handleQcReception}
                        disabled={receptionQty === '' || receptionQty === 0}
                        className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg shadow-emerald-200 flex items-center gap-2">
                        <Save size={16} /> Valider
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Modal 3 lots */}
          {showCloseModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 animate-in fade-in duration-150" onClick={() => setShowCloseModal(false)}>
              <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm animate-in zoom-in-95 duration-150 p-5 space-y-4" onClick={e => e.stopPropagation()}>
                <div className="flex items-center gap-3">
                  <Award size={24} className="text-emerald-600" />
                  <div>
                    <h3 className="font-bold text-slate-800 text-base">3 Lots Conformes</h3>
                    <p className="text-xs text-slate-500">Cet article a atteint 3 contrôles consécutifs sans défaut.</p>
                  </div>
                </div>
                <p className="text-sm text-slate-600">Souhaitez-vous le retirer de la Liste Rouge ?</p>
                <div className="flex gap-3 pt-2">
                  <button onClick={() => { setShowCloseModal(false); setQcSelection(null); }}
                    className="flex-1 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-50 transition-colors">
                    Maintenir en contrôle
                  </button>
                  <button onClick={handleCloseRedListConfirm}
                    className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2">
                    <Unlock size={16} /> Clôturer le suivi
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
              <History size={14} className="text-slate-500" />
              <h3 className="font-semibold text-slate-700 text-sm">Historique Récent</h3>
            </div>
            <div className="overflow-auto max-h-[300px] custom-scrollbar">
              {recentDisplay.length === 0 ? (
                <div className="p-6 text-center text-slate-400 text-xs">Aucun scan récent.</div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {recentDisplay.map((item) => (
                    <li key={item.id} className="p-3 hover:bg-slate-50 flex justify-between items-center text-sm">
                      <div className="overflow-hidden mr-2 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="font-bold text-slate-800 block truncate max-w-[120px]">{item.code}</span>
                          {(item.requiresQC || redList.includes(item.code.toUpperCase())) && (!item.qcStatus || item.qcStatus === 'pending') && (
                            <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" title="QC en attente"></span>
                          )}
                          {item.qcStatus === 'approved' && (
                            <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" title="QC Conforme"></span>
                          )}
                          {item.qcStatus === 'rejected' && (
                            <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0" title="QC Non-Conforme"></span>
                          )}
                        </div>
                        <span className="text-[10px] text-slate-400">
                          {item.operator} • {new Date(item.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {(item.requiresQC || redList.includes(item.code.toUpperCase())) && item.qcStatus === 'pending' && onQcDecision ? (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={(e) => { e.stopPropagation(); onQcDecision(item.id, 'approved'); }} className="p-1 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 transition-colors" title="Conforme">
                            <CheckCheck size={12} />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); onQcDecision(item.id, 'rejected'); }} className="p-1 bg-rose-100 text-rose-700 rounded hover:bg-rose-200 transition-colors" title="Non-Conforme">
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <span className={`text-sm font-bold flex-shrink-0 ${item.quantity > 0 ? 'text-indigo-600' : 'text-rose-600'}`}>
                          {item.quantity > 0 ? '+' : ''}{item.quantity}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
                )}
              </div>
            </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-3 sticky top-4">
            <h3 className="font-bold text-slate-700 text-sm flex items-center gap-2">
              <CheckCheck size={16} className="text-emerald-600" />
              Finalisation
            </h3>
            <div className="space-y-1 text-xs text-slate-500">
              <p><strong className="text-slate-700">{filteredData.length}</strong> lignes chargées</p>
              <p><strong className="text-rose-600">{anomalyCount}</strong> écart(s) détecté(s)</p>
              <p className="text-slate-400 text-[10px] mt-2">
                Vérifiez les écarts avant de clôturer. Les lignes en anomalie nécessitent une décision.
              </p>
            </div>
            {isValidated ? (
              hasRight('change_session_status') && (
                <button onClick={onValidate}
                  className="w-full py-2.5 bg-white text-indigo-600 border border-indigo-200 rounded-lg font-bold text-sm hover:bg-indigo-50 transition-colors flex items-center justify-center gap-2">
                  <CheckCheck size={16} /> Mettre à jour
                </button>
              )
            ) : hasRight('change_session_status') ? (
              <button onClick={onValidate}
                disabled={hasPendingQc || hasQcNonConforming}
                className={`w-full py-2.5 rounded-lg font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors ${
                  hasPendingQc || hasQcNonConforming
                    ? 'bg-rose-500 text-white cursor-not-allowed opacity-80'
                    : 'bg-indigo-600 text-white hover:bg-indigo-700'
                }`}>
                {hasPendingQc ? <AlertTriangle size={16} /> : <CheckCheck size={16} />}
                {hasPendingQc ? 'QC en attente' : hasQcNonConforming ? 'QC non conforme' : 'Clôturer la Réception'}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};