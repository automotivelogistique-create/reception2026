import React, { useMemo, useState } from 'react';
import { ScannedItem, SessionMetadata, InvoiceItem } from '../types';
import { ShieldCheck, ShieldAlert, Shield, AlertTriangle, CheckCheck, X, Clock, ArrowLeftRight, ChevronDown, ChevronUp, ThumbsDown, Plus, Search, Scan } from 'lucide-react';

interface QualityReceptionPanelProps {
  scannedItems: ScannedItem[];
  sessionMeta: SessionMetadata;
  user: string;
  redList: string[];
  invoiceItems: InvoiceItem[];
  onQcDecision?: (scanId: string, qcStatus: 'approved' | 'rejected', details?: { 
    nonConformityType?: string; 
    decisionType?: string; 
    rejectedQuantity?: number;
    conformingQuantity?: number;  // Nouveau: quantité conforme
    nonConformingQuantity?: number;  // Nouveau: quantité non-conforme
  }) => void;
  onAddQcScan?: (code: string, qty?: number) => void;
  onBack?: () => void;
}

const NON_CONFORMITY_TYPES = [
  'Defaut dimensionnel',
  'Defaut esthetique',
  'Defaut matiere',
  'Erreur reference',
  'Erreur quantite',
  'Emballage degrade',
  'Non-conforme documentaire',
  'Autre',
];

const DECISION_TYPES = [
  'Retour fournisseur',
  'Tri',
  'Mise au rebut',
  'Derogation',
];

export const QualityReceptionPanel: React.FC<QualityReceptionPanelProps> = ({
  scannedItems, sessionMeta, user, redList, invoiceItems,
  onQcDecision, onAddQcScan, onBack,
}) => {
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [showAddQcModal, setShowAddQcModal] = useState(false);
  const [addQcCode, setAddQcCode] = useState('');
  const [addQcSearch, setAddQcSearch] = useState('');
  const [rejectForm, setRejectForm] = useState<{
    nonConformityType: string;
    decisionType: string;
    rejectedQuantity: number;
    conformingQuantity: number;
    nonConformingQuantity: number;
  }>({ nonConformityType: '', decisionType: '', rejectedQuantity: 1, conformingQuantity: 0, nonConformingQuantity: 0 });

  const redListItems = useMemo(() => {
    const items = scannedItems.filter(s => redList.includes(s.code.toUpperCase()));
    const grouped = new Map<string, ScannedItem[]>();
    items.forEach(s => {
      const key = s.code.toUpperCase();
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(s);
    });
    return Array.from(grouped.entries()).map(([code, scans]) => ({
      code,
      scans: scans.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime()),
      latestStatus: scans.find(s => s.qcStatus)?.qcStatus || 'pending',
      hasPending: scans.some(s => !s.qcStatus || s.qcStatus === 'pending'),
      hasApproved: scans.some(s => s.qcStatus === 'approved'),
      hasRejected: scans.some(s => s.qcStatus === 'rejected'),
    }));
  }, [scannedItems, redList]);

  const pendingCount = redListItems.filter(r => r.hasPending).length;
  const approvedCount = redListItems.filter(r => r.hasApproved && !r.hasPending).length;
  const rejectedCount = redListItems.filter(r => r.hasRejected).length;

  const addQcMatches = useMemo(() => {
    if (!addQcSearch.trim()) return [];
    return invoiceItems.filter(i =>
      i.code.toUpperCase().includes(addQcSearch.toUpperCase()) ||
      i.designation?.toUpperCase().includes(addQcSearch.toUpperCase())
    ).slice(0, 8);
  }, [addQcSearch, invoiceItems]);

  const handleAddQcSearch = (val: string) => {
    setAddQcSearch(val);
    setAddQcCode(val);
  };

  const handleAddQcConfirm = () => {
    if (!addQcCode.trim() || !onAddQcScan) return;
    onAddQcScan(addQcCode.trim(), 1);
    setAddQcCode('');
    setAddQcSearch('');
    setShowAddQcModal(false);
  };

  const openRejectForm = (scan: ScannedItem) => {
    setRejectingId(scan.id);
    setRejectForm({
      nonConformityType: '',
      decisionType: '',
      rejectedQuantity: 0,
      conformingQuantity: 0,
      nonConformingQuantity: scan.quantity,
    });
  };

  const confirmReject = (scan: ScannedItem) => {
    if (!rejectForm.nonConformityType) return;
    onQcDecision?.(scan.id, 'rejected', {
      nonConformityType: rejectForm.nonConformityType,
      decisionType: rejectForm.decisionType,
      rejectedQuantity: rejectForm.nonConformingQuantity, // Pour compatibilité: rejectedQuantity = nonConformingQuantity
      conformingQuantity: rejectForm.conformingQuantity,
      nonConformingQuantity: rejectForm.nonConformingQuantity,
    });
    setRejectingId(null);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-rose-600 p-2 rounded-lg">
              <ShieldAlert size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">Controle Qualite - Liste Rouge</h2>
              <p className="text-xs text-slate-500">
                Articles necessitant un controle qualite avant reception quantitative
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {onBack && (
              <button onClick={onBack}
                className="flex items-center gap-1.5 px-3 py-2 text-slate-600 bg-slate-50 border border-slate-200 rounded-lg text-sm font-medium hover:bg-slate-100 transition-colors">
                <ArrowLeftRight size={16} /> Retour
              </button>
            )}
            {onAddQcScan && (
              <button onClick={() => setShowAddQcModal(true)}
                className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
                <Plus size={16} /> Ajouter pour controle
              </button>
            )}
          </div>
        </div>

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-6 text-xs text-slate-600 flex-wrap">
          <span className="text-rose-600"><strong>{redListItems.length}</strong> article(s) Liste Rouge</span>
          <span className="text-amber-600"><strong>{pendingCount}</strong> en attente</span>
          <span className="text-emerald-600"><strong>{approvedCount}</strong> conforme(s)</span>
          <span className="text-rose-700"><strong>{rejectedCount}</strong> non-conforme(s)</span>
        </div>

        {redListItems.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <ShieldCheck size={48} className="mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">Aucun article Liste Rouge scanne</p>
            <p className="text-sm mt-1">Les articles Liste Rouge scannes apparaitront ici pour validation qualite.</p>
            {onAddQcScan && (
              <button onClick={() => setShowAddQcModal(true)}
                className="mt-4 flex items-center gap-2 mx-auto px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
                <Plus size={16} /> Ajouter un article pour controle qualite
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {redListItems.map(group => {
              const latestScan = group.scans[0];
              return (
                <div key={group.code} className={`p-4 ${group.hasPending ? 'bg-amber-50/50' : group.hasRejected ? 'bg-rose-50/30' : ''}`}>
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className={`p-2 rounded-lg ${
                        group.hasPending ? 'bg-amber-100 text-amber-700' :
                        group.hasRejected ? 'bg-rose-100 text-rose-700' :
                        'bg-emerald-100 text-emerald-700'
                      }`}>
                        {group.hasPending ? <Clock size={20} /> :
                         group.hasRejected ? <X size={20} /> :
                         <CheckCheck size={20} />}
                      </div>
                      <div>
                        <h3 className="font-bold text-slate-800 text-base">{group.code}</h3>
                        <p className="text-xs text-slate-500">{latestScan.designation || '—'}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        group.hasPending ? 'text-amber-700 bg-amber-50 border-amber-200' :
                        group.hasRejected ? 'text-rose-700 bg-rose-50 border-rose-200' :
                        'text-emerald-700 bg-emerald-50 border-emerald-200'
                      }`}>
                        {group.hasPending ? <Clock size={10} /> :
                         group.hasRejected ? <AlertTriangle size={10} /> :
                         <CheckCheck size={10} />}
                        {group.hasPending ? 'En attente' :
                         group.hasRejected ? 'Non-Conforme' :
                         'Conforme'}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {group.scans.map(scan => (
                      <div key={scan.id}>
                        <div className="flex items-center justify-between px-3 py-2 bg-white rounded-lg border border-slate-100 text-sm">
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500 text-xs">
                              {new Date(scan.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            </span>
                            <span className="font-medium text-slate-700">x{scan.quantity}</span>
                            <span className="text-[10px] text-slate-400">{scan.operator}</span>
                            {scan.paletteId && scan.paletteId !== 'CORRECTION' && (
                              <span className="text-[10px] text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{scan.paletteId}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {(scan.requiresQC || redList.includes(scan.code.toUpperCase())) && scan.qcStatus === 'pending' && onQcDecision ? (
                              rejectingId === scan.id ? (
                                <button onClick={() => setRejectingId(null)}
                                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors" title="Annuler">
                                  <X size={14} />
                                </button>
                              ) : (
                                <div className="flex gap-1">
                                  <button onClick={() => onQcDecision(scan.id, 'approved')}
                                    className="p-1.5 bg-emerald-100 text-emerald-700 rounded-lg hover:bg-emerald-200 transition-colors" title="Conforme">
                                    <CheckCheck size={14} />
                                  </button>
                                  <button onClick={() => openRejectForm(scan)}
                                    className="p-1.5 bg-rose-100 text-rose-700 rounded-lg hover:bg-rose-200 transition-colors" title="Non-Conforme">
                                    <X size={14} />
                                  </button>
                                </div>
                              )
                            ) : scan.qcStatus === 'pending' ? null : (
                              <div className="flex flex-col items-end gap-1">
                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                                  scan.qcStatus === 'approved' ? 'bg-emerald-100 text-emerald-700' :
                                  scan.qcStatus === 'rejected' ? 'bg-rose-100 text-rose-700' :
                                  'bg-slate-100 text-slate-400'
                                }`}>
                                  {scan.qcStatus === 'approved' ? <CheckCheck size={10} /> :
                                   scan.qcStatus === 'rejected' ? <X size={10} /> :
                                   <Clock size={10} />}
                                  {scan.qcStatus === 'approved' ? 'Approuve' :
                                   scan.qcStatus === 'rejected' ? 'Rejete' :
                                   '—'}
                                </span>
                                {scan.qcStatus === 'rejected' && (
                                  <div className="flex flex-wrap gap-1">
                                    {scan.nonConformityType && (
                                      <span className="text-[9px] text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded font-medium">{scan.nonConformityType}</span>
                                    )}
                                    {scan.decisionType && (
                                      <span className="text-[9px] text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded font-medium">{scan.decisionType}</span>
                                    )}
                                    {scan.rejectedQuantity && scan.rejectedQuantity > 0 && (
                                      <span className="text-[9px] text-rose-500 bg-rose-50 px-1.5 py-0.5 rounded font-medium">x{scan.rejectedQuantity} rejete(s)</span>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        {rejectingId === scan.id && (
                          <div className="mt-2 ml-4 p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-2.5 animate-in slide-in-from-top-1 duration-150">
                            <p className="text-xs font-bold text-rose-800 flex items-center gap-1">
                              <ThumbsDown size={14} /> Saisie de non-conformite - Detail quantites
                            </p>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-rose-700 mb-1">Quantite totale scannee</label>
                                <input
                                  type="number"
                                  value={scan.quantity}
                                  readOnly
                                  className="w-full px-2.5 py-2 text-sm border border-slate-200 rounded-lg bg-slate-50 focus:border-rose-500 outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-700 mb-1">Quantite CONFORME *</label>
                                <input
                                  type="number"
                                  min="0"
                                  max={scan.quantity}
                                  value={rejectForm.conformingQuantity}
                                  onChange={(e) => {
                                    const val = Math.min(scan.quantity, Math.max(0, parseInt(e.target.value) || 0));
                                    setRejectForm(f => ({ 
                                      ...f, 
                                      conformingQuantity: val,
                                      nonConformingQuantity: scan.quantity - val
                                    }));
                                  }}
                                  className="w-full px-2.5 py-2 text-sm border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-700 mb-1">Quantite NON CONFORME *</label>
                                <input
                                  type="number"
                                  min="0"
                                  max={scan.quantity}
                                  value={rejectForm.nonConformingQuantity}
                                  onChange={(e) => {
                                    const val = Math.min(scan.quantity, Math.max(0, parseInt(e.target.value) || 0));
                                    setRejectForm(f => ({ 
                                      ...f, 
                                      nonConformingQuantity: val,
                                      conformingQuantity: scan.quantity - val
                                    }));
                                  }}
                                  className="w-full px-2.5 py-2 text-sm border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-700 mb-1">Type de non-conformite *</label>
                                <select
                                  value={rejectForm.nonConformityType}
                                  onChange={(e) => setRejectForm(f => ({ ...f, nonConformityType: e.target.value }))}
                                  className="w-full px-2.5 py-2 text-sm border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none"
                                >
                                  <option value="">— Selectionner —</option>
                                  {NON_CONFORMITY_TYPES.map(t => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-700 mb-1">Type de decision</label>
                                <select
                                  value={rejectForm.decisionType}
                                  onChange={(e) => setRejectForm(f => ({ ...f, decisionType: e.target.value }))}
                                  className="w-full px-2.5 py-2 text-sm border border-rose-200 rounded-lg bg-white focus:border-rose-500 outline-none"
                                >
                                  <option value="">— Selectionner —</option>
                                  {DECISION_TYPES.map(t => (
                                    <option key={t} value={t}>{t}</option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                              <button onClick={() => setRejectingId(null)}
                                className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
                                Annuler
                              </button>
                              <button onClick={() => confirmReject(scan)}
                                disabled={!rejectForm.nonConformityType || rejectForm.nonConformingQuantity === undefined || rejectForm.nonConformingQuantity < 0}
                                className="px-4 py-1.5 text-xs font-bold text-white bg-rose-600 rounded-lg hover:bg-rose-700 disabled:opacity-40 transition-colors flex items-center gap-1">
                                <X size={12} /> Confirmer le rejet
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAddQcModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4 animate-in fade-in duration-150" onClick={() => setShowAddQcModal(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md animate-in zoom-in-95 duration-150" onClick={e => e.stopPropagation()}>
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <ShieldAlert size={20} className="text-rose-600" />
                Ajouter pour Controle Qualite
              </h3>
              <button onClick={() => { setShowAddQcModal(false); setAddQcCode(''); setAddQcSearch(''); }}
                className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-slate-500">Saisissez ou scannez le code article a controler :</p>
              <div className="relative">
                <Search size={18} className="absolute top-3 left-3 text-slate-400" />
                <input
                  type="text"
                  value={addQcSearch}
                  onChange={e => handleAddQcSearch(e.target.value)}
                  placeholder="Code ou designation..."
                  className="w-full pl-10 pr-4 py-3 text-base border border-slate-200 rounded-xl focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleAddQcConfirm()}
                />
              </div>
              {addQcMatches.length > 0 && (
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-xl">
                  {addQcMatches.map((item, i) => (
                    <button key={i} onClick={() => { setAddQcCode(item.code); setAddQcSearch(item.code); }}
                      className="w-full text-left px-4 py-2.5 hover:bg-rose-50 border-b border-slate-100 last:border-0 flex items-center justify-between transition-colors">
                      <div>
                        <div className="font-mono font-bold text-slate-800">{item.code}</div>
                        <div className="text-xs text-slate-400 truncate max-w-[200px]">{item.designation || '—'}</div>
                      </div>
                      <CheckCheck size={16} className="text-indigo-600" />
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <button onClick={() => { setShowAddQcModal(false); setAddQcCode(''); setAddQcSearch(''); }}
                  className="flex-1 py-2.5 px-4 text-slate-600 bg-white border border-slate-200 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                  Annuler
                </button>
                <button onClick={handleAddQcConfirm}
                  disabled={!addQcCode.trim()}
                  className="flex-1 py-2.5 px-4 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2">
                  <Plus size={16} /> Ajouter au controle
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};