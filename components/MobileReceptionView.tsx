import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { ReconciliationStatus, ScannedItem, SessionMetadata, AppMode, InvoiceItem, QcDefectCriterion, QcProcedure, QualityRedListEntry } from '../types';
import { UnifiedSearchScan } from './UnifiedSearchScan';
import { ModificationHistory } from './ModificationHistory';

import { CheckCircle, XCircle, AlertTriangle, Clock, Menu, ChevronDown, ChevronUp, Filter, History, CheckCheck, Home, LogOut, Scan, X, Save, RotateCcw, Pencil, ShieldAlert, Shield, CheckCircle as CheckCircleIcon, XCircle as XCircleIcon, AlertCircle, Clock as ClockIcon, Search, ShieldCheck, ArrowLeft, ThumbsDown, Eye, Ruler, FileText, Package, Calendar, Flag, Award, Unlock } from 'lucide-react';

interface MobileReceptionViewProps {
  reconciliationData: ReconciliationStatus[];
  filteredData: ReconciliationStatus[];
  invoiceItems: import('../types').InvoiceItem[];
  scannedItems: ScannedItem[];
  sessionMeta: SessionMetadata;
  recentActivity: ScannedItem[];
  appMode: AppMode;
  uiConfig: { validateBtn: string; bgColor: string; themeColor: string; };
  isValidated: boolean;
  canEdit: boolean;
  user: string;
  hasRight: (id: string) => boolean;
  anomalyCount?: number;
  filterEcartOnly: boolean;
  onToggleFilter: (v: boolean) => void;
  showHistory: boolean;
  onToggleHistory: (v: boolean) => void;
  onScan: (code: string, qty?: number, orderNum?: string) => void;
  onEditItem: (item: ReconciliationStatus) => void;
  onSaveExpected?: (code: string, orderNumber: string | undefined, newExpected: number) => void;
  onSaveScannedDirect?: (code: string, orderNumber: string | undefined, newScanned: number, currentScanned: number) => void;
  onValidate: () => void;
  onExitSession: () => void;
  onLogout: () => void;
  onToggleRedListPanel: () => void;
  onQcDecision?: (scanId: string, qcStatus: 'approved' | 'rejected', details?: { 
    nonConformityType?: string; 
    decisionType?: string; 
    rejectedQuantity?: number;
    conformingQuantity?: number;
    nonConformingQuantity?: number;
  }) => void;
  redList?: string[];
  redListEntries?: QualityRedListEntry[];
  onReceptionFromQc?: (code: string, orderNumber: string | undefined, quantity: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: QcProcedure }) => void;
  onCloseRedList?: (entryId: string) => void;
}

const STATUS_BADGE: Record<string, { label: string; bg: string; border: string }> = {
  MATCH: { label: 'CONFORME', bg: 'bg-[#10B981]', border: 'border-l-emerald-500' },
  MISSING: { label: 'MANQUANT', bg: 'bg-[#EF4444]', border: 'border-l-red-500' },
  PARTIAL: { label: 'PARTIEL', bg: 'bg-[#F59E0B]', border: 'border-l-amber-500' },
  EXTRA: { label: 'EN TROP', bg: 'bg-[#F59E0B]', border: 'border-l-purple-500' },
};

const qcStatusOrder = { pending: 0, rejected: 1, none: 2, approved: 3 } as const;

