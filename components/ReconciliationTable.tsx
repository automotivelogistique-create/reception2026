import React, { useState } from 'react';
import { ReconciliationStatus, ScannedItem } from '../types';
import { CheckCircle, AlertCircle, XCircle, Clock, MapPin, Box, Pencil, User, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  data: ReconciliationStatus[];
  onRowClick?: (item: ReconciliationStatus) => void;
  onEdit?: (item: ReconciliationStatus) => void;
  readOnly?: boolean;
}

// Sub-component for displaying operator details
const OperatorCell: React.FC<{ details: ScannedItem[] }> = ({ details }) => {
    const [isOpen, setIsOpen] = useState(false);
    
    if (!details || details.length === 0) {
        return <span className="text-slate-300">-</span>;
    }

    const uniqueOperators = Array.from(new Set(details.map(d => d.operator)));
    const lastAction = details[0]; // Sorted by newest in App.tsx

    if (details.length === 1) {
        return (
            <div className="flex flex-col text-xs">
                <span className="font-bold text-slate-700">{lastAction.operator}</span>
                <span className="text-slate-400 text-[10px]">{lastAction.timestamp.toLocaleTimeString().slice(0,5)}</span>
            </div>
        );
    }

    return (
        <div className="relative">
            <button 
                onClick={(e) => {
                    e.stopPropagation();
                    setIsOpen(!isOpen);
                }}
                className="flex items-center gap-1 bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-1 rounded text-xs font-medium transition-colors"
            >
                <User size={12} />
                <span>{details.length} entrées</span>
                {isOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>

            {isOpen && (
                <div className="absolute top-full left-0 mt-1 w-56 bg-white rounded-lg shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="bg-slate-50 px-3 py-2 border-b border-slate-100 text-[10px] font-bold text-slate-500 uppercase">
                        Historique ({uniqueOperators.length} Opérateurs)
                    </div>
                    <ul className="max-h-40 overflow-y-auto custom-scrollbar">
                        {details.map((scan) => (
                            <li key={scan.id} className="px-3 py-2 border-b border-slate-50 last:border-0 hover:bg-slate-50 flex justify-between items-center text-xs">
                                <div>
                                    <div className="font-bold text-slate-700">{scan.operator}</div>
                                    <div className="text-[10px] text-slate-400">
                                        {scan.timestamp.toLocaleTimeString()} • {scan.timestamp.toLocaleDateString()}
                                    </div>
                                </div>
                                <div className={`font-mono font-bold ${scan.quantity > 0 ? 'text-indigo-600' : 'text-rose-600'}`}>
                                    {scan.quantity > 0 ? '+' : ''}{scan.quantity}
                                </div>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

export const ReconciliationTable: React.FC<Props> = ({ data, onRowClick, onEdit, readOnly }) => {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-full">
      <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
        <h3 className="font-semibold text-slate-800">Détail du Rapprochement</h3>
        <div className="flex gap-2">
            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-600">
            {data.length} Lignes
            </span>
        </div>
      </div>
      <div className="overflow-auto flex-1 custom-scrollbar">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-slate-500 uppercase bg-slate-50 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="px-4 py-3 font-medium w-28">Statut</th>
              <th className="px-4 py-3 font-medium w-32">Code</th>
              <th className="px-4 py-3 font-medium w-1/3">Désignation</th>
              <th className="px-4 py-3 font-medium hidden md:table-cell">Emplacement</th>
              <th className="px-4 py-3 font-medium text-right bg-slate-100/50">Quantité sur le packing List</th>
              <th className="px-4 py-3 font-medium text-right">Quantité reçue</th>
              <th className="px-4 py-3 font-medium">Opérateurs</th>
              <th className="px-4 py-3 font-medium text-right">Quantité manquante / Plus</th>
              <th className="px-4 py-3 font-medium text-center w-16">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-slate-400">
                  <div className="flex flex-col items-center gap-2">
                    <Box size={32} className="opacity-20" />
                    <p>Aucune donnée de facturation importée.</p>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <tr 
                    key={idx} 
                    className="hover:bg-slate-50 transition-colors group relative"
                >
                  <td className="px-4 py-4" onClick={() => onRowClick && onRowClick(row)}>
                    {row.status === 'MATCH' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                        <CheckCircle size={12} className="mr-1" /> MATCH
                      </span>
                    )}
                    {row.status === 'MISSING' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200">
                        <XCircle size={12} className="mr-1" /> MISSING
                      </span>
                    )}
                    {row.status === 'PARTIAL' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        <Clock size={12} className="mr-1" /> PARTIAL
                      </span>
                    )}
                    {row.status === 'EXTRA' && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 border border-purple-200">
                        <AlertCircle size={12} className="mr-1" /> EXTRA
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 cursor-pointer font-bold text-slate-800" onClick={() => onRowClick && onRowClick(row)}>
                    {row.item.code}
                  </td>
                  <td className="px-4 py-3 cursor-pointer text-slate-500 text-xs truncate max-w-[300px]" onClick={() => onRowClick && onRowClick(row)} title={row.item.designation}>
                    {row.item.designation}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell cursor-pointer" onClick={() => onRowClick && onRowClick(row)}>
                    <div className="flex items-center text-slate-600">
                        <MapPin size={14} className="mr-1 text-slate-400" />
                        {row.item.location || '-'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-500 bg-slate-50/50 font-mono cursor-pointer" onClick={() => onRowClick && onRowClick(row)}>
                    {row.item.expectedQuantity}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 font-mono text-base cursor-pointer" onClick={() => onRowClick && onRowClick(row)}>
                    {row.scannedQuantity}
                  </td>
                  <td className="px-4 py-3">
                      <OperatorCell details={row.details} />
                  </td>
                  <td className={`px-4 py-3 text-right font-bold font-mono cursor-pointer ${row.diff < 0 ? 'text-rose-600' : row.diff > 0 ? 'text-emerald-600' : 'text-slate-300'}`} onClick={() => onRowClick && onRowClick(row)}>
                    {row.diff > 0 ? `+${row.diff}` : row.diff}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {!readOnly && (
                      <button 
                          onClick={(e) => {
                              e.stopPropagation();
                              onEdit && onEdit(row);
                          }}
                          className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                          title="Corriger la quantité"
                      >
                          <Pencil size={16} />
                      </button>
                    )}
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