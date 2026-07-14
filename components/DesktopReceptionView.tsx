import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ReconciliationStatus, ScannedItem, SessionMetadata, AppMode, InvoiceItem } from '../types';
import { ReconciliationTable } from './ReconciliationTable';
import { UnifiedSearchScan } from './UnifiedSearchScan';

import { Scan, CheckCheck, History, FileText, Clock, AlertTriangle, Home, Filter, X, Box, Check, ShieldAlert, ShieldCheck, Shield, CheckCircle, XCircle, AlertCircle, Clock as ClockIcon, Search } from 'lucide-react';

const qcStatusOrder = { pending: 0, rejected: 1, none: 2, approved: 3 } as const;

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
  onOpenQualityPanel: () => void;
  onToggleRedListPanel: () => void;
  onExitSession: () => void;
  onLogout: () => void;
  onQcDecision?: (scanId: string, qcStatus: 'approved' | 'rejected', details?: { 
    nonConformityType?: string; 
    decisionType?: string; 
    rejectedQuantity?: number;
    conformingQuantity?: number;  // Nouveau: quantité conforme
    nonConformingQuantity?: number;  // Nouveau: quantité non-conforme
  }) => void;
  redList?: string[];
}

export const DesktopReceptionView: React.FC<DesktopReceptionViewProps> = ({
  reconciliationData, invoiceItems, filteredData, sessionMeta, recentActivity, appMode, uiConfig,
  isValidated, canEdit, user, hasRight, anomalyCount, filterEcartOnly, onToggleFilter,
  onScan, onEditItem, onValidate, onExport, onOpenReliquatReport, onOpenQualityPanel, onToggleRedListPanel, onExitSession, onLogout,
  onQcDecision, redList, scannedItems,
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

  const handleDirectBarcode = (raw: string) => {
    const parts = raw.split(';');
    const code = parts[0].trim();
    const orderNum = parts.length >= 3 ? parts[1].trim() : undefined;
    const qty = parseInt(parts[parts.length - 1]) || 1;
    onScan(code, qty, orderNum);
  };

  const handleSelectArticle = (article: ReconciliationStatus) => {
    setSelectedArticle(article);
    setQtyInput(1);
  };

  const handleConfirmQty = () => {
    if (!selectedArticle || isQcBlocked) return;
    onScan(selectedArticle.item.code, qtyInput, selectedArticle.item.orderNumber);
    setSelectedArticle(null);
    setQtyInput(1);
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

          <button onClick={onOpenQualityPanel}
            className="flex items-center gap-1.5 px-3 py-1.5 text-rose-600 border border-rose-200 rounded-lg text-xs font-bold hover:bg-rose-50 transition-colors relative"
          >
            <ShieldAlert size={14} />
            Qualité
            {hasPendingQc > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-5 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1.5">
                {hasPendingQc > 9 ? '9+' : hasPendingQc}
              </span>
            )}
          </button>

          <button onClick={onToggleRedListPanel}
            className="flex items-center gap-1.5 px-3 py-1.5 text-rose-600 border border-rose-200 rounded-lg text-xs font-bold hover:bg-rose-50 transition-colors"
          >
            <ShieldAlert size={14} />
            Liste Rouge
          </button>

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
              onRowClick={(row) => canEdit && onEditItem(row)}
              onEdit={(row) => canEdit && onEditItem(row)}
              readOnly={!canEdit}
              redList={redList}
              scannedItems={scannedItems}
            />
          </div>
        </div>

        {/* Right: History + Finalization (col-span-1) */}
        <div className="lg:col-span-1 flex flex-col gap-4">
          {/* Articles à Contrôler Panel */}
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
            <div className="p-3 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield size={14} className="text-rose-600" />
                <h3 className="font-semibold text-slate-700 text-sm">Articles à Contrôler</h3>
                <span className="text-xs font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded-full">{itemsToControl.length}</span>
              </div>
            </div>
            <div className="overflow-auto max-h-[200px] custom-scrollbar">
              {itemsToControl.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  <ShieldCheck size={24} className="mx-auto mb-2 opacity-30" />
                  Aucun article à contrôler
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {itemsToControl.map((ctrl, idx) => (
                    <li key={idx} className="p-3 hover:bg-slate-50 flex justify-between items-center text-sm">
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
                        {ctrl.qcStatus === 'pending' && onQcDecision && (
                          <div className="flex gap-1">
                            <button 
                              onClick={(e) => { e.stopPropagation(); onQcDecision(ctrl.scans[0]?.id || '', 'approved'); }} 
                              className="p-1 bg-emerald-100 text-emerald-700 rounded hover:bg-emerald-200 transition-colors" 
                              title="Valider conforme"
                            >
                              <CheckCheck size={10} />
                            </button>
                            <button 
                              onClick={(e) => { e.stopPropagation(); onQcDecision(ctrl.scans[0]?.id || '', 'rejected'); }} 
                              className="p-1 bg-rose-100 text-rose-700 rounded hover:bg-rose-200 transition-colors" 
                              title="Non conforme"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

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