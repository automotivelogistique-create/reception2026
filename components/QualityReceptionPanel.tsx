import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { ScannedItem, SessionMetadata, InvoiceItem, QcProcedure, QcProcedureCheck } from '../types';
import { ShieldCheck, ShieldAlert, Shield, AlertTriangle, CheckCheck, X, Clock, ArrowLeftRight, ChevronDown, ChevronUp, ThumbsDown, Plus, Search, Scan, Eye, Ruler, FileText, Package, Calendar, Flag, CheckCircle, XCircle, Hourglass, Award, ExternalLink, Lock, Unlock, Edit3, Trash2, Save } from 'lucide-react';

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
    conformingQuantity?: number;
    nonConformingQuantity?: number;
    qcProcedure?: QcProcedure;
    qcRelease?: boolean;
  }) => void;
  onAddQcScan?: (code: string, qty?: number) => void;
  onRemoveScan?: (scanId: string) => void;
  onBack?: () => void;
  onReceptionSave?: (code: string, orderNumber: string | undefined, quantity: number, qcData?: { status: 'approved' | 'rejected'; conformingQuantity: number; nonConformingQuantity: number; procedure: QcProcedure }) => void;
}

const NON_CONFORMITY_TYPES = [
  'Defaut dimensionnel',
  'Defaut esthetique',
  'Defaut matiere',
  'Erreur reference',
  'Erreur quantite',
  'Emballage degrade',
  'Non-conforme documentaire',
  'Conformite FIFO non respectee',
  'Autre',
];

const DECISION_TYPES = [
  'Retour fournisseur',
  'Tri',
  'Mise au rebut',
  'Derogation',
];

const QC_CHECKLIST_TEMPLATE: Omit<QcProcedureCheck, 'id'>[] = [
  { label: 'Conformite aspect visuel / etat general', category: 'VISUAL', status: 'pending' },
  { label: 'Conformite dimensionnelle (cotes / specifications)', category: 'DIMENSIONAL', status: 'pending' },
  { label: 'Documents fournisseur conformes (certificat, fiche technique)', category: 'DOCUMENT', status: 'pending' },
  { label: 'Emballage conforme / integrite', category: 'PACKAGING', status: 'pending' },
  { label: 'Conformite FIFO (1er entre, 1er sorti)', category: 'FIFO', status: 'pending' },
];

function generateProcedure(existing?: QcProcedure): QcProcedure {
  return existing || {
    checks: QC_CHECKLIST_TEMPLATE.map(c => ({ ...c, id: crypto.randomUUID?.() || Math.random().toString(36).slice(2) })),
    startedAt: new Date().toISOString(),
    remarks: '',
  };
}

function getArticleFamily(code: string): string | null {
  const upper = code.toUpperCase();
  if (upper.includes('MOLEX') || /^5557/.test(upper)) return 'MOLEX 5557';
  if (upper.includes('AMP') || upper.includes('TE')) return 'TE / AMP';
  if (upper.includes('JST')) return 'JST';
  if (upper.includes('HIROSE')) return 'Hirose';
  if (upper.includes('SAMTEC')) return 'Samtec';
  if (upper.includes('HARTING')) return 'Harting';
  if (upper.includes('PHOENIX')) return 'Phoenix Contact';
  if (upper.includes('WAGO')) return 'Wago';
  if (upper.includes('AMPHENOL')) return 'Amphenol';
  return null;
}

function getFifoStatus(code: string, scans: ScannedItem[]): { status: 'ok' | 'warning' | 'unknown'; label: string } {
  const articleScans = scans.filter(s => s.code.toUpperCase() === code.toUpperCase());
  if (articleScans.length < 2) return { status: 'unknown', label: 'N/A (1er scan)' };
  const sorted = [...articleScans].sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());
  let fifoOk = true;
  for (let i = 1; i < sorted.length; i++) {
    const paletteA = sorted[i - 1].paletteId;
    const paletteB = sorted[i].paletteId;
    if (paletteA && paletteB && paletteA !== paletteB) {
      fifoOk = false;
      break;
    }
  }
  return fifoOk
    ? { status: 'ok', label: 'FIFO OK' }
    : { status: 'warning', label: 'Non FIFO' };
}

