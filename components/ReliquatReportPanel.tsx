import React, { useMemo, useState } from 'react';
import { FileText, Download, Lock, AlertTriangle, CheckCircle, XCircle, HelpCircle, UserCheck, Filter, Eye, EyeOff } from 'lucide-react';
import { ReconciliationStatus, DecisionGD, ReliquatLineDecision, SessionMetadata } from '../types';
import { useToast } from './Toast';
import * as XLSX from 'xlsx';

interface ReliquatReportPanelProps {
  reconciliationData: ReconciliationStatus[];
  sessionMeta: SessionMetadata;
  user: string;
  hasRight: (featureId: string) => boolean;
  decisions: Record<string, ReliquatLineDecision>;
  onDecisionsChange: (decisions: Record<string, ReliquatLineDecision>) => void;
  reportStatus: 'DRAFT' | 'FINALIZED';
  onStatusChange: (status: 'DRAFT' | 'FINALIZED') => void;
}

const DECISION_OPTIONS: { value: DecisionGD; label: string; color: string }[] = [
  { value: 'A_RELAMER', label: 'À réclamer', color: 'text-rose-700 bg-rose-50 border-rose-200' },
  { value: 'ACCEPTE_SUR_QTE', label: 'Accepté sur-quantité', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { value: 'REGULARISER_PROCHAIN', label: 'Régulariser prochain envoi', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  { value: 'A_REBUTER', label: 'À rebuter', color: 'text-red-700 bg-red-50 border-red-200' },
  { value: 'ATTENTE_VERIFICATION', label: 'En attente vérification', color: 'text-blue-700 bg-blue-50 border-blue-200' },
];

const STATUS_CONFIG: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  MATCH: { icon: <CheckCircle size={14} />, label: 'Conforme', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  MISSING: { icon: <XCircle size={14} />, label: 'Manquant', color: 'text-rose-700 bg-rose-50 border-rose-200' },
  PARTIAL: { icon: <AlertTriangle size={14} />, label: 'Partiel', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  EXTRA: { icon: <HelpCircle size={14} />, label: 'En trop', color: 'text-blue-700 bg-blue-50 border-blue-200' },
};

export const ReliquatReportPanel: React.FC<ReliquatReportPanelProps> = ({
  reconciliationData, sessionMeta, user, hasRight,
  decisions, onDecisionsChange, reportStatus, onStatusChange,
}) => {
  const { toast } = useToast();
  const [showAllLines, setShowAllLines] = useState(false);

  const getDecision = (code: string): ReliquatLineDecision =>
    decisions[code] || { decision: '', note: '', verified: false };

  const updateDecision = (code: string, partial: Partial<ReliquatLineDecision>) => {
    if (reportStatus === 'FINALIZED') return;
    onDecisionsChange({ ...decisions, [code]: { ...getDecision(code), ...partial } });
  };

  const handleVerify = (code: string, checked: boolean) => {
    if (reportStatus === 'FINALIZED') return;
    updateDecision(code, {
      verified: checked,
      ...(checked ? { verifiedBy: user, verifiedAt: new Date().toISOString() } : { verifiedBy: undefined, verifiedAt: undefined }),
    });
  };

  const anomalyLines = useMemo(() =>
    reconciliationData.filter(r => r.status !== 'MATCH'),
    [reconciliationData]
  );

  const visibleLines = useMemo(() =>
    showAllLines ? reconciliationData : anomalyLines,
    [reconciliationData, anomalyLines, showAllLines]
  );

  const verifiedCount = useMemo(() =>
    Object.values(decisions).filter(d => d.verified).length,
    [decisions]
  );

  const decidedCount = useMemo(() =>
    Object.values(decisions).filter(d => d.decision !== '').length,
    [decisions]
  );

  const handleExportExcel = () => {
    const rows = reconciliationData.map(r => {
      const dec = getDecision(r.item.code);
      const decisionLabel = DECISION_OPTIONS.find(o => o.value === dec.decision)?.label || '';
      return {
        Statut: r.status === 'MATCH' ? 'Conforme' : r.status === 'MISSING' ? 'Manquant' : r.status === 'PARTIAL' ? 'Partiel' : 'En trop',
        Code: r.item.code,
        Désignation: r.item.designation,
        Emplacement: r.item.location || '',
        'Qté PL': r.item.expectedQuantity,
        'Qté Reçue': r.scannedQuantity,
        Écart: r.diff,
        'Décision GD': decisionLabel,
        Note: dec.note,
        'Vérifié Magasin': dec.verified ? 'Oui' : 'Non',
        'Vérifié par': dec.verifiedBy || '',
        'Vérifié le': dec.verifiedAt ? new Date(dec.verifiedAt).toLocaleString('fr-FR') : '',
      };
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const colWidths = [
      { wch: 12 }, { wch: 18 }, { wch: 30 }, { wch: 14 },
      { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 22 },
      { wch: 30 }, { wch: 14 }, { wch: 16 }, { wch: 20 },
    ];
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Reliquats & Manquants');
    XLSX.writeFile(wb, `Litige_${sessionMeta.reference}_${sessionMeta.thirdParty.replace(/\s+/g, '_')}.xlsx`);
    toast('Rapport litige exporté avec succès.', 'success');
  };

  const handleFinalize = () => {
    if (anomalyLines.length > 0 && decidedCount < anomalyLines.length) {
      toast(`${anomalyLines.length - decidedCount} ligne(s) sans décision GD.`, 'warning');
      return;
    }
    onStatusChange('FINALIZED');
    toast('Rapport finalisé et verrouillé.', 'success');
  };

  const handleUnlock = () => {
    onStatusChange('DRAFT');
    toast('Rapport déverrouillé.', 'info');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 p-2 rounded-lg">
              <FileText size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">Rapport Reliquats & Manquants Fournisseur</h2>
              <p className="text-xs text-slate-500">
                {sessionMeta.reference} — {sessionMeta.thirdParty} — {new Date(sessionMeta.date).toLocaleDateString('fr-FR')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => setShowAllLines(!showAllLines)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors border ${
                showAllLines
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
            >
              {showAllLines ? <Eye size={16} /> : <Filter size={16} />}
              {showAllLines ? 'Toutes les lignes' : `Écarts uniquement (${anomalyLines.length})`}
            </button>

            {reportStatus === 'FINALIZED' && hasRight('finalize_reliquat_report') && (
              <button onClick={handleUnlock}
                className="flex items-center gap-1.5 px-3 py-2 text-amber-700 bg-amber-50 border border-amber-200 rounded-lg text-sm font-medium hover:bg-amber-100 transition-colors">
                <Lock size={16} /> Déverrouiller
              </button>
            )}

            {reportStatus === 'DRAFT' && hasRight('finalize_reliquat_report') && (
              <button onClick={handleFinalize}
                className="flex items-center gap-1.5 px-3 py-2 text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg text-sm font-medium hover:bg-emerald-100 transition-colors">
                <Lock size={16} /> Finaliser le rapport
              </button>
            )}

            {hasRight('export_reliquat_excel') && (
              <button onClick={handleExportExcel}
                className="flex items-center gap-1.5 px-3 py-2 text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg text-sm font-medium hover:bg-indigo-100 transition-colors">
                <Download size={16} /> Exporter Excel
              </button>
            )}
          </div>
        </div>

        {/* Stats bar */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-100 flex items-center gap-6 text-xs text-slate-600">
          <span><strong className="text-slate-800">{reconciliationData.length}</strong> lignes totales</span>
          <span className="text-rose-600"><strong>{anomalyLines.length}</strong> écart(s)</span>
          <span className="text-amber-600"><strong>{decidedCount}</strong> décision(s)</span>
          <span className="text-emerald-600"><strong>{verifiedCount}</strong> vérifiée(s)</span>
          <span className={`font-semibold ${reportStatus === 'FINALIZED' ? 'text-indigo-600' : 'text-slate-500'}`}>
            {reportStatus === 'FINALIZED' ? 'VERROUILLÉ' : 'BROUILLON'}
          </span>
          {!showAllLines && anomalyLines.length < reconciliationData.length && (
            <span className="text-slate-400 ml-auto">
              <EyeOff size={12} className="inline mr-1" />
              {reconciliationData.length - anomalyLines.length} ligne(s) conforme(s) masquée(s)
            </span>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm text-slate-600">
            <thead className="bg-white border-b border-slate-200 text-[10px] uppercase font-black text-slate-500 tracking-wider">
              <tr>
                <th className="px-4 py-3 border-r border-slate-100">STATUT</th>
                <th className="px-4 py-3 border-r border-slate-100">CODE</th>
                <th className="px-4 py-3 border-r border-slate-100">DÉSIGNATION</th>
                <th className="px-4 py-3 border-r border-slate-100 text-right">QTÉ PL</th>
                <th className="px-4 py-3 border-r border-slate-100 text-right">QTÉ REÇUE</th>
                <th className="px-4 py-3 border-r border-slate-100 text-right">MANQUANT / PLUS</th>
                <th className="px-4 py-3 border-r border-slate-100">DÉCISION GD</th>
                <th className="px-4 py-3 border-r border-slate-100">NOTE</th>
                <th className="px-4 py-3">VÉRIF. MAGASIN</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleLines.map((r, idx) => {
                const dec = getDecision(r.item.code);
                const statusCfg = STATUS_CONFIG[r.status];
                const isReadonly = reportStatus === 'FINALIZED';
                const canEditDecision = hasRight('edit_reliquat_notes') && !isReadonly;
                const canVerify = hasRight('verify_reliquat_magasin') && !isReadonly;
                const isAnomaly = r.status !== 'MATCH';

                return (
                  <tr key={`${r.item.code}-${idx}`}
                    className={`${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'} ${isAnomaly ? 'border-l-2 border-l-rose-300' : ''}`}>
                    <td className="px-4 py-3 border-r border-slate-100">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusCfg.color}`}>
                        {statusCfg.icon} {statusCfg.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 font-mono text-xs font-bold text-slate-800">
                      {r.item.code}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 text-xs text-slate-600 max-w-[200px] truncate" title={r.item.designation}>
                      {r.item.designation}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 text-right font-mono text-sm">
                      {r.item.expectedQuantity}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 text-right font-mono text-sm">
                      {r.scannedQuantity}
                    </td>
                    <td className={`px-4 py-3 border-r border-slate-100 text-right font-mono text-sm font-bold ${
                      r.diff > 0 ? 'text-emerald-600' : r.diff < 0 ? 'text-rose-600' : 'text-slate-400'
                    }`}>
                      {r.diff > 0 ? `+${r.diff}` : r.diff}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100">
                      {canEditDecision ? (
                        <select
                          value={dec.decision}
                          onChange={(e) => updateDecision(r.item.code, { decision: e.target.value as DecisionGD })}
                          className="w-full max-w-[180px] px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:border-indigo-500 outline-none cursor-pointer">
                          <option value="">—</option>
                          {DECISION_OPTIONS.map(opt => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      ) : dec.decision ? (
                        <span className={`inline-block px-2 py-1 rounded text-[10px] font-bold border ${
                          DECISION_OPTIONS.find(o => o.value === dec.decision)?.color || 'text-slate-500 bg-slate-50'
                        }`}>
                          {DECISION_OPTIONS.find(o => o.value === dec.decision)?.label || dec.decision}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 border-r border-slate-100 max-w-[200px]">
                      {canEditDecision ? (
                        <input
                          type="text"
                          value={dec.note}
                          onChange={(e) => updateDecision(r.item.code, { note: e.target.value })}
                          placeholder="Note..."
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white focus:border-indigo-500 outline-none"
                        />
                      ) : dec.note ? (
                        <span className="text-xs text-slate-600 italic truncate block max-w-[180px]" title={dec.note}>
                          {dec.note}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {canVerify ? (
                          <label className="relative inline-flex items-center cursor-pointer">
                            <input
                              type="checkbox"
                              checked={dec.verified}
                              onChange={(e) => handleVerify(r.item.code, e.target.checked)}
                              className="sr-only peer"
                            />
                            <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500" />
                          </label>
                        ) : (
                          <span className={`inline-flex items-center gap-1 text-xs font-medium ${
                            dec.verified ? 'text-emerald-600' : 'text-slate-300'
                          }`}>
                            {dec.verified ? <UserCheck size={14} /> : <div className="w-4 h-4 rounded border border-slate-300 bg-slate-50" />}
                          </span>
                        )}
                        {dec.verified && dec.verifiedBy && (
                          <span className="text-[10px] text-slate-400 truncate max-w-[80px]" title={`par ${dec.verifiedBy} le ${dec.verifiedAt ? new Date(dec.verifiedAt).toLocaleString('fr-FR') : ''}`}>
                            {dec.verifiedBy}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {visibleLines.length === 0 && (
          <div className="p-12 text-center text-slate-400">
            <FileText size={48} className="mx-auto mb-4 opacity-50" />
            <p className="text-lg font-medium">
              {showAllLines ? 'Aucune donnée de réconciliation' : 'Aucun écart détecté'}
            </p>
            <p className="text-sm mt-1">
              {showAllLines ? 'Scannez des articles pour générer le rapport.' : 'Toutes les lignes sont conformes.'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default ReliquatReportPanel;
