import React, { useMemo } from 'react';
import { Activity, Box, AlertTriangle, Layers } from 'lucide-react';
import { AppMode } from '../types';
import { useAuth } from '../AuthContext';

interface StatsProps {
  stats: {
    progressPercent: number;
    totalScanned: number;
    totalExpected: number;
    paletteCount: number;
    anomalyCount: number;
    totalExpectedArticles: number;
    totalScannedArticles: number;
    variables?: Record<string, number>;
  };
  mode: AppMode;
}

export const StatsCards: React.FC<StatsProps> = ({ stats, mode }) => {
  const { progressPercent, totalScanned, totalExpected, paletteCount, anomalyCount, totalExpectedArticles, totalScannedArticles, variables = {} } = stats;
  const { systemConfig } = useAuth();
  
  // Use config or default to true if undefined
  const showProgression = systemConfig.kpiVisibility?.progression ?? true;
  const showAnomalies = systemConfig.kpiVisibility?.anomalies ?? true;

  const customKpisComputed = useMemo(() => {
     return (systemConfig.customKpis || [])
        .filter(k => k.isVisible)
        .map(kpi => {
           let testFormula = kpi.formula;
           for (const [key, value] of Object.entries(variables)) {
               testFormula = testFormula.replace(new RegExp(`\\b${key}\\b`, 'g'), String(value));
           }
           try {
               // eslint-disable-next-line no-new-func
               const fn = new Function(`return ${testFormula}`);
               const result = fn();
               return { ...kpi, result };
           } catch(e) {
               return { ...kpi, result: 0 };
           }
        });
  }, [systemConfig.customKpis, variables]);

  // Determine grid columns based on what's visible
  let visibleCards = mode === 'DELIVERY' ? 1 : 0; // Palettes is always visible in delivery mode
  if (showProgression) visibleCards++;
  if (showAnomalies) visibleCards++;
  visibleCards += customKpisComputed.length;
  
  if (visibleCards === 0) return null; // don't render container if empty
  
  // Keep md:grid-cols dynamic but safe up to 5, wrap if more
  const colsClass = visibleCards <= 4 ? `md:grid-cols-${Math.max(1, visibleCards)}` : 'md:grid-cols-4 lg:grid-cols-5';

  return (
    <div className={`grid grid-cols-1 ${colsClass} gap-4 mb-6`}>
      
      {/* CARD 1: Progression Globale (%) based on Articles */}
      {showProgression && (
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center space-x-4">
        <div className="p-3 bg-indigo-100 text-indigo-600 rounded-lg">
          <Activity size={24} />
        </div>
        <div className="flex-1">
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Progression (Articles)</p>
          <div className="flex items-baseline justify-between mb-1">
             <span className="text-2xl font-bold text-slate-800">{totalScannedArticles} <span className="text-sm text-slate-400 font-medium">/ {totalExpectedArticles}</span></span>
             <span className="text-sm font-bold text-indigo-600">{progressPercent}%</span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-1 overflow-hidden">
             <div className="h-full bg-indigo-600 rounded-full transition-all duration-500" style={{ width: `${progressPercent}%` }}></div>
          </div>
        </div>
      </div>
      )}

      {/* CARD 2: Nombre de Palettes (ONLY VISIBLE IN DELIVERY MODE) */}
      {mode === 'DELIVERY' && (
        <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center space-x-4">
            <div className="p-3 bg-amber-100 text-amber-600 rounded-lg">
            <Box size={24} />
            </div>
            <div>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Palettes</p>
            <p className="text-2xl font-bold text-slate-800">{paletteCount}</p>
            <p className="text-xs text-slate-400 mt-0.5">En cours / Traitées</p>
            </div>
        </div>
      )}

      {/* CARD 4: Anomalies */}
      {showAnomalies && (
      <div className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex items-center space-x-4">
        <div className="p-3 bg-rose-100 text-rose-600 rounded-lg">
          <AlertTriangle size={24} />
        </div>
        <div>
          <p className="text-xs text-slate-500 font-bold uppercase tracking-wider">Anomalies</p>
          <p className="text-2xl font-bold text-rose-700">{anomalyCount}</p>
          <p className="text-xs text-slate-400 mt-0.5">Écarts constatés</p>
        </div>
      </div>
      )}

      {/* Custom KPIs computed for this session */}
      {customKpisComputed.map(kpi => {
          let displayValue = String(typeof kpi.result === 'number' ? kpi.result.toFixed(2).replace(/\.00$/, '') : kpi.result);
          if (kpi.type === 'Pourcentage') displayValue += '%';
          if (kpi.type === 'Monetaire') displayValue += ' €';
          return (
             <div key={kpi.id} className="bg-white p-4 rounded-xl shadow-sm border border-indigo-200 flex items-center space-x-4">
                <div className="p-3 bg-indigo-50 text-indigo-500 rounded-lg border border-indigo-100">
                   <Activity size={24} />
                </div>
                <div className="flex-1 min-w-0">
                   <p className="text-xs text-slate-500 font-bold uppercase tracking-wider truncate" title={kpi.name}>{kpi.name}</p>
                   <p className="text-2xl font-bold text-slate-800 truncate">{displayValue}</p>
                </div>
             </div>
          );
      })}

    </div>
  );
};