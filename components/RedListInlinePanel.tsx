import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle, X, ShieldAlert, Search } from 'lucide-react';
import { api, QualityRedListApi } from '../services/api';
import { InvoiceItem } from '../types';
import { useToast } from './Toast';

interface RedListInlinePanelProps {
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

export const RedListInlinePanel: React.FC<RedListInlinePanelProps> = ({ invoiceItems, onChanged, onClose }) => {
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
      setNewCode(''); setNewReason('');
      await fetchList();
      console.log('[RedListInlinePanel] onChanged called after add');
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
      console.log('[RedListInlinePanel] onChanged called after remove');
      onChanged();
      toast('Retiré de la Liste Rouge', 'success');
    } catch (err: any) {
      toast(err.message || 'Erreur suppression', 'error');
    }
  };

  const entryCodes = useMemo(() => new Set(entries.map(e => e.article_code.toUpperCase())), [entries]);

  return (
    <div className="bg-white rounded-xl shadow-lg border-2 border-rose-200 overflow-hidden">
      <div className="px-4 py-3 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-rose-600" />
          <h3 className="font-bold text-sm text-rose-800">Liste Rouge Qualité</h3>
          <span className="text-[10px] font-bold text-rose-500 bg-rose-100 px-1.5 py-0.5 rounded-full">{entries.length}</span>
          {entries.some(e => e.success_counter >= 3) && (
            <span className="text-[10px] text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded-full font-medium">
              {entries.filter(e => e.success_counter >= 3).length} auto-retrait(s) imminent(s)
            </span>
          )}
        </div>
        <button onClick={onClose} className="p-1 text-rose-400 hover:text-rose-600 hover:bg-rose-100 rounded-lg transition-colors">
          <X size={16} />
        </button>
      </div>

      {/* Add form */}
      <div className="p-3 border-b border-slate-100 bg-white">
        <div className="flex gap-2">
          <div className="flex-1 relative">
            <Search size={14} className="absolute top-2.5 left-2.5 text-slate-400" />
            <input
              type="text"
              value={newCode}
              onChange={(e) => handleCodeChange(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !showSuggestions && handleAdd()}
              placeholder="Code article..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-rose-500 outline-none"
            />
            {showSuggestions && (
              <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                {searchResults.map((item, i) => (
                  <button key={i} onClick={() => selectSuggestion(item)}
                    className="w-full text-left px-3 py-1.5 text-xs hover:bg-rose-50 flex justify-between items-center border-b border-slate-50 last:border-0">
                    <span className="font-mono font-bold text-slate-700">{item.code}</span>
                    <span className="text-slate-400 truncate ml-2 max-w-[200px]">{item.designation}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <select
            value={NON_CONFORMITY_TYPES.includes(newReason) ? newReason : ''}
            onChange={(e) => setNewReason(e.target.value)}
            className="px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:border-rose-500 outline-none"
          >
            <option value="">Motif *</option>
            {NON_CONFORMITY_TYPES.map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <button onClick={handleAdd} disabled={!newCode.trim() || !newReason.trim() || adding}
            className="shrink-0 px-4 py-2 bg-rose-600 text-white text-xs font-bold rounded-lg hover:bg-rose-700 disabled:opacity-40 transition-colors flex items-center gap-1">
            <Plus size={14} /> Ajouter
          </button>
        </div>
      </div>

      {/* Entries list */}
      <div className="max-h-56 overflow-y-auto">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-400">Chargement...</div>
        ) : entries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-400">
            <ShieldAlert size={24} className="mx-auto mb-2 opacity-30" />
            Aucun article dans la liste rouge
          </div>
        ) : (
          entries.map(entry => (
            <div key={entry.id} className="flex items-center gap-3 px-4 py-2.5 border-b border-slate-50 hover:bg-rose-50/30 group transition-colors">
              <AlertTriangle size={14} className="text-rose-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-xs text-slate-800">{entry.article_code}</span>
                  {entry.designation && (
                    <span className="text-[10px] text-slate-400 truncate">{entry.designation}</span>
                  )}
                </div>
                <p className="text-[10px] text-slate-500 truncate">{entry.reason}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3].map(i => (
                    <span key={i} className={`w-4 h-4 rounded-full flex items-center justify-center ${
                      i <= entry.success_counter ? 'bg-emerald-100 text-emerald-600' : 'bg-slate-100 text-slate-300'
                    }`}>
                      <CheckCircle size={8} />
                    </span>
                  ))}
                </div>
                {entry.success_counter >= 3 && (
                  <span className="text-[9px] font-bold text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded">OK</span>
                )}
                <button onClick={() => handleRemove(entry.id)}
                  className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded opacity-0 group-hover:opacity-100 transition-all" title="Retirer">
                  <Trash2 size={12} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default RedListInlinePanel;