export const MobileReceptionView: React.FC<MobileReceptionViewProps> = ({
  reconciliationData, invoiceItems, filteredData, sessionMeta, recentActivity, uiConfig,
  isValidated, canEdit, user, hasRight, onScan, onEditItem, onSaveExpected, onSaveScannedDirect,
  onValidate, onToggleRedListPanel, onExitSession, onLogout, filterEcartOnly, onToggleFilter,
  showHistory, onToggleHistory,
  onQcDecision, redList, scannedItems, redListEntries, onReceptionFromQc, onCloseRedList,
}) => {
  const [selectedArticle, setSelectedArticle] = useState<ReconciliationStatus | null>(null);
  const [addQty, setAddQty] = useState<number | ''>('');
  const [isEditing, setIsEditing] = useState(false);
  const [editExpected, setEditExpected] = useState(0);
  const [editScanned, setEditScanned] = useState(0);
  const [showArticleHistory, setShowArticleHistory] = useState(false);
  const qtyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (selectedArticle && qtyInputRef.current) {
      qtyInputRef.current.focus();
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
      .sort((a, b) => qcStatusOrder[a.qcStatus] - qcStatusOrder[b.qcStatus]);
  }, [invoiceItems, redList, scannedItems]);

  const handleSelectArticle = (article: ReconciliationStatus) => {
    setSelectedArticle(article);
    setAddQty('');
    setIsEditing(false);
  };

  const handleConfirmQty = () => {
    if (!selectedArticle || addQty === '' || addQty <= 0 || isQcBlocked) return;
    const newTotal = selectedArticle.scannedQuantity + addQty;
    onScan(selectedArticle.item.code, newTotal, selectedArticle.item.orderNumber);
    setSelectedArticle(null);
    setAddQty('');
    setIsEditing(false);
  };

  const handleSetToExpected = () => {
    if (!selectedArticle) return;
    const expected = selectedArticle.item.expectedQuantity;
    const current = selectedArticle.scannedQuantity;
    if (expected > current) {
      onScan(selectedArticle.item.code, expected, selectedArticle.item.orderNumber);
      setSelectedArticle(null);
      setAddQty('');
    }
  };

  const handleSaveDirectEdit = () => {
    if (!selectedArticle) return;
    const expectedChanged = editExpected !== selectedArticle.item.expectedQuantity;
    const scannedChanged = editScanned !== selectedArticle.scannedQuantity;
    if (expectedChanged && onSaveExpected) {
      onSaveExpected(selectedArticle.item.code, selectedArticle.item.orderNumber, editExpected);
    }
    if (scannedChanged) {
      if (onSaveScannedDirect) {
        onSaveScannedDirect(selectedArticle.item.code, selectedArticle.item.orderNumber, editScanned, selectedArticle.scannedQuantity);
      } else {
        const diff = editScanned - selectedArticle.scannedQuantity;
        if (diff !== 0) onScan(selectedArticle.item.code, diff, selectedArticle.item.orderNumber);
      }
    }
    setSelectedArticle(null);
    setAddQty('');
    setIsEditing(false);
  };

  const handleScanBarcode = (raw: string) => {
    const parts = raw.split(';');
    const code = parts[0].trim();
    const orderNum = parts.length >= 3 ? parts[1].trim() : undefined;
    const qty = parseInt(parts[parts.length - 1]) || 1;
    onScan(code, qty, orderNum);
  };

  const recentForHistory = recentActivity.slice(0, 20);
  const hasPendingQc = useMemo(() => scannedItems.some(s => 
    (s.requiresQC || redList.includes(s.code.toUpperCase())) && 
    (!s.qcStatus || s.qcStatus === 'pending' || (s.qcStatus === 'rejected' && (s.nonConformingQuantity ?? 0) > 0))
  ), [scannedItems, redList]);
  const hasQcNonConforming = useMemo(() => scannedItems.some(s => 
    (s.requiresQC || redList.includes(s.code.toUpperCase())) && 
    s.qcStatus === 'rejected' && (s.nonConformingQuantity ?? 0) > 0
  ), [scannedItems, redList]);

  // QC Modal State
  const [showQcModal, setShowQcModal] = useState(false);
  const [qcSelectedCode, setQcSelectedCode] = useState<string | null>(null);
  const [qcConformeQty, setQcConformeQty] = useState<number | ''>('');
  const [qcNonConformeQty, setQcNonConformeQty] = useState<number | ''>('');
  const [receptionQty, setReceptionQty] = useState<number | ''>('');
  const [selectedNonConformityType, setSelectedNonConformityType] = useState('');
  const [selectedDecisionType, setSelectedDecisionType] = useState('');
  const [qcCriteria, setQcCriteria] = useState<Record<string, { passed: boolean }>>({});
  const [showCloseModal, setShowCloseModal] = useState(false);

  const qcSelectedEntry = useMemo(() => {
    if (!qcSelectedCode) return undefined;
    return (redListEntries || []).find(e => e.article_code.toUpperCase() === qcSelectedCode.toUpperCase());
  }, [qcSelectedCode, redListEntries]);

  const qcSelectedInvoice = useMemo(() => {
    if (!qcSelectedCode) return undefined;
    return invoiceItems.find(i => i.code.toUpperCase() === qcSelectedCode.toUpperCase());
  }, [qcSelectedCode, invoiceItems]);

  // Calculate max reception quantity = totalScanned - nonConformingQuantity
  const totalScannedForCode = useMemo(() => {
    if (!qcSelectedCode) return 0;
    return scannedItems
      .filter(s => s.code.toUpperCase() === qcSelectedCode.toUpperCase())
      .reduce((sum, s) => sum + s.quantity, 0);
  }, [qcSelectedCode, scannedItems]);

  const nonConformingQtyValue = qcNonConformeQty === '' ? 0 : qcNonConformeQty;
  const conformingQtyValue = qcConformeQty === '' ? 0 : qcConformeQty;

  // Initialize criteria when entry changes
  useEffect(() => {
    if (qcSelectedEntry?.criteria) {
      const initial: Record<string, { passed: boolean }> = {};
      qcSelectedEntry.criteria.forEach(c => { initial[c.id] = { passed: true }; });
      setQcCriteria(initial);
    } else {
      setQcCriteria({});
    }
    setQcConformeQty('');
    setQcNonConformeQty('');
    setReceptionQty('');
    setSelectedNonConformityType('');
    setSelectedDecisionType('');
  }, [qcSelectedEntry]);

  const openQcForCode = (code: string) => {
    setQcSelectedCode(code.toUpperCase());
  };

  const anyCriteriaFailed = Object.values(qcCriteria).some(c => !c.passed);

  const handleQcReceptionMobile = useCallback(() => {
    if (!qcSelectedCode || !qcSelectedInvoice || receptionQty === '' || receptionQty === 0) return;
    onReceptionFromQc?.(qcSelectedCode, qcSelectedInvoice.orderNumber, receptionQty as number, {
      status: anyCriteriaFailed ? 'rejected' : 'approved',
      conformingQuantity: conformingQtyValue,
      nonConformingQuantity: nonConformingQtyValue,
      procedure: { checks: [], startedAt: new Date().toISOString(), remarks: '' },
    });
    setShowQcModal(false);
    setQcSelectedCode(null);
  }, [qcSelectedCode, qcSelectedInvoice, receptionQty, anyCriteriaFailed, conformingQtyValue, nonConformingQtyValue, onReceptionFromQc]);

  const handleCloseRedListMobile = () => {
    if (qcSelectedEntry?.id && onCloseRedList) {
      onCloseRedList(qcSelectedEntry.id);
    }
    setShowCloseModal(false);
    setShowQcModal(false);
    setQcSelectedCode(null);
  };

  const anyCriteriaFailedForModal = (qcSelectedEntry?.criteria?.length || 0) > 0 && anyCriteriaFailed;

  return (
    <div className="min-h-screen bg-[#374756] pb-28 md:pb-0">
      {/* ===== HEADER: sticky top-0 z-30 ===== */}
      <div className="sticky top-0 z-30 bg-[#374756] border-b border-white/10 shadow-lg">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button className="text-white/70 hover:text-white p-1" onClick={onExitSession}>
              <Menu size={22} />
            </button>
            <div>
              <h1 className="text-white font-bold text-sm">Session de Réception:</h1>
              <p className="text-[11px] text-white/50">{sessionMeta.thirdParty} • {sessionMeta.date}</p>
            </div>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-300/20 text-purple-200 border border-purple-300/30">
            {sessionMeta.reference}
          </span>
        </div>
      </div>

      {/* ===== CONTENU SCROLLABLE ===== */}
      <div className="p-4 space-y-4">
        {/* Scan Input Card — unified search + quantity confirmation */}
        {hasRight('scan_articles') && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className={`${uiConfig.bgColor} p-2 rounded-lg`}>
                <Scan size={18} className="text-white" />
              </div>
              <h3 className="font-bold text-slate-700 text-sm">Zone de Saisie & Scan Tactile</h3>
            </div>

            {!selectedArticle ? (
              <UnifiedSearchScan
                articles={reconciliationData}
                onSelectArticle={handleSelectArticle}
                onBarcodeDetect={handleScanBarcode}
                disabled={isValidated}
              />
            ) : (
              <div className="bg-white rounded-2xl shadow-md border-2 border-indigo-100 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
                {/* Header */}
                <div className="p-3 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                  <h3 className="font-bold text-slate-800 text-sm">Correction de Pointage</h3>
                  <button onClick={() => { setSelectedArticle(null); setAddQty(''); setIsEditing(false); }} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full transition-colors">
                    <X size={16} />
                  </button>
                </div>
                <div className="p-3">
                  {/* Article info */}
                  <div className="mb-3">
                    <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-0.5">ARTICLE</div>
                    <div className="text-base font-bold text-slate-900 leading-tight">{selectedArticle.item.code}</div>
                    <div className="text-xs text-slate-600 leading-snug mt-0.5 line-clamp-1">{selectedArticle.item.designation}</div>
                  </div>
                  {/* Comparative Block */}
                  <div className="grid grid-cols-2 gap-2 mb-3">
                    <div className={`p-3 rounded-xl border ${isEditing ? 'bg-white border-indigo-300' : 'bg-slate-50 border-slate-100'}`}>
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[10px] text-slate-400">Attendu</span>
                        {!isEditing && (
                          <button type="button" onClick={() => { setEditExpected(selectedArticle.item.expectedQuantity); setEditScanned(selectedArticle.scannedQuantity); setIsEditing(true); }} className="text-slate-300 hover:text-indigo-600 transition-colors" title="Modifier">
                            <Pencil size={12} />
                          </button>
                        )}
                      </div>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editExpected}
                          onChange={(e) => setEditExpected(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full text-lg font-bold text-slate-800 bg-transparent border-none focus:outline-none focus:ring-0 p-0"
                          autoFocus
                        />
                      ) : (
                        <div className="text-lg font-bold text-slate-800">{selectedArticle.item.expectedQuantity}</div>
                      )}
                    </div>
                    <div className={`p-3 rounded-xl border ${isEditing ? 'bg-white border-indigo-300' : 'bg-blue-50/50 border-blue-100'}`}>
                      <div className="flex items-center justify-between mb-0.5">
                        <span className="text-[10px] text-indigo-600 font-semibold">Actuel Reçu</span>
                        {!isEditing && (
                          <button type="button" onClick={() => { setEditExpected(selectedArticle.item.expectedQuantity); setEditScanned(selectedArticle.scannedQuantity); setIsEditing(true); }} className="text-slate-300 hover:text-indigo-600 transition-colors" title="Modifier">
                            <Pencil size={12} />
                          </button>
                        )}
                      </div>
                      {isEditing ? (
                        <input
                          type="number"
                          min="0"
                          value={editScanned}
                          onChange={(e) => setEditScanned(Math.max(0, parseInt(e.target.value) || 0))}
                          className="w-full text-lg font-bold text-indigo-600 bg-transparent border-none focus:outline-none focus:ring-0 p-0"
                        />
                      ) : (
                        <div className="text-lg font-bold text-indigo-600">{selectedArticle.scannedQuantity}</div>
                      )}
                    </div>
                  </div>

                  {/* Collapsible History */}
                  {selectedArticle.details.length > 0 && (
                    <div className="mb-3">
                      <button
                        type="button"
                        onClick={() => setShowArticleHistory(!showArticleHistory)}
                        className="w-full flex items-center gap-1.5 px-2 py-1.5 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                      >
                        <History size={12} className="text-slate-500" />
                        <span className="text-[10px] font-bold text-slate-600">Historique</span>
                        <span className="text-[10px] font-semibold text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded-full ml-auto">{selectedArticle.details.length}</span>
                        {showArticleHistory ? <ChevronUp size={12} className="text-slate-400" /> : <ChevronDown size={12} className="text-slate-400" />}
                      </button>
                      {showArticleHistory && (
                        <div className="mt-1.5">
                          <ModificationHistory
                            articleCode={selectedArticle.item.code}
                            entries={selectedArticle.details}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {isQcBlocked && (
                    <div className="mb-3 p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2">
                      <ShieldAlert size={16} className="text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-bold text-rose-800">Contrôle Qualité Requis</p>
                        <p className="text-[10px] text-rose-700 mt-0.5">
                          Article sur la <strong>Liste Rouge</strong>. La réception quantitative est bloquée. Validez le contrôle qualité (onglet Qualité).
                        </p>
                      </div>
                    </div>
                  )}

                  {isEditing ? (
                    <>
                      {/* Disabled incremental input in edit mode */}
                      <div className="mb-3">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Nouvelle Quantité Reçue <span className="text-indigo-600">(À ajouter)</span>
                        </label>
                        <input
                          type="number"
                          disabled
                          value=""
                          className="block w-full px-3 py-2.5 bg-slate-100 border-2 border-slate-200 rounded-xl text-xl font-bold text-center text-slate-400 cursor-not-allowed"
                          placeholder="---"
                        />
                      </div>
                      {/* Edit mode actions */}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditing(false)}
                          className="flex-1 py-2.5 px-3 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-bold flex justify-center items-center gap-1.5 transition-colors"
                        >
                          <X size={14} />
                          <span>Annuler</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveDirectEdit}
                          className="flex-[2] py-2.5 px-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-lg shadow-indigo-200 flex justify-center items-center gap-1.5 transition-all"
                        >
                          <Save size={14} />
                          <span>Enregistrer les modifications</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      {/* Incremental Input */}
                      <div className="mb-3">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Nouvelle Quantité Reçue <span className="text-indigo-600">(À ajouter)</span>
                        </label>
                        <input
                          ref={qtyInputRef}
                          type="number"
                          min="0"
                          value={addQty}
                          disabled={isQcBlocked}
                          onChange={(e) => {
                            const v = e.target.value;
                            setAddQty(v === '' ? '' : Math.max(0, parseInt(v) || 0));
                          }}
                          className={`block w-full px-3 py-2.5 rounded-xl text-xl font-bold text-center focus:outline-none focus:ring-4 ${
                            isQcBlocked
                              ? 'bg-rose-50 border-2 border-rose-300 text-rose-500 cursor-not-allowed'
                              : 'bg-white border-2 border-indigo-500 text-indigo-700 focus:ring-indigo-100'
                          }`}
                          placeholder={isQcBlocked ? 'QC requis' : '0'}
                        />
                        {addQty !== '' && addQty > 0 && !isQcBlocked && (() => {
                          const newTotal = selectedArticle.scannedQuantity + addQty;
                          const newDiff = selectedArticle.item.expectedQuantity - newTotal;
                          return (
                            <p className="text-[11px] text-slate-500 mt-1.5 text-center">
                              Total reçu: <strong className="text-indigo-600">{newTotal}</strong>, écart: <strong className={newDiff < 0 ? 'text-rose-600' : newDiff > 0 ? 'text-emerald-600' : 'text-slate-500'}>{newDiff > 0 ? `+${newDiff}` : newDiff}</strong>
                            </p>
                          );
                        })()}
                      </div>
                      {/* Actions */}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleSetToExpected}
                          disabled={selectedArticle.scannedQuantity >= selectedArticle.item.expectedQuantity || isQcBlocked}
                          className="flex-1 py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex justify-center items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <RotateCcw size={14} />
                          <span>Mettre à l'Attendu</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleConfirmQty}
                          disabled={addQty === '' || addQty <= 0 || isQcBlocked}
                          className={`flex-[2] py-2.5 px-3 rounded-xl text-xs font-bold shadow-lg flex justify-center items-center gap-1.5 transition-all ${
                            isQcBlocked
                              ? 'bg-rose-300 text-white cursor-not-allowed'
                              : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed'
                          }`}
                        >
                          {isQcBlocked ? <ShieldAlert size={14} /> : <Save size={14} />}
                          {isQcBlocked ? 'QC Requis' : 'Enregistrer Correction'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Écarts uniquement toggle + Liste Rouge */}
        <div className="flex justify-center gap-2">
          <button
            onClick={() => onToggleFilter(!filterEcartOnly)}
            className={`flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold transition-colors ${
              filterEcartOnly
                ? 'bg-indigo-600 text-white shadow-md'
                : 'bg-indigo-900/30 text-indigo-200 border border-indigo-700/30'
            }`}
          >
            <Filter size={14} />
            Écarts uniquement
            {filterEcartOnly && (
              <span className="bg-white/20 text-white px-1.5 py-0.5 rounded text-[10px]">
                {filteredData.length}
              </span>
            )}
          </button>

        </div>

        {/* Articles à Contrôler Panel */}
        {itemsToControl.length > 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Shield size={16} className="text-rose-600" />
                <h3 className="font-bold text-slate-700 text-sm">Articles à Contrôler</h3>
                <span className="text-xs font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full">{itemsToControl.length}</span>
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {itemsToControl.map((ctrl, idx) => (
                <li key={idx} onClick={() => { setShowQcModal(true); openQcForCode(ctrl.item.code); }} className="p-2 hover:bg-slate-50 flex justify-between items-center text-xs cursor-pointer active:bg-slate-100 transition-colors">
                  <div className="overflow-hidden mr-2 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-slate-800 block truncate max-w-[100px]">{ctrl.item.code}</span>
                      <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold ${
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
                    <span className="text-[9px] text-slate-400 truncate">{ctrl.item.designation}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-mono text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded">
                      {ctrl.totalScanned}/{ctrl.item.expectedQuantity}
                    </span>
                    {ctrl.qcStatus === 'pending' && onQcDecision && (
                      <div className="flex gap-0.5">
                        <button 
                          onClick={(e) => { e.stopPropagation(); onQcDecision(ctrl.scans[0]?.id || '', 'approved'); }} 
                          className="p-0.5 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 transition-colors" 
                          title="Valider conforme"
                        >
                          <CheckCheck size={9} />
                        </button>
                        <button 
                          onClick={(e) => { e.stopPropagation(); onQcDecision(ctrl.scans[0]?.id || '', 'rejected'); }} 
                          className="p-0.5 bg-rose-100 text-rose-700 rounded hover:bg-rose-200 transition-colors" 
                          title="Non conforme"
                        >
                          <X size={9} />
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Item Cards */}
        <div className="space-y-3">
          {filteredData.length === 0 ? (
            <div className="text-center py-10 text-white/40">
              <p className="text-sm font-medium">Aucun article</p>
              <p className="text-xs mt-1">Scannez des articles pour commencer.</p>
            </div>
          ) : (
            filteredData.map((row, idx) => {
              const badge = STATUS_BADGE[row.status] || STATUS_BADGE.MATCH;
              const diffColor = row.diff > 0 ? 'text-blue-400' : row.diff < 0 ? 'text-red-400' : 'text-white/40';
              const diffBg = row.diff !== 0 ? 'bg-white/5' : '';

              return (
                <div
                  key={idx}
                  onClick={() => {
                    const code = row.item.code.toUpperCase();
                    const isQcBlocked = redList && redList.includes(code) && !scannedItems.some(s =>
                      s.code.toUpperCase() === code && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
                    );
                    if (isQcBlocked) {
                      setShowQcModal(true);
                      openQcForCode(code);
                    } else if (canEdit) {
                      onEditItem(row);
                    }
                  }}
                  className={`bg-white rounded-xl shadow-sm border border-slate-200 border-l-4 ${badge.border} p-4 space-y-3 cursor-pointer active:scale-[0.99] transition-transform`}
                >
                  {/* Top row: status badge + code */}
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold text-white ${badge.bg}`}>
                      {row.status === 'MATCH' && <CheckCircle size={10} className="mr-1" />}
                      {row.status === 'MISSING' && <XCircle size={10} className="mr-1" />}
                      {row.status === 'PARTIAL' && <Clock size={10} className="mr-1" />}
                      {row.status === 'EXTRA' && <AlertTriangle size={10} className="mr-1" />}
                      {badge.label}
                    </span>
                    <span className="font-bold text-base text-slate-800">{row.item.code}</span>
                  </div>
                  {/* Designation */}
                  <p className="text-xs text-slate-500 truncate">{row.item.designation}</p>
                  {/* Data grid: 3 columns */}
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <div className={`p-2 rounded ${diffBg}`}>
                      <p className="text-[10px] text-slate-400 uppercase font-bold">Attendue</p>
                      <p className="font-mono font-bold text-slate-800">{row.item.expectedQuantity}</p>
                    </div>
                    <div className={`p-2 rounded ${diffBg}`}>
                      <p className="text-[10px] text-slate-400 uppercase font-bold">Reçue</p>
                      <p className="font-mono font-bold text-slate-800">{row.scannedQuantity}</p>
                    </div>
                    <div className={`p-2 rounded ${diffBg}`}>
                      <p className="text-[10px] text-slate-400 uppercase font-bold">Écart</p>
                      <p className={`font-mono font-bold ${diffColor}`}>
                        {row.diff > 0 ? '+' : ''}{row.diff}
                      </p>
                    </div>
                  </div>
                  {/* QC Badge */}
                  {row.details.some(d => d.requiresQC) && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {row.details.filter(d => d.requiresQC && d.qcStatus).map(d => (
                        <span key={d.id} className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          d.qcStatus === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                          d.qcStatus === 'rejected' ? 'bg-rose-100 text-rose-700' :
                          'bg-amber-100 text-amber-700'
                        }`}>
                          QC: {d.qcStatus === 'approved' ? 'Conforme' : d.qcStatus === 'rejected' ? 'Non-Conforme' : 'En attente'}
                        </span>
                      ))}
                    </div>
                  )}
                  {/* Location if present */}
                  {row.item.location && (
                    <p className="text-[10px] text-slate-400">
                      Emplacement: {row.item.location}
                    </p>
                  )}
                  {/* QC Block Warning on card */}
                  {(redList && redList.includes(row.item.code.toUpperCase()) && !scannedItems.some(s => 
                    s.code.toUpperCase() === row.item.code.toUpperCase() && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
                  )) && (
                    <div className="mt-2 p-2 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-1.5">
                      <ShieldAlert size={12} className="text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[10px] font-bold text-rose-800">Contrôle Qualité Requis</p>
                        <p className="text-[9px] text-rose-700 mt-0.5">
                          Article sur la <strong>Liste Rouge</strong>. La réception quantitative est bloquée. Validez le contrôle qualité (onglet Qualité).
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Historique des Scans (expandable) */}
        <div className="bg-white/10 backdrop-blur-sm rounded-xl border border-white/10 overflow-hidden">
          <button
            onClick={() => onToggleHistory(!showHistory)}
            className="w-full flex items-center justify-between px-4 py-3 text-white/80"
          >
            <div className="flex items-center gap-2">
              <History size={16} />
              <span className="text-sm font-medium">Historique des Scans</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-white/40">{recentForHistory.length}</span>
              {showHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </div>
          </button>
          {showHistory && (
            <div className="border-t border-white/10 max-h-48 overflow-y-auto">
              {recentForHistory.length === 0 ? (
                <div className="p-4 text-center text-white/30 text-xs">Aucun scan.</div>
              ) : (
                <ul className="divide-y divide-white/5">
                  {recentForHistory.map((item) => (
                    <li key={item.id} className="px-4 py-2.5 flex justify-between items-center">
                      <div className="flex-1 mr-2">
                        <div className="flex items-center gap-1">
                          <span className="text-sm font-medium text-white/90 block truncate">{item.code}</span>
                            {(item.requiresQC || redList.includes(item.code.toUpperCase())) && (!item.qcStatus || item.qcStatus === 'pending') && (
                              <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0"></span>
                            )}
                            {item.qcStatus === 'approved' && (
                              <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                            )}
                            {item.qcStatus === 'rejected' && (
                              <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0"></span>
                            )}
                        </div>
                        <span className="text-[10px] text-white/40">
                          {item.operator} • {new Date(item.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      {(item.requiresQC || redList.includes(item.code.toUpperCase())) && item.qcStatus === 'pending' && onQcDecision ? (
                        <div className="flex gap-1 shrink-0">
                          <button onClick={(e) => { e.stopPropagation(); onQcDecision(item.id, 'approved'); }} className="p-1 bg-emerald-500/30 text-emerald-300 rounded hover:bg-emerald-500/50 transition-colors" title="Conforme">
                            <CheckCheck size={12} />
                          </button>
                          <button onClick={(e) => { e.stopPropagation(); onQcDecision(item.id, 'rejected'); }} className="p-1 bg-rose-500/30 text-rose-300 rounded hover:bg-rose-500/50 transition-colors" title="Non-Conforme">
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <span className={`text-sm font-bold flex-shrink-0 ${item.quantity > 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                          {item.quantity > 0 ? '+' : ''}{item.quantity}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ===== BOUTON CLÔTURE: fixed bottom-0 z-40 ===== */}
      <div className="fixed bottom-0 left-0 right-0 z-40 p-4 bg-gradient-to-t from-[#374756] via-[#374756]/95 to-transparent pt-8">
        {isValidated ? (
          <div className="flex gap-2">
            {hasRight('change_session_status') && (
              <button onClick={onValidate}
                className="flex-1 py-3.5 bg-indigo-600 text-white rounded-xl font-bold shadow-xl shadow-indigo-600/30 flex items-center justify-center gap-2 text-base">
                <CheckCheck size={22} /> Mettre à jour
              </button>
            )}
            <button onClick={onExitSession}
              className="p-3.5 bg-white/10 text-white/70 rounded-xl hover:bg-white/20 transition-colors">
              <Home size={22} />
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            {hasRight('change_session_status') && (
              <button onClick={onValidate}
                disabled={hasPendingQc || hasQcNonConforming}
                className={`flex-1 py-3.5 rounded-xl font-bold shadow-xl flex items-center justify-center gap-2 text-base transition-colors ${
                  hasPendingQc || hasQcNonConforming
                    ? 'bg-rose-500 text-white opacity-80 cursor-not-allowed'
                    : 'bg-indigo-600 text-white shadow-indigo-600/30'
                }`}>
                {hasPendingQc ? <AlertTriangle size={22} /> : <CheckCheck size={22} />}
                {hasPendingQc ? 'QC en attente' : hasQcNonConforming ? 'QC non conforme' : uiConfig.validateBtn}
              </button>
            )}
            <button onClick={() => setShowQcModal(true)}
              className="px-3.5 py-3.5 bg-rose-600/20 text-rose-300 rounded-xl hover:bg-rose-600/40 transition-colors border border-rose-600/30 flex items-center gap-1.5 relative">
              <ShieldAlert size={18} />
              <span className="text-xs font-semibold">Qualité</span>
              {hasPendingQc > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-5 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1.5">
                  {hasPendingQc}
                </span>
              )}
            </button>
            <button onClick={onToggleRedListPanel}
              className="p-3.5 bg-rose-600/20 text-rose-300 rounded-xl hover:bg-rose-600/40 transition-colors border border-rose-600/30">
              <ShieldAlert size={22} />
            </button>
            <button onClick={onExitSession}
              className="p-3.5 bg-white/10 text-white/70 rounded-xl hover:bg-white/20 transition-colors">
              <Home size={22} />
            </button>
            <button onClick={onLogout}
              className="p-3.5 bg-white/10 text-white/50 rounded-xl hover:bg-white/20 transition-colors">
              <LogOut size={22} />
            </button>
          </div>
        )}
      </div>

      {/* ===== QC Full-Screen Modal ===== */}
      {showQcModal && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          {/* Modal Header */}
          <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between">
            <button onClick={() => { setShowQcModal(false); setQcSelectedCode(null); }} className="flex items-center gap-1.5 text-slate-600 hover:text-slate-800 transition-colors">
              <ArrowLeft size={20} />
              <span className="font-bold text-sm">Retour</span>
            </button>
            <h2 className="font-bold text-slate-800 text-sm">Contrôle Qualité</h2>
            <div className="w-16" />
          </div>

          {!qcSelectedCode ? (
            /* Step 1: Articles à Contrôler List */
            <div className="flex-1 overflow-y-auto p-4">
              <div className="flex items-center gap-2 mb-4">
                <Shield size={18} className="text-rose-600" />
                <h3 className="font-bold text-slate-700">Articles à Contrôler</h3>
                <span className="text-xs font-bold text-rose-600 bg-rose-50 px-2 py-0.5 rounded-full">{itemsToControl.length}</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {itemsToControl.length === 0 ? (
                  <li className="py-8 text-center text-slate-400 text-sm">Aucun article à contrôler</li>
                ) : (
                  itemsToControl.map((ctrl, idx) => (
                    <li key={idx} onClick={() => openQcForCode(ctrl.item.code)} className="p-3 hover:bg-slate-50 active:bg-slate-100 flex justify-between items-center cursor-pointer transition-colors">
                      <div className="flex-1 mr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-800">{ctrl.item.code}</span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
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
                        <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">{ctrl.item.designation}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono font-bold text-slate-700">{ctrl.totalScanned}/{ctrl.item.expectedQuantity}</p>
                        <p className="text-[10px] text-slate-400">{ctrl.scans.length} scan(s)</p>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>
          ) : (
            /* Step 2: QC Detail Panel */
            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Article Info */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">Article</p>
                    <p className="text-lg font-bold text-slate-900">{qcSelectedCode}</p>
                    {qcSelectedInvoice && <p className="text-sm text-slate-600">{qcSelectedInvoice.designation}</p>}
                  </div>
                  <span className="text-xs text-slate-400 font-mono bg-slate-100 px-2 py-1 rounded-lg">
                    Total scanné: {totalScannedForCode}
                  </span>
                </div>
              </div>

              {/* Criteria Checklist */}
              {(qcSelectedEntry?.criteria?.length || 0) > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <h3 className="font-bold text-sm text-slate-700 mb-3 flex items-center gap-2">
                    <Ruler size={16} className="text-indigo-600" />
                    Grille de Contrôle
                  </h3>
                  <div className="space-y-2">
                    {qcSelectedEntry!.criteria!.map(criterion => (
                      <div key={criterion.id} className="flex items-center justify-between p-2 rounded-lg border border-slate-100">
                        <div className="flex-1 mr-2">
                          <p className="text-xs font-bold text-slate-700">{criterion.typeDefaut}</p>
                          {criterion.description && <p className="text-[11px] text-slate-500">{criterion.description}</p>}
                        </div>
                        {criterion.isBlocking && <span className="text-[9px] font-bold text-rose-600 bg-rose-50 px-1 py-0.5 rounded mr-2">BLOQUANT</span>}
                        <div className="flex gap-1">
                          <button onClick={() => setQcCriteria(prev => ({ ...prev, [criterion.id]: { passed: true } }))} className={`p-1.5 rounded-lg transition-colors ${qcCriteria[criterion.id]?.passed ? 'bg-emerald-100 text-emerald-700 ring-2 ring-emerald-300' : 'bg-slate-100 text-slate-400'}`}>
                            <CheckCircle size={16} />
                          </button>
                          <button onClick={() => setQcCriteria(prev => ({ ...prev, [criterion.id]: { passed: false } }))} className={`p-1.5 rounded-lg transition-colors ${!qcCriteria[criterion.id]?.passed ? 'bg-rose-100 text-rose-700 ring-2 ring-rose-300' : 'bg-slate-100 text-slate-400'}`}>
                            <XCircleIcon size={16} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantities */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <h3 className="font-bold text-sm text-slate-700 mb-3">Quantités Contrôle</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-500 font-bold mb-1 block">Conforme</label>
                    <input type="number" min="0" value={qcConformeQty} onChange={e => { const v = e.target.value; setQcConformeQty(v === '' ? '' : Math.max(0, parseInt(v) || 0)); }} className="w-full px-3 py-2 border rounded-lg text-sm font-bold text-emerald-700 focus:border-emerald-500 outline-none" placeholder="0" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 font-bold mb-1 block">Non-Conforme</label>
                    <input type="number" min="0" value={qcNonConformeQty} onChange={e => { const v = e.target.value; setQcNonConformeQty(v === '' ? '' : Math.max(0, parseInt(v) || 0)); }} className="w-full px-3 py-2 border rounded-lg text-sm font-bold text-rose-700 focus:border-rose-500 outline-none" placeholder="0" />
                  </div>
                </div>
              </div>

              {/* Rejection Form (shown when non-conforme qty > 0 or criteria failed) */}
              {(anyCriteriaFailedForModal || nonConformingQtyValue > 0) && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 space-y-3">
                  <h3 className="font-bold text-sm text-rose-800 flex items-center gap-2">
                    <ThumbsDown size={16} />
                    Détails Non-Conformité
                  </h3>
                  <div>
                    <label className="text-xs text-rose-700 font-bold mb-1 block">Type de défaut</label>
                    <select value={selectedNonConformityType} onChange={e => setSelectedNonConformityType(e.target.value)} className="w-full px-3 py-2 border border-rose-300 rounded-lg text-sm focus:border-rose-500 outline-none bg-white">
                      <option value="">Sélectionner...</option>
                      {['Defaut dimensionnel', 'Defaut esthetique', 'Defaut matiere', 'Erreur reference', 'Erreur quantite', 'Emballage degrade', 'Non-conforme documentaire', 'Conformite FIFO non respectee', 'Autre'].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-rose-700 font-bold mb-1 block">Décision</label>
                    <select value={selectedDecisionType} onChange={e => setSelectedDecisionType(e.target.value)} className="w-full px-3 py-2 border border-rose-300 rounded-lg text-sm focus:border-rose-500 outline-none bg-white">
                      <option value="">Sélectionner...</option>
                      {['Retour fournisseur', 'Tri', 'Mise au rebut', 'Derogation'].map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
              )}

              {/* Post-QC Reception Input */}
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <h3 className="font-bold text-sm text-slate-700 mb-3">Réception Post-QC</h3>
                <div>
                  <label className="text-xs text-slate-500 font-bold mb-1 block">
                    Quantité à réceptionner <span className="text-indigo-600">(max {totalScannedForCode - nonConformingQtyValue})</span>
                  </label>
                  <input type="number" min="0" max={totalScannedForCode - nonConformingQtyValue} value={receptionQty} onChange={e => { const v = e.target.value; setReceptionQty(v === '' ? '' : Math.min(Math.max(0, parseInt(v) || 0), totalScannedForCode - nonConformingQtyValue)); }} className="w-full px-3 py-2 border rounded-lg text-lg font-bold text-indigo-700 focus:border-indigo-500 outline-none" placeholder="0" />
                </div>
              </div>
            </div>
          )}

          {/* Modal Footer Actions */}
          {qcSelectedCode && (
            <div className="sticky bottom-0 z-10 bg-white border-t border-slate-200 px-4 py-3 flex gap-2">
              <button onClick={() => { setQcSelectedCode(null); }} className="flex-1 py-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm hover:bg-slate-200 transition-colors">
                Retour à la liste
              </button>
              <button onClick={() => {
                if (qcSelectedEntry && qcSelectedEntry.success_counter >= 2 && !anyCriteriaFailedForModal && conformingQtyValue > 0) {
                  setShowCloseModal(true);
                } else {
                  handleQcReceptionMobile();
                }
              }} disabled={receptionQty === '' || receptionQty === 0} className="flex-[2] py-3 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors">
                {anyCriteriaFailedForModal ? 'Rejeter' : 'Valider & Réceptionner'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3-Lot Confirmation Modal */}
      {showCloseModal && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-end justify-center pb-20">
          <div className="bg-white rounded-2xl w-full max-w-sm mx-4 overflow-hidden shadow-2xl">
            <div className="p-6 text-center">
              <div className="w-12 h-12 bg-amber-100 rounded-full flex items-center justify-center mx-auto mb-3">
                <AlertTriangle size={24} className="text-amber-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">3ème lot conforme</h3>
              <p className="text-sm text-slate-600">Cet article a été contrôlé conforme 3 fois. Souhaitez-vous clôturer cette entrée de la liste rouge ?</p>
            </div>
            <div className="flex border-t border-slate-200">
              <button onClick={() => { handleCloseRedListMobile(); }} className="flex-1 py-3.5 font-bold text-sm text-rose-700 hover:bg-rose-50 transition-colors border-r border-slate-200">
                Oui, clôturer
              </button>
              <button onClick={() => { setShowCloseModal(false); handleQcReceptionMobile(); }} className="flex-1 py-3.5 font-bold text-sm text-indigo-700 hover:bg-indigo-50 transition-colors">
                Non, continuer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
