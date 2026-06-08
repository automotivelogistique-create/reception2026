import React from 'react';
import { ScannedItem } from '../types';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { History, Plus, Minus, ArrowUp, ArrowDown, Clock, User, Barcode, FileEdit, MousePointer } from 'lucide-react';

interface ModificationHistoryProps {
  articleCode: string;
  articleDesignation?: string;
  entries: ScannedItem[];
}

const typeConfig: Record<string, { label: string; icon: React.ComponentType<{ size?: number; className?: string }>; color: string }> = {
  SCAN: { label: 'Ajout', icon: Barcode, color: 'text-emerald-600' },
  CORRECTION: { label: 'Modification', icon: FileEdit, color: 'text-amber-600' },
  MANUAL: { label: 'Saisie manuelle', icon: MousePointer, color: 'text-blue-600' },
};

export const ModificationHistory: React.FC<ModificationHistoryProps> = ({ articleCode, articleDesignation, entries }) => {
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const sorted = [...entries].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const formatDate = (d: Date) =>
    new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const formatTime = (d: Date) =>
    new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  if (isDesktop) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2.5 bg-slate-50">
          <div className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700">
            <History size={16} />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm">Historique des modifications</h3>
            <p className="text-[11px] text-slate-400 leading-tight">{articleCode}{articleDesignation ? ` — ${articleDesignation}` : ''}</p>
          </div>
          <span className="ml-auto text-[11px] font-semibold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-full">{sorted.length} entrée{sorted.length > 1 ? 's' : ''}</span>
        </div>
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-sm">Aucun historique pour cet article.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/50">
                  <th className="text-left px-5 py-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Utilisateur</th>
                  <th className="text-left px-5 py-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Type d'opération</th>
                  <th className="text-right px-5 py-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Variation</th>
                  <th className="text-right px-5 py-2.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider">Date et Heure</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {sorted.map((entry) => {
                  const cfg = typeConfig[entry.source] || typeConfig.CORRECTION;
                  const Icon = cfg.icon;
                  const isPos = entry.quantity > 0;
                  const isNeg = entry.quantity < 0;
                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-indigo-100 flex items-center justify-center text-[10px] font-bold text-indigo-700 flex-shrink-0">
                            {entry.operator.substring(0, 2).toUpperCase()}
                          </div>
                          <span className="font-semibold text-slate-700 text-sm">{entry.operator}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${cfg.color}`}>
                          <Icon size={14} />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className={`inline-flex items-center gap-1 font-mono font-bold text-base ${
                          isPos ? 'text-emerald-600' : isNeg ? 'text-rose-600' : 'text-slate-400'
                        }`}>
                          {isPos ? <ArrowUp size={14} /> : isNeg ? <ArrowDown size={14} /> : null}
                          {isPos ? '+' : ''}{entry.quantity}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-slate-700">{formatDate(entry.timestamp)}</span>
                          <span className="text-[11px] text-slate-400">{formatTime(entry.timestamp)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 bg-slate-50">
        <div className="p-1.5 rounded-lg bg-indigo-100 text-indigo-700">
          <History size={14} />
        </div>
        <div>
          <h3 className="font-bold text-slate-800 text-xs">Historique des modifications</h3>
          <p className="text-[10px] text-slate-400 leading-tight line-clamp-1">{articleCode}</p>
        </div>
        <span className="ml-auto text-[10px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{sorted.length}</span>
      </div>
      {sorted.length === 0 ? (
        <div className="p-6 text-center text-slate-400 text-xs">Aucun historique.</div>
      ) : (
        <div className="divide-y divide-slate-50 max-h-[320px] overflow-y-auto custom-scrollbar">
          {sorted.map((entry, idx) => {
            const cfg = typeConfig[entry.source] || typeConfig.CORRECTION;
            const Icon = cfg.icon;
            const isPos = entry.quantity > 0;
            const isNeg = entry.quantity < 0;
            return (
              <div key={entry.id} className="relative pl-9 pr-4 py-3">
                {idx < sorted.length - 1 && (
                  <div className="absolute left-[15px] top-9 bottom-0 w-px bg-slate-200" />
                )}
                <div className={`absolute left-[9px] top-[14px] w-3 h-3 rounded-full border-2 ${
                  isPos ? 'bg-emerald-100 border-emerald-400' : isNeg ? 'bg-rose-100 border-rose-400' : 'bg-slate-100 border-slate-300'
                }`} />
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0 mr-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-800 text-sm truncate">{entry.operator}</span>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${cfg.color}`}>
                        <Icon size={10} />
                        {cfg.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
                      <Clock size={10} />
                      <span>{formatDate(entry.timestamp)} à {formatTime(entry.timestamp)}</span>
                    </div>
                  </div>
                  <span className={`flex-shrink-0 font-mono font-bold text-sm flex items-center gap-0.5 ${
                    isPos ? 'text-emerald-600' : isNeg ? 'text-rose-600' : 'text-slate-400'
                  }`}>
                    {isPos ? '+' : ''}{entry.quantity}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
