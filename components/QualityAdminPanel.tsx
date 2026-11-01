import React, { useState, useEffect } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle, ChevronDown, ChevronRight, Save, X } from 'lucide-react';
import { api, QualityRedListApi } from '../services/api';
import { useToast } from './Toast';

const NON_CONFORMITY_TYPES = [
  'Defaut dimensionnel', 'Defaut esthetique', 'Defaut matiere',
  'Erreur reference', 'Erreur quantite', 'Emballage degrade',
  'Non-conforme documentaire', 'Conformite FIFO non respectee', 'Autre',
];

interface CriterionRow {
  tempId: string;
  typeDefaut: string;
  description: string;
  isBlocking: boolean;
}

let criterionIdCounter = 0;
const genCriterionId = () => `new_${++criterionIdCounter}`;

export const QualityAdminPanel: React.FC = () => {
  const [entries, setEntries] = useState<QualityRedListApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCode, setNewCode] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newReason, setNewReason] = useState('');
  const [adding, setAdding] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [criteriaMap, setCriteriaMap] = useState<Record<string, CriterionRow[]>>({});
  const [savingCriteria, setSavingCriteria] = useState<Record<string, boolean>>({});
  const { toast } = useToast();

  const fetchList = async () => {
    try {
      const list = await api.quality.listRedList();
      setEntries(list);
      const map: Record<string, CriterionRow[]> = {};
      for (const e of list) {
        map[e.id] = (e.criteria || []).map((c: any) => ({
          tempId: c.id,
          typeDefaut: c.typeDefaut || '',
          description: c.description || '',
          isBlocking: c.isBlocking || false,
        }));
      }
      setCriteriaMap(map);
    } catch (err: any) {
      toast(err.message || 'Erreur chargement', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchList(); }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newReason.trim()) return;
    setAdding(true);
    try {
      await api.quality.addToRedList({ article_code: newCode, designation: newDesignation || undefined, reason: newReason });
      setNewCode(''); setNewDesignation(''); setNewReason('');
      await fetchList();
      toast('Article ajouté à la liste rouge', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur ajout', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (id: string) => {
    if (!confirm('Retirer cet article de la liste rouge ?')) return;
    try {
      await api.quality.removeFromRedList(id);
      setEntries(prev => prev.filter(e => e.id !== id));
      toast('Article retiré de la liste rouge', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur suppression', 'error');
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedId(prev => prev === id ? null : id);
  };

  const addCriterion = (entryId: string) => {
    setCriteriaMap(prev => ({
      ...prev,
      [entryId]: [...(prev[entryId] || []), { tempId: genCriterionId(), typeDefaut: '', description: '', isBlocking: false }],
    }));
  };

  const updateCriterion = (entryId: string, tempId: string, field: keyof CriterionRow, value: any) => {
    setCriteriaMap(prev => ({
      ...prev,
      [entryId]: (prev[entryId] || []).map(c => c.tempId === tempId ? { ...c, [field]: value } : c),
    }));
  };

  const removeCriterion = (entryId: string, tempId: string) => {
    setCriteriaMap(prev => ({
      ...prev,
      [entryId]: (prev[entryId] || []).filter(c => c.tempId !== tempId),
    }));
  };

  const handleSaveCriteria = async (entryId: string) => {
    const criteria = criteriaMap[entryId] || [];
    setSavingCriteria(prev => ({ ...prev, [entryId]: true }));
    try {
      await api.quality.updateCriteria(entryId, criteria);
      await fetchList();
      toast('Critères mis à jour', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur sauvegarde', 'error');
    } finally {
      setSavingCriteria(prev => ({ ...prev, [entryId]: false }));
    }
  };

  if (loading) {
    return <div className="p-6 text-center text-slate-400">Chargement...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle size={20} className="text-rose-600 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm font-bold text-rose-800">Liste Rouge Qualité</p>
          <p className="text-xs text-rose-700 mt-1">
            Les articles dans cette liste nécessitent un contrôle qualité (QC) à chaque scan.
            Définissez des critères de contrôle pour chaque article. Après <strong>3 validations "Conforme"</strong> consécutives, l'article peut être clôturé.
          </p>
        </div>
      </div>

      <form onSubmit={handleAdd} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h3 className="font-bold text-slate-700 text-sm flex items-center gap-2">
          <Plus size={16} className="text-indigo-600" />
          Ajouter un article
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input type="text" value={newCode} onChange={e => setNewCode(e.target.value)} placeholder="Code article *" className="px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none text-sm font-mono" />
          <input type="text" value={newDesignation} onChange={e => setNewDesignation(e.target.value)} placeholder="Désignation" className="px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none text-sm" />
          <input type="text" value={newReason} onChange={e => setNewReason(e.target.value)} placeholder="Motif *" className="px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none text-sm" />
        </div>
        <div className="flex justify-end">
          <button type="submit" disabled={!newCode.trim() || !newReason.trim() || adding} className="px-4 py-2 bg-rose-600 text-white font-bold rounded-lg hover:bg-rose-700 disabled:opacity-50 text-sm transition-colors">
            {adding ? 'Ajout...' : 'Ajouter à la liste rouge'}
          </button>
        </div>
      </form>

      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase font-bold text-slate-500">
            <tr>
              <th className="px-4 py-3 w-8"></th>
              <th className="px-4 py-3">Code Article</th>
              <th className="px-4 py-3">Désignation</th>
              <th className="px-4 py-3">Motif</th>
              <th className="px-4 py-3 text-center">Statut</th>
              <th className="px-4 py-3 text-center">QC OK</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Aucun article dans la liste rouge</td></tr>
            ) : (
              entries.map(entry => (
                <React.Fragment key={entry.id}>
                  <tr className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button onClick={() => toggleExpand(entry.id)} className="p-1 text-slate-400 hover:text-slate-600 transition-colors">
                        {expandedId === entry.id ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-slate-800">{entry.article_code}</td>
                    <td className="px-4 py-3 text-slate-600">{entry.designation || '-'}</td>
                    <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate" title={entry.reason}>{entry.reason}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${entry.status === 'CLOSED' ? 'bg-slate-100 text-slate-500' : 'bg-rose-100 text-rose-700'}`}>
                        {entry.status === 'CLOSED' ? 'Clôturé' : 'Actif'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        {[1,2,3].map(i => (
                          <span key={i} className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                            i <= entry.success_counter ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-300'
                          }`}>
                            <CheckCircle size={12} />
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => handleRemove(entry.id)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                  {expandedId === entry.id && (
                    <tr className="bg-slate-50">
                      <td colSpan={7} className="px-6 py-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wide">Critères de contrôle</h4>
                            <div className="flex gap-2">
                              <button onClick={() => addCriterion(entry.id)} className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors">
                                <Plus size={14} /> Ajouter un critère
                              </button>
                              <button onClick={() => handleSaveCriteria(entry.id)} disabled={savingCriteria[entry.id]} className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors disabled:opacity-50">
                                <Save size={14} /> {savingCriteria[entry.id] ? 'Sauvegarde...' : 'Sauvegarder'}
                              </button>
                            </div>
                          </div>
                          {(criteriaMap[entry.id] || []).length === 0 ? (
                            <p className="text-xs text-slate-400 italic">Aucun critère défini. Les opérateurs pourront quand même valider le QC.</p>
                          ) : (
                            <div className="space-y-2">
                              {(criteriaMap[entry.id] || []).map((criterion) => (
                                <div key={criterion.tempId} className="flex items-center gap-3 bg-white border border-slate-200 rounded-lg p-3">
                                  <select value={criterion.typeDefaut} onChange={e => updateCriterion(entry.id, criterion.tempId, 'typeDefaut', e.target.value)} className="px-2 py-1.5 border rounded-lg text-xs focus:border-indigo-500 outline-none w-44">
                                    <option value="">-- Type de défaut --</option>
                                    {NON_CONFORMITY_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                                  </select>
                                  <input type="text" value={criterion.description} onChange={e => updateCriterion(entry.id, criterion.tempId, 'description', e.target.value)} placeholder="Description" className="flex-1 px-2 py-1.5 border rounded-lg text-xs focus:border-indigo-500 outline-none" />
                                  <label className="flex items-center gap-1.5 text-xs text-slate-600 shrink-0">
                                    <input type="checkbox" checked={criterion.isBlocking} onChange={e => updateCriterion(entry.id, criterion.tempId, 'isBlocking', e.target.checked)} className="rounded" />
                                    Bloquant
                                  </label>
                                  <button onClick={() => removeCriterion(entry.id, criterion.tempId)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors shrink-0">
                                    <X size={14} />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default QualityAdminPanel;
