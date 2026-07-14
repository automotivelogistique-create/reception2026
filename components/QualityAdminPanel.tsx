import React, { useState, useEffect } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle } from 'lucide-react';
import { api, QualityRedListApi } from '../services/api';
import { useToast } from './Toast';

export const QualityAdminPanel: React.FC = () => {
  const [entries, setEntries] = useState<QualityRedListApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCode, setNewCode] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [newReason, setNewReason] = useState('');
  const [adding, setAdding] = useState(false);
  const { toast } = useToast();

  const fetchList = async () => {
    try {
      const list = await api.quality.listRedList();
      setEntries(list);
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
            Après <strong>3 validations "Conforme"</strong> consécutives, l'article est automatiquement retiré.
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
              <th className="px-4 py-3">Code Article</th>
              <th className="px-4 py-3">Désignation</th>
              <th className="px-4 py-3">Motif</th>
              <th className="px-4 py-3 text-center">QC Conforme</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {entries.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Aucun article dans la liste rouge</td></tr>
            ) : (
              entries.map(entry => (
                <tr key={entry.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono font-bold text-slate-800">{entry.article_code}</td>
                  <td className="px-4 py-3 text-slate-600">{entry.designation || '-'}</td>
                  <td className="px-4 py-3 text-slate-600 max-w-[200px] truncate" title={entry.reason}>{entry.reason}</td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {[1,2,3].map(i => (
                        <span key={i} className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                          i <= entry.success_counter ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-300'
                        }`}>
                          <CheckCircle size={12} />
                        </span>
                      ))}
                      {entry.success_counter >= 3 && (
                        <span className="ml-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">Auto-retrait</span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => handleRemove(entry.id)} className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors">
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