export const QualityReceptionPanel: React.FC<QualityReceptionPanelProps> = ({
  scannedItems, sessionMeta, user, redList, invoiceItems,
  onQcDecision, onAddQcScan, onRemoveScan, onBack, onReceptionSave,
}) => {
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [modifyingId, setModifyingId] = useState<string | null>(null);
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

  const [activeProcedures, setActiveProcedures] = useState<Record<string, QcProcedure>>({});
  const [releaseConfirmId, setReleaseConfirmId] = useState<string | null>(null);
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [receptionQty, setReceptionQty] = useState<Record<string, number>>({});

  const redListItems = useMemo(() => {
    const invoiceCodes = new Set<string>(invoiceItems.filter(i => redList.includes(i.code.toUpperCase())).map(i => i.code.toUpperCase()));
    const scanCodes = new Set<string>(scannedItems.filter(s => redList.includes(s.code.toUpperCase())).map(s => s.code.toUpperCase()));
    const allCodes = new Set<string>([...invoiceCodes, ...scanCodes]);

    return Array.from(allCodes).map(code => {
      const scans = scannedItems.filter(s => s.code.toUpperCase() === code)
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      const latestScan = scans[0] || null;
      const invoiceItem = invoiceItems.find(i => i.code.toUpperCase() === code);
      const family = getArticleFamily(code);
      const fifo = getFifoStatus(code, scannedItems);
      const qcProcedure = scans.find(s => s.qcProcedure)?.qcProcedure;
      return {
        code,
        scans,
        latestScan,
        invoiceItem,
        family,
        fifo,
        qcProcedure,
        latestStatus: scans.find(s => s.qcStatus)?.qcStatus || 'pending',
        hasPending: scans.some(s => !s.qcStatus || s.qcStatus === 'pending'),
        hasApproved: scans.some(s => s.qcStatus === 'approved'),
        hasRejected: scans.some(s => s.qcStatus === 'rejected'),
        isReleased: scans.some(s => s.qcReleased),
        pokaYokePassed: scans.some(s => s.qcStatus === 'approved' && s.qcReleased),
        expectedQty: invoiceItem?.expectedQuantity || 0,
      };
    }).sort((a, b) => {
      if (a.hasPending !== b.hasPending) return a.hasPending ? -1 : 1;
      if (a.hasRejected !== b.hasRejected) return a.hasRejected ? -1 : 1;
      return a.code.localeCompare(b.code);
    });
  }, [scannedItems, redList, invoiceItems]);

  // Auto-ouvrir la procédure QC pour tous les articles en attente
  useEffect(() => {
    redListItems.forEach(group => {
      if (group.hasPending) {
        setActiveProcedures(prev => {
          if (prev[group.code]) return prev;
          return { ...prev, [group.code]: generateProcedure(group.qcProcedure || undefined) };
        });
      }
    });
  }, [redListItems]);

  const pendingCount = redListItems.filter(r => r.hasPending).length;
  const approvedCount = redListItems.filter(r => r.hasApproved && !r.hasPending).length;
  const rejectedCount = redListItems.filter(r => r.hasRejected).length;
  const releasedCount = redListItems.filter(r => r.isReleased).length;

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
    setModifyingId(null);
    setRejectForm({
      nonConformityType: '',
      decisionType: '',
      rejectedQuantity: 0,
      conformingQuantity: 0,
      nonConformingQuantity: scan.quantity,
    });
  };

  const confirmReject = useCallback((scan: ScannedItem) => {
    if (!rejectForm.nonConformityType) return;
    const procedure = activeProcedures[scan.code.toUpperCase()];
    onQcDecision?.(scan.id, 'rejected', {
      nonConformityType: rejectForm.nonConformityType,
      decisionType: rejectForm.decisionType,
      rejectedQuantity: rejectForm.nonConformingQuantity,
      conformingQuantity: rejectForm.conformingQuantity,
      nonConformingQuantity: rejectForm.nonConformingQuantity,
      qcProcedure: procedure,
      qcRelease: false,
    });
    setRejectingId(null);
    setReleaseConfirmId(null);
  }, [rejectForm, activeProcedures, onQcDecision]);

  const confirmApprove = useCallback((scan: ScannedItem, release: boolean = false) => {
    const procedure = activeProcedures[scan.code.toUpperCase()];
    onQcDecision?.(scan.id, 'approved', {
      conformingQuantity: scan.quantity,
      nonConformingQuantity: 0,
      qcProcedure: procedure,
      qcRelease: release,
    });
    setReleaseConfirmId(null);
  }, [activeProcedures, onQcDecision]);

  const updateCheck = (code: string, checkId: string, updates: Partial<QcProcedureCheck>) => {
    setActiveProcedures(prev => {
      const proc = prev[code];
      if (!proc) return prev;
      return {
        ...prev,
        [code]: {
          ...proc,
          checks: proc.checks.map(c =>
            c.id === checkId ? { ...c, ...updates, verifiedAt: new Date().toISOString(), verifiedBy: user } : c
          ),
        },
      };
    });
  };

  const setProcedureRemarks = (code: string, remarks: string) => {
    setActiveProcedures(prev => ({
      ...prev,
      [code]: { ...prev[code], remarks },
    }));
  };

  const allChecksPassed = (code: string): boolean => {
    const proc = activeProcedures[code];
    if (!proc || proc.checks.length === 0) return false;
    return proc.checks.every(c => c.status === 'pass');
  };

  const anyCheckFailed = (code: string): boolean => {
    const proc = activeProcedures[code];
    if (!proc) return false;
    return proc.checks.some(c => c.status === 'fail');
  };

  const getCheckCategoryIcon = (category: string) => {
    switch (category) {
      case 'VISUAL': return <Eye size={14} />;
      case 'DIMENSIONAL': return <Ruler size={14} />;
      case 'DOCUMENT': return <FileText size={14} />;
      case 'PACKAGING': return <Package size={14} />;
      case 'FIFO': return <Calendar size={14} />;
      default: return <Flag size={14} />;
    }
  };

  const getCheckCategoryLabel = (category: string) => {
    switch (category) {
      case 'VISUAL': return 'Visuel';
      case 'DIMENSIONAL': return 'Dimensionnel';
      case 'DOCUMENT': return 'Documentaire';
      case 'PACKAGING': return 'Emballage';
      case 'FIFO': return 'FIFO';
      default: return 'Autre';
    }
  };

  const handleModify = (scan: ScannedItem) => {
    setActiveProcedures(prev => ({
      ...prev,
      [scan.code.toUpperCase()]: generateProcedure(scan.qcProcedure || undefined),
    }));
    setModifyingId(scan.id);
    if (scan.qcStatus === 'rejected') {
      openRejectForm(scan);
    }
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

        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-4 text-xs text-slate-600 flex-wrap">
          <span className="text-rose-600"><strong>{redListItems.length}</strong> article(s) Liste Rouge</span>
          <span className="text-amber-600"><strong>{pendingCount}</strong> en attente</span>
          <span className="text-emerald-600"><strong>{approvedCount}</strong> conforme(s)</span>
          <span className="text-rose-700"><strong>{rejectedCount}</strong> non-conforme(s)</span>
          {releasedCount > 0 && (
            <span className="text-blue-600"><strong>{releasedCount}</strong> libere(s)</span>
          )}
          {sessionMeta?.thirdParty && (
            <span className="text-slate-400 ml-auto hidden sm:inline">
              Fournisseur: <strong>{sessionMeta.thirdParty}</strong>
            </span>
          )}
        </div>

        {redListItems.length === 0 ? (
          <div className="p-12 text-center text-slate-400">
            <ShieldCheck size={48} className="mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">Aucun article Liste Rouge</p>
            <p className="text-sm mt-1">Les articles de la facture appartenant a la Liste Rouge apparaitront ici pour validation qualite.</p>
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
              const isExpanded = expandedCode === group.code;
              const proc = activeProcedures[group.code];
              const checksPassed = allChecksPassed(group.code);
              const checkFailed = anyCheckFailed(group.code);
              const progressPct = proc ? Math.round((proc.checks.filter(c => c.status !== 'pending').length / proc.checks.length) * 100) : 0;
              const approvedScan = group.scans.find(s => s.qcStatus === 'approved' && s.qcReleased);
              const maxReceptionQty = approvedScan?.conformingQuantity ?? 0;

              return (
                <div key={group.code} className={`transition-colors ${
                  group.isReleased ? 'bg-blue-50/40' :
                  group.hasRejected ? 'bg-rose-50/30' :
                  group.hasPending ? 'bg-amber-50/50' :
                  'bg-emerald-50/30'
                }`}>
                  {/* ─── Clickable Header ─── */}
                  <div
                    onClick={() => setExpandedCode(isExpanded ? null : group.code)}
                    className="flex items-start justify-between p-4 cursor-pointer hover:brightness-95 transition-all"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className={`p-2 rounded-lg shrink-0 ${
                        group.isReleased ? 'bg-blue-100 text-blue-700' :
                        group.hasRejected ? 'bg-rose-100 text-rose-700' :
                        group.hasPending ? 'bg-amber-100 text-amber-700' :
                        'bg-emerald-100 text-emerald-700'
                      }`}>
                        {group.isReleased ? <Award size={20} /> :
                         group.hasRejected ? <X size={20} /> :
                         group.hasPending ? <Clock size={20} /> :
                         <CheckCheck size={20} />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-bold text-slate-800 text-base">{group.code}</h3>
                          {group.family && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-700 border border-purple-200">
                              {group.family}
                            </span>
                          )}
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                            group.fifo.status === 'ok' ? 'bg-emerald-100 text-emerald-700 border-emerald-200' :
                            group.fifo.status === 'warning' ? 'bg-amber-100 text-amber-700 border-amber-200' :
                            'bg-slate-100 text-slate-500 border-slate-200'
                          }`}>
                            <Calendar size={9} />
                            {group.fifo.label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 truncate">{group.invoiceItem?.designation || group.latestScan?.designation || '—'}</p>
                        <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-400">
                          {group.invoiceItem?.orderNumber && (
                            <span>Cmd: <strong>{group.invoiceItem.orderNumber}</strong></span>
                          )}
                          {group.invoiceItem?.location && (
                            <span>Emp: <strong>{group.invoiceItem.location}</strong></span>
                          )}
                          {group.expectedQty > 0 && (
                            <span>Attendu: <strong>{group.expectedQty}</strong></span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                        group.isReleased ? 'text-blue-700 bg-blue-50 border-blue-200' :
                        group.hasRejected ? 'text-rose-700 bg-rose-50 border-rose-200' :
                        group.hasPending ? 'text-amber-700 bg-amber-50 border-amber-200' :
                        'text-emerald-700 bg-emerald-50 border-emerald-200'
                      }`}>
                        {group.isReleased ? <Award size={10} /> :
                         group.hasRejected ? <AlertTriangle size={10} /> :
                         group.hasPending ? <Hourglass size={10} /> :
                         <CheckCheck size={10} />}
                        {group.isReleased ? 'Libere' :
                         group.hasRejected ? 'Non-Conforme' :
                         group.hasPending ? 'En attente' :
                         'Conforme'}
                      </span>
                      {group.pokaYokePassed && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
                          <CheckCircle size={9} /> Poka-Yoke OK
                        </span>
                      )}
                      <ChevronDown size={16} className={`text-slate-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                    </div>
                  </div>

                  {/* ─── Expanded Content ─── */}
                  {isExpanded && (
                    <div className="px-4 pb-4 space-y-3">
                      {/* Cas: aucun scan pour cet article */}
                      {!group.latestScan && (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-center">
                          <p className="text-xs text-slate-500 mb-2">Cet article n'a pas encore ete scanne.</p>
                          {onAddQcScan && (
                            <button onClick={() => onAddQcScan(group.code, 1)}
                              className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-xs font-bold hover:bg-indigo-700 transition-colors flex items-center gap-1.5 mx-auto">
                              <Plus size={14} /> Ajouter pour controle
                            </button>
                          )}
                        </div>
                      )}

                      {/* Cas: QC en attente → procédure + validation */}
                      {group.latestScan && group.hasPending && (
                        <>
                          {proc && (
                            <div className="p-3 bg-white border border-indigo-100 rounded-xl space-y-3">
                              <div className="flex items-center justify-between">
                                <p className="text-xs font-bold text-indigo-800 flex items-center gap-1">
                                  <Shield size={14} /> Procedure de controle qualite
                                </p>
                                {progressPct === 100 && (
                                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                    checkFailed ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'
                                  }`}>
                                    {checkFailed ? 'Non-conforme' : 'Tous les criteres passes'}
                                  </span>
                                )}
                              </div>

                              {progressPct > 0 && (
                                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div className={`h-full rounded-full transition-all duration-300 ${
                                    checkFailed ? 'bg-rose-400' :
                                    progressPct === 100 ? 'bg-emerald-400' :
                                    'bg-amber-400'
                                  }`} style={{ width: `${progressPct}%` }} />
                                </div>
                              )}

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                {proc.checks.map(check => (
                                  <div key={check.id} className={`p-2.5 rounded-lg border transition-colors ${
                                    check.status === 'pass' ? 'bg-emerald-50 border-emerald-200' :
                                    check.status === 'fail' ? 'bg-rose-50 border-rose-200' :
                                    'bg-slate-50 border-slate-200'
                                  }`}>
                                    <div className="flex items-center justify-between mb-1.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className={`${check.status === 'pass' ? 'text-emerald-600' : check.status === 'fail' ? 'text-rose-600' : 'text-slate-400'}`}>
                                          {getCheckCategoryIcon(check.category)}
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-500 uppercase">{getCheckCategoryLabel(check.category)}</span>
                                      </div>
                                      <div className="flex items-center gap-1">
                                        <button onClick={() => updateCheck(group.code, check.id, { status: 'pass' })}
                                          className={`p-1 rounded transition-colors ${
                                            check.status === 'pass' ? 'bg-emerald-200 text-emerald-800' : 'bg-slate-100 text-slate-400 hover:bg-emerald-50 hover:text-emerald-600'
                                          }`} title="Conforme">
                                          <CheckCircle size={12} />
                                        </button>
                                        <button onClick={() => updateCheck(group.code, check.id, { status: 'fail' })}
                                          className={`p-1 rounded transition-colors ${
                                            check.status === 'fail' ? 'bg-rose-200 text-rose-800' : 'bg-slate-100 text-slate-400 hover:bg-rose-50 hover:text-rose-600'
                                          }`} title="Non-conforme">
                                          <XCircle size={12} />
                                        </button>
                                      </div>
                                    </div>
                                    <p className="text-[10px] text-slate-600 mb-1">{check.label}</p>
                                    {check.status !== 'pending' && (
                                      <input type="text" value={check.remarks || ''}
                                        onChange={(e) => updateCheck(group.code, check.id, { remarks: e.target.value })}
                                        placeholder="Remarques..." className="w-full px-2 py-1 text-[9px] border border-slate-200 rounded bg-white focus:border-indigo-400 outline-none" />
                                    )}
                                  </div>
                                ))}
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold text-slate-500 mb-1">Remarques globales</label>
                                <textarea value={proc.remarks || ''}
                                  onChange={(e) => setProcedureRemarks(group.code, e.target.value)}
                                  placeholder="Observations complementaires..." rows={2}
                                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:border-indigo-400 outline-none resize-none" />
                              </div>

                              {/* Quantités */}
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Quantite CONFORME *</label>
                                  <input type="text" inputMode="numeric"
                                    value={''}
                                    onChange={() => {}}
                                    placeholder="Saisir..."
                                    className="w-full px-3 py-2 text-sm border border-emerald-300 rounded-lg bg-white focus:border-emerald-500 outline-none text-center font-bold" />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 mb-1">Quantite NON-CONFORME *</label>
                                  <input type="text" inputMode="numeric"
                                    value={''}
                                    onChange={() => {}}
                                    placeholder="Saisir..."
                                    className="w-full px-3 py-2 text-sm border border-rose-300 rounded-lg bg-white focus:border-rose-500 outline-none text-center font-bold" />
                                </div>
                              </div>

                              {/* Bouton de validation */}
                              <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                                {checkFailed ? (
                                  <div className="flex items-center gap-2">
                                    <p className="text-[10px] text-rose-600">Non-conformite detectee</p>
                                    <button onClick={() => { const scan = group.latestScan; if (scan) openRejectForm(scan); }}
                                      className="px-3 py-1.5 text-xs font-bold text-white bg-rose-600 rounded-lg hover:bg-rose-700 transition-colors flex items-center gap-1">
                                      <ThumbsDown size={12} /> Rejeter
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    {releaseConfirmId === group.code ? (
                                      <div className="flex items-center gap-2">
                                        <button onClick={() => setReleaseConfirmId(null)}
                                          className="px-3 py-1.5 text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors">
                                          Annuler
                                        </button>
                                        <button onClick={() => { const scan = group.latestScan; if (scan && checksPassed) confirmApprove(scan, true); }}
                                          className="px-4 py-1.5 text-xs font-bold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1">
                                          <Unlock size={12} /> Confirmer la liberation
                                        </button>
                                      </div>
                                    ) : (
                                      <button onClick={() => { const scan = group.latestScan; if (scan) { if (checksPassed) setReleaseConfirmId(group.code); else confirmApprove(scan, false); } }}
                                        disabled={!checksPassed && progressPct < 100}
                                        className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors flex items-center gap-1">
                                        <CheckCheck size={12} /> Valider & Liberer
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          )}
                        </>
                      )}

                      {/* Cas: QC Approuvé → récap + saisie réception */}
                      {group.hasApproved && !group.hasPending && (
                        <div className="space-y-3">
                          {/* Récapitulatif QC */}
                          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl">
                            <div className="flex items-center gap-2 mb-2">
                              <CheckCheck size={16} className="text-emerald-600" />
                              <span className="text-xs font-bold text-emerald-800">Controle qualite approuve</span>
                            </div>
                            <div className="grid grid-cols-2 gap-3 text-xs">
                              <div>
                                <span className="text-slate-500">Quantite conforme:</span>
                                <span className="ml-1 font-bold text-emerald-700">{approvedScan?.conformingQuantity ?? 0}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Quantite non-conforme:</span>
                                <span className="ml-1 font-bold text-rose-600">{approvedScan?.nonConformingQuantity ?? 0}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Verifie par:</span>
                                <span className="ml-1 font-bold text-slate-700">{approvedScan?.qcCheckedBy || '—'}</span>
                              </div>
                              <div>
                                <span className="text-slate-500">Date:</span>
                                <span className="ml-1 font-bold text-slate-700">{approvedScan?.qcCheckedAt ? new Date(approvedScan.qcCheckedAt).toLocaleDateString('fr-FR') : '—'}</span>
                              </div>
                            </div>
                          </div>

                          {/* Saisie réception quantitative */}
                          {!group.isReleased ? (
                            <div className="p-3 bg-white border border-slate-200 rounded-xl">
                              <p className="text-xs font-bold text-slate-700 mb-2">Reception quantitative</p>
                              <p className="text-[10px] text-slate-500 mb-2">
                                Quantite maximale autorisee : <strong className="text-emerald-700">{maxReceptionQty}</strong> (quantite conforme)
                                {group.expectedQty > 0 && <> | Attendu : <strong>{group.expectedQty}</strong></>}
                              </p>
                              <div className="flex items-center gap-3">
                                <input type="number" min="0" max={maxReceptionQty}
                                  value={receptionQty[group.code] ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value === '' ? '' : Math.min(maxReceptionQty, Math.max(0, parseInt(e.target.value) || 0));
                                    setReceptionQty(prev => ({ ...prev, [group.code]: val }));
                                  }}
                                  placeholder="0"
                                  className="flex-1 px-3 py-2.5 text-lg font-bold border-2 border-indigo-500 rounded-xl bg-white focus:outline-none focus:ring-4 focus:ring-indigo-100 text-center" />
                                <button onClick={() => {
                                  const qty = receptionQty[group.code];
                                  if (qty === '' || qty === 0 || !onReceptionSave) return;
                                  onReceptionSave(group.code, group.invoiceItem?.orderNumber, qty, {
                                    status: 'approved',
                                    conformingQuantity: approvedScan?.conformingQuantity ?? 0,
                                    nonConformingQuantity: approvedScan?.nonConformingQuantity ?? 0,
                                    procedure: approvedScan?.qcProcedure || proc!,
                                  });
                                  setReceptionQty(prev => ({ ...prev, [group.code]: 0 }));
                                }}
                                  disabled={receptionQty[group.code] === '' || receptionQty[group.code] === 0 || !receptionQty[group.code]}
                                  className="px-5 py-2.5 bg-emerald-600 text-white rounded-xl font-bold text-sm hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-lg shadow-emerald-200 flex items-center gap-2">
                                  <Save size={16} /> Confirmer
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl flex items-center gap-2">
                              <Unlock size={16} className="text-blue-600 shrink-0" />
                              <p className="text-xs font-bold text-blue-800">Article libere - Reception ERP deja confirmee</p>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Cas: QC Rejeté */}
                      {group.hasRejected && !group.hasApproved && !group.hasPending && (
                        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl">
                          <div className="flex items-center gap-2 mb-2">
                            <X size={16} className="text-rose-600" />
                            <span className="text-xs font-bold text-rose-800">Controle qualite rejete</span>
                          </div>
                          <div className="text-xs text-slate-600 space-y-1">
                            {group.scans.filter(s => s.qcStatus === 'rejected').map((s, i) => (
                              <div key={i} className="flex flex-wrap gap-2">
                                {s.nonConformityType && <span>Non-conformite: <strong className="text-rose-700">{s.nonConformityType}</strong></span>}
                                {s.decisionType && <span>Decision: <strong>{s.decisionType}</strong></span>}
                                {s.nonConformingQuantity != null && <span>Qte non-conforme: <strong className="text-rose-700">{s.nonConformingQuantity}</strong></span>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Historique des scans de l'article */}
                      {group.scans.length > 0 && (
                        <div className="space-y-1">
                          <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Scans</p>
                          {group.scans.map(scan => (
                            <div key={scan.id} className="flex items-center justify-between px-3 py-1.5 bg-white rounded-lg border border-slate-100 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-400">{new Date(scan.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                                <span className="font-medium text-slate-700">x{scan.quantity}</span>
                                <span className="text-slate-400">{scan.operator}</span>
                                {scan.paletteId && scan.paletteId !== 'CORRECTION' && (
                                  <span className="text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">{scan.paletteId}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1">
                                {scan.qcStatus === 'approved' && (
                                  <span className="text-[9px] bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-medium flex items-center gap-0.5">
                                    <CheckCheck size={8} /> Approuve
                                  </span>
                                )}
                                {scan.qcStatus === 'rejected' && (
                                  <span className="text-[9px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-medium flex items-center gap-0.5">
                                    <X size={8} /> Rejete
                                  </span>
                                )}
                                {scan.source === 'CORRECTION' && (
                                  <span className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-medium">Correction</span>
                                )}
                                {onRemoveScan && scan.qcStatus === 'pending' && (
                                  <button onClick={() => onRemoveScan(scan.id)}
                                    className="p-1 text-slate-300 hover:text-rose-600 rounded transition-colors">
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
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
                <input type="text" value={addQcSearch}
                  onChange={e => handleAddQcSearch(e.target.value)}
                  placeholder="Code ou designation..."
                  className="w-full pl-10 pr-4 py-3 text-base border border-slate-200 rounded-xl focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100"
                  autoFocus
                  onKeyDown={e => e.key === 'Enter' && handleAddQcConfirm()} />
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
                <button onClick={handleAddQcConfirm} disabled={!addQcCode.trim()}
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
