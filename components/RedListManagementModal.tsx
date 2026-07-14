import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle, X, ShieldAlert, Search, XCircle } from 'lucide-react';
import { api, QualityRedListApi } from '../services/api';
import { InvoiceItem } from '../types';
import { useToast } from './Toast';

interface RedListManagementModalProps {
  invoiceItems: InvoiceItem[];
  onChanged: () => void;
  onClose: () => void;
}

const NON_CONFORMITY_TYPES = [
  'Défaut dimensionnel',
  'Défaut esthétique',
  'Défaut matière',
  'Erreur référence',
  'Erreur quantité',
  'Emballage dégradé',
  'Non-conforme documentaire',
  'Autre',
];

export const RedListManagementModal: React.FC<RedListManagementModalProps> = ({ invoiceItems, onChanged, onClose }) => {
  const [entries, setEntries] = useState<QualityRedListApi[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCode, setNewCode] = useState('');
  const [newReason, setNewReason] = useState('');
  const [searchResults, setSearchResults] = useState<InvoiceItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [adding, setAdding] = useState(false);
  const { toast } = useToast();

  const fetchList = async () => {
    try {
      const list = await api.quality.listRedList();
      setEntries(list);
    } catch { /* ignore */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchList(); }, []);

  const handleCodeChange = (val: string) => {
    setNewCode(val);
    if (val.trim().length >= 2) {
      const matches = invoiceItems.filter(i =>
        i.code.toUpperCase().includes(val.toUpperCase()) ||
        i.designation?.toUpperCase().includes(val.toUpperCase())
      ).slice(0, 8);
      setSearchResults(matches);
      setShowSuggestions(matches.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (item: InvoiceItem) => {
    setNewCode(item.code);
    setShowSuggestions(false);
    if (!newReason || newReason === `Qualité: ${item.designation || item.code}`) {
      setNewReason(`Qualité: ${item.designation || item.code}`);
    }
  };

  const handleAdd = async () => {
    if (!newCode.trim() || !newReason.trim() || adding) return;
    setAdding(true);
    try {
      await api.quality.addToRedList({
        article_code: newCode.trim(),
        designation: invoiceItems.find(i => i.code === newCode.trim())?.designation || undefined,
        reason: newReason.trim(),
      });
      setNewCode('');
      setNewReason('');
      await fetchList();
      onChanged();
      toast('Ajouté à la Liste Rouge', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur ajout', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await api.quality.removeFromRedList(id);
      setEntries(prev => prev.filter(e => e.id !== id));
      onChanged();
      toast('Retiré de la Liste Rouge', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur suppression', 'error');
    }
  };

  const entryCodes = useMemo(() => new Set(entries.map(e => e.article_code.toUpperCase())), [entries]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="bg-rose-600 p-2 rounded-lg">
              <ShieldAlert size={20} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800">Gestion Liste Rouge</h2>
              <p className="text-xs text-slate-500">{entries.length} article(s) sous surveillance qualité</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Search size={14} className="absolute top-3 left-3 text-slate-400" />
              <input
                type="text"
                value={newCode}
                onChange={(e) => handleCodeChange(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !showSuggestions && handleAdd()}
                placeholder="Code article à ajouter..."
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:border-rose-500 outline-none focus:ring-2 focus:ring-rose-100"
              />
              {showSuggestions && (
                <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto">
                  {searchResults.map((item, i) => (
                    <button
                      key={i}
                      onClick={() => selectSuggestion(item)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-rose-50 flex justify-between items-center border-b border-slate-50 last:border-0"
                    >
                      <span className="font-mono font-bold text-slate-700">{item.code}</span>
                      <span className="text-slate-400 truncate ml-2 max-w-[250px]">{item.designation}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <select
              value={NON_CONFORMITY_TYPES.includes(newReason) ? newReason : ''}
              onChange={(e) => setNewReason(e.target.value)}
              className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white focus:border-rose-500 outline-none"
            >
              <option value="">Motif *</option>
              {NON_CONFORMITY_TYPES.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button
              onClick={handleAdd}
              disabled={!newCode.trim() || !newReason.trim() || adding}
              className="shrink-0 px-5 py-2.5 bg-rose-600 text-white text-sm font-bold rounded-xl hover:bg-rose-700 disabled:opacity-40 transition-colors flex items-center gap-1.5"
            >
              <Plus size={16} />
              Ajouter
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="p-8 text-center text-slate-400">Chargement...</div>
          ) : entries.length === 0 ? (
            <div className="p-8 text-center text-slate-400">
              <ShieldAlert size={40} className="mx-auto mb-3 opacity-30" />
              <p className="text-sm font-medium">Aucun article dans la liste rouge</p>
              <p className="text-xs mt-1">Ajoutez des articles via le champ ci-dessus.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {entries.map(entry => (
                <div key={entry.id} className="flex items-center gap-3 px-4 py-3 bg-white border border-slate-100 rounded-xl hover:border-rose-100 hover:shadow-sm transition-all group">
                  <div className="w-10 h-10 rounded-lg bg-rose-50 flex items-center justify-center shrink-0">
                    <AlertTriangle size={18} className="text-rose-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-sm text-slate-800">{entry.article_code}</span>
                      {entry.designation && (
                        <span className="text-xs text-slate-400 truncate">{entry.designation}</span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{entry.reason}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3].map(i => (
                        <span key={i} className={`w-5 h-5 rounded-full flex items-center justify-center ${
                          i <= entry.success_counter ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-300'
                        }`}>
                          <CheckCircle size={10} />
                        </span>
                      ))}
                    </div>
                    {entry.success_counter >= 3 && (
                      <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full">OK</span>
                    )}
                    <button onClick={() => handleRemove(entry.id)}
                      className="p-1.5 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                      title="Retirer">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
