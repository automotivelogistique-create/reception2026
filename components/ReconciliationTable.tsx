import React from 'react';
import { ReconciliationStatus, ScannedItem } from '../types';
import { CheckCircle, AlertCircle, XCircle, Clock, MapPin, Box, ShieldAlert } from 'lucide-react';

interface Props {
  data: ReconciliationStatus[];
  onRowClick?: (item: ReconciliationStatus) => void;
  onEdit?: (item: ReconciliationStatus) => void;
  readOnly?: boolean;
  redList?: string[];
  scannedItems?: ScannedItem[];
}

export const ReconciliationTable: React.FC<Props> = ({ data, onRowClick, redList, scannedItems }) => {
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
              <th className="px-4 py-3 font-medium w-28">STATUT</th>
              <th className="px-4 py-3 font-medium w-16">QC</th>
              <th className="px-4 py-3 font-medium w-32">CODE</th>
              <th className="px-4 py-3 font-medium w-1/3">DÉSIGNATION</th>
              <th className="px-4 py-3 font-medium hidden md:table-cell">LOCATION</th>
              <th className="px-4 py-3 font-medium text-right bg-slate-100/50">QTÉ ATTENDUE</th>
              <th className="px-4 py-3 font-medium text-right">QTÉ REÇUE</th>
              <th className="px-4 py-3 font-medium text-right">ÉCART</th>
              <th className="px-4 py-3 font-medium text-center w-32">QC BLOCK</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.length === 0 ? (
              <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-400">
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
                    onClick={() => onRowClick && onRowClick(row)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <td className="px-4 py-4">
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
                  <td className="px-4 py-3 text-center">
                    {row.details.some(d => d.requiresQC) && (() => {
                      const statuses = row.details.filter(d => d.requiresQC).map(d => d.qcStatus);
                      const hasPending = statuses.some(s => s === 'pending');
                      const allApproved = statuses.every(s => s === 'approved');
                      return (
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          allApproved ? 'bg-emerald-100 text-emerald-700' :
                          hasPending ? 'bg-amber-100 text-amber-700' :
                          'bg-rose-100 text-rose-700'
                        }`}>
                          {allApproved ? 'OK' : hasPending ? '...' : 'NOK'}
                        </span>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-800">
                    {row.item.code}
                  </td>
                  <td className="px-4 py-3 text-slate-500 text-xs truncate max-w-[300px]" title={row.item.designation}>
                    {row.item.designation}
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <div className="flex items-center text-slate-600">
                        <MapPin size={14} className="mr-1 text-slate-400" />
                        {row.item.location || '-'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-500 bg-slate-50/50 font-mono">
                    {row.item.expectedQuantity}
                  </td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 font-mono text-base">
                    {row.scannedQuantity}
                  </td>
                  <td className={`px-4 py-3 text-right font-bold font-mono ${row.diff < 0 ? 'text-rose-600' : row.diff > 0 ? 'text-emerald-600' : 'text-slate-300'}`}>
                    {row.diff > 0 ? `+${row.diff}` : row.diff}
                  </td>
                  {/* QC Block Warning Column */}
                  <td className="px-4 py-3">
                    {(redList && redList.includes(row.item.code.toUpperCase()) && !scannedItems?.some(s => 
                      s.code.toUpperCase() === row.item.code.toUpperCase() && s.qcStatus === 'approved' && (s.conformingQuantity ?? 0) > 0
                    )) && (
                      <div className="flex items-center justify-center">
                        <div className="flex items-center gap-1 p-1.5 bg-rose-50 border border-rose-200 rounded-lg">
                          <ShieldAlert size={12} className="text-rose-600" />
                          <span className="text-[10px] font-bold text-rose-800">QC Requis</span>
                        </div>
                      </div>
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
