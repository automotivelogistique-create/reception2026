import React, { useState, useEffect } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle, X, ShieldAlert, Search } from 'lucide-react';
import { api, QualityRedListApi } from '../services/api';
import { InvoiceItem } from '../types';
import { useToast } from './Toast';

interface RedListQuickPanelProps {
  invoiceItems: InvoiceItem[];
  onChanged: () => void;
  onClose: () => void;
}

export const RedListQuickPanel: React.FC<RedListQuickPanelProps> = ({ invoiceItems, onChanged, onClose }) => {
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
      ).slice(0, 6);
      setSearchResults(matches);
      setShowSuggestions(matches.length > 0);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectSuggestion = (item: InvoiceItem) => {
    setNewCode(item.code);
    setShowSuggestions(false);
    if (!newReason) setNewReason(`Qualité: ${item.designation || item.code}`);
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

  return (
    <div className="bg-white rounded-xl shadow-lg border-2 border-rose-200 overflow-hidden">
      <div className="px-4 py-3 bg-rose-50 border-b border-rose-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldAlert size={16} className="text-rose-600" />
          <h3 className="font-bold text-sm text-rose-800">Gestion Liste Rouge</h3>
          <span className="text-[10px] text-rose-500 bg-rose-100 px-1.5 py-0.5 rounded-full">{entries.length}</span>
        </div>
        <button onClick={onClose} className="p-1 text-rose-400 hover:text-rose-600 hover:bg-rose-100 rounded-lg transition-colors">
          <X size={16} />
        </button>
      </div>

      <div className="p-3 border-b border-slate-100">
        <div className="relative mb-2">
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
                <button
                  key={i}
                  onClick={() => selectSuggestion(item)}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-rose-50 flex justify-between items-center border-b border-slate-50 last:border-0"
                >
                  <span className="font-mono font-bold text-slate-700">{item.code}</span>
                  <span className="text-slate-400 truncate ml-2 max-w-[200px]">{item.designation}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newReason}
            onChange={(e) => setNewReason(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
            placeholder="Motif du contrôle qualité..."
            className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:border-rose-500 outline-none"
          />
          <button
            onClick={handleAdd}
            disabled={!newCode.trim() || !newReason.trim() || adding}
            className="shrink-0 px-3 py-2 bg-rose-600 text-white text-xs font-bold rounded-lg hover:bg-rose-700 disabled:opacity-40 transition-colors flex items-center gap-1"
          >
            <Plus size={14} />
            Ajouter
          </button>
        </div>
      </div>

      <div className="max-h-48 overflow-y-auto">
        {loading ? (
          <div className="p-4 text-center text-xs text-slate-400">Chargement...</div>
        ) : entries.length === 0 ? (
          <div className="p-4 text-center text-xs text-slate-400">
            <AlertTriangle size={16} className="mx-auto mb-1 opacity-50" />
            Aucun article dans la liste rouge
          </div>
        ) : (
          entries.map(entry => (
            <div key={entry.id} className="flex items-center justify-between px-3 py-2 border-b border-slate-50 hover:bg-slate-50 group">
              <div className="min-w-0 flex-1 mr-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-mono font-bold text-xs text-slate-800">{entry.article_code}</span>
                  {entry.success_counter > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-[10px] text-emerald-600 bg-emerald-50 px-1 py-0.5 rounded-full">
                      <CheckCircle size={8} />
                      {entry.success_counter}/3
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 truncate">{entry.reason}</p>
              </div>
              <button
                onClick={() => handleRemove(entry.id)}
                className="p-1 text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded opacity-0 group-hover:opacity-100 transition-all"
                title="Retirer de la liste rouge"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
