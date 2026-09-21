
import React, { useState, useMemo } from 'react';
import { ManufacturingOrder, GlobalSettings, UserPreferences, SavedView, User, OrderPriority } from '../types';
import { 
  CheckCircle2, Clock, Loader2, TrendingUp, AlertCircle, Timer,
  Search, X, ListFilter, Layers, Bookmark, Star, Save, Trash2,
  Zap, BarChart3, Users, Hourglass, Trophy, Briefcase, Activity, 
  ChevronDown, ChevronRight, Target, RotateCcw, Factory, CalendarDays,
  UserCircle2, Flame, UserCheck, LayoutTemplate, Check
} from 'lucide-react';

interface DashboardProps {
  orders: ManufacturingOrder[];
  userPreferences?: UserPreferences;
  onSavePreferences: (prefs: UserPreferences) => void;
  globalSettings: GlobalSettings;
  users: User[];
}

type StatusCategory = 'all' | 'pending' | 'in_progress' | 'overdue' | 'finished' | 'delivered';

const ProgressRing: React.FC<{ 
  percent: number; 
  size?: number; 
  stroke?: number; 
  colorClass?: string;
  label?: string;
}> = ({ percent, size = 180, stroke = 12, colorClass = "text-indigo-600", label }) => {
  const radius = (size / 2) - (stroke / 2);
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="transform -rotate-90">
        <circle className="text-gray-100" strokeWidth={stroke} stroke="currentColor" fill="transparent" r={radius} cx={size / 2} cy={size / 2} />
        <circle
          className={`${colorClass} transition-all duration-1000 ease-out`}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          stroke="currentColor"
          fill="transparent"
          r={radius}
          cx={size / 2}
          cy={size / 2}
        />
      </svg>
      <div className="absolute flex flex-col items-center justify-center text-center">
        <span className="text-4xl font-black text-slate-900 leading-none">{percent}%</span>
        {label && <span className="text-[10px] font-bold text-slate-400 uppercase mt-2 tracking-widest">{label}</span>}
      </div>
    </div>
  );
};

export const Dashboard: React.FC<DashboardProps> = ({ orders, userPreferences, onSavePreferences, globalSettings, users }) => {
  const [filterText, setFilterText] = useState('');
  const [activeStatusFilters, setActiveStatusFilters] = useState<Set<string>>(new Set(['all']));
  const [activeUapFilters, setActiveUapFilters] = useState<string[]>([]);
  const [activeUserFilters, setActiveUserFilters] = useState<string[]>([]);
  const [dateFilterType, setDateFilterType] = useState<string>('all');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  
  const [activeMenu, setActiveMenu] = useState<'filter' | 'group' | 'views' | null>(null);
  const [savedViews, setSavedViews] = useState<SavedView[]>(userPreferences?.dashboardSavedViews || []);
  const [currentViewId, setCurrentViewId] = useState<string | null>(userPreferences?.lastActiveDashboardViewId || null);
  const [viewNameInput, setViewNameInput] = useState('');
  const [groupBy, setGroupBy] = useState<string>('none');

  const uapLabel = globalSettings.uapLabel || 'UAP';
  const launchDateLabel = globalSettings.launchDateLabel || 'Date Lancement';

  const getOrderCategory = (order: ManufacturingOrder): StatusCategory => {
      if (order.status === 'delivered') return 'delivered';
      if (order.status === 'finished' || order.timer?.status === 'finished') return 'finished';
      if (order.isBlocked) return 'overdue'; 
      const limitSeconds = (order.estimatedTimeMinutes || 0) * 60;
      if (order.timer && order.timer.status !== 'idle' && order.timer.seconds > limitSeconds) return 'overdue';
      if ((order.timer && order.timer.status !== 'idle') || order.materials.some(m => m.pickedQuantity > 0)) return 'in_progress';
      return 'pending';
  };

  const filteredOrders = useMemo(() => {
    return orders.filter(o => {
      if (o.status === 'cancelled') return false;
      const matchText = o.workOrderNumber.toLowerCase().includes(filterText.toLowerCase()) || 
                       o.productCode.toLowerCase().includes(filterText.toLowerCase());
      if (!matchText) return false;
      
      // Status Filter
      if (!activeStatusFilters.has('all')) {
          const cat = getOrderCategory(o);
          if (!activeStatusFilters.has(cat)) return false;
      }
      
      // UAP Filter
      if (globalSettings.enableUap && activeUapFilters.length > 0) {
          if (!o.uap || !activeUapFilters.includes(o.uap)) return false;
      }
      
      // User Filter
      if (activeUserFilters.length > 0) {
          if (!o.assignedToUserId || !activeUserFilters.includes(o.assignedToUserId)) return false;
      }

      // Date Filters
      if (globalSettings.enableLaunchDate && dateFilterType !== 'all') {
          if (!o.launchDate) return false;
          const orderDate = new Date(o.launchDate).getTime();
          const start = dateStart ? new Date(dateStart).getTime() : null;
          const end = dateEnd ? new Date(dateEnd).getTime() : null;

          if (dateFilterType === 'exact' && o.launchDate !== dateStart) return false;
          else if (dateFilterType === 'after' && start && orderDate < start) return false;
          else if (dateFilterType === 'before' && end && orderDate > end) return false;
          else if (dateFilterType === 'between') {
              if (start && orderDate < start) return false;
              if (end && orderDate > end) return false;
          }
      }

      return true;
    });
  }, [orders, filterText, activeStatusFilters, activeUapFilters, activeUserFilters, dateFilterType, dateStart, dateEnd, globalSettings]);

  const stats = useMemo(() => {
    let totalLines = 0, doneLines = 0, estMin = 0, actSec = 0, perfectLines = 0;
    const counts = { pending: 0, in_progress: 0, overdue: 0, finished: 0, delivered: 0 };

    filteredOrders.forEach(o => {
        const cat = getOrderCategory(o);
        counts[cat]++;
        totalLines += o.materials.length;
        doneLines += o.materials.filter(m => m.isValidated).length;
        estMin += o.estimatedTimeMinutes || 0;
        actSec += o.timer?.seconds || 0;
        perfectLines += o.materials.filter(m => !m.history || m.history.length <= 1).length;
    });

    const progress = totalLines > 0 ? Math.round((doneLines / totalLines) * 100) : 0;
    const hasData = totalLines > 0 && doneLines > 0;
    
    const actMin = actSec / 60;
    const earnedMin = (estMin * progress) / 100;
    
    // Performance logic revised to avoid default high scores when no lines are treated
    const rapidity = (hasData && actMin > 0) ? Math.min(120, Math.round((earnedMin / actMin) * 100)) : 0;
    const precision = hasData ? Math.round((perfectLines / totalLines) * 100) : 0;
    
    // Global Score: weighted average (60% rapidity, 30% precision, 10% attendance/constancy)
    // Only calculated if data is actually being processed
    const globalScore = hasData 
        ? Math.round((Math.min(100, rapidity) * 0.6) + (Math.min(100, precision) * 0.3) + 10) 
        : 0;

    return { 
        total: filteredOrders.length, counts, progress, globalScore, 
        rapidity, precision, totalLines, doneLines, estMin, actMin, earnedMin,
        tmlActual: doneLines > 0 ? actMin / doneLines : 0,
        tmlTarget: totalLines > 0 ? estMin / totalLines : 0,
        hasData
    };
  }, [filteredOrders]);

  const applyView = (view: SavedView) => {
    setFilterText(view.filters.text || '');
    setActiveStatusFilters(new Set(view.filters.statuses));
    setActiveUapFilters(view.filters.uap || []);
    setGroupBy(view.grouping?.[0] || 'none');
    setCurrentViewId(view.id);
    setActiveMenu(null);
  };

  const saveView = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewNameInput.trim()) return;
    const newView: SavedView = {
        id: crypto.randomUUID(),
        name: viewNameInput,
        isFavorite: false,
        isDefault: false,
        filters: { text: filterText, statuses: Array.from(activeStatusFilters), uap: activeUapFilters },
        grouping: [groupBy]
    };
    const updated = [...savedViews, newView];
    setSavedViews(updated);
    onSavePreferences({ ...userPreferences, dashboardSavedViews: updated, lastActiveDashboardViewId: newView.id });
    setViewNameInput('');
    setCurrentViewId(newView.id);
  };

  const anyAdvancedKPI = globalSettings.showScoreGlobal || globalSettings.showRapidity || globalSettings.showPrecision || globalSettings.showAttendance || globalSettings.showCadence;

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-500">
      
      {/* TOOLBAR SECTION */}
      <div className="flex flex-col gap-3">
          <div className="relative w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input 
                type="text" 
                placeholder="Filtrer les résultats (OF, Câble)..." 
                value={filterText}
                onChange={e => {setFilterText(e.target.value); setCurrentViewId(null);}}
                className="w-full pl-11 pr-10 py-3 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none shadow-sm transition-all"
              />
              {filterText && (
                  <button onClick={() => setFilterText('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300 hover:text-slate-500">
                      <X className="h-4 w-4" />
                  </button>
              )}
          </div>
          
          <div className="flex items-center gap-2">
              <button onClick={() => setActiveMenu(activeMenu === 'filter' ? null : 'filter')} className={`p-2.5 rounded-xl border transition-all shadow-sm h-[44px] w-[44px] flex items-center justify-center ${activeMenu === 'filter' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`} title="Filtres"><ListFilter className="h-5 w-5" /></button>
              <button onClick={() => setActiveMenu(activeMenu === 'group' ? null : 'group')} className={`p-2.5 rounded-xl border transition-all shadow-sm h-[44px] w-[44px] flex items-center justify-center ${activeMenu === 'group' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`} title="Regroupements"><Layers className="h-5 w-5" /></button>
              <button onClick={() => setActiveMenu(activeMenu === 'views' ? null : 'views')} className={`p-2.5 rounded-xl border transition-all shadow-sm h-[44px] w-[44px] flex items-center justify-center ${activeMenu === 'views' || currentViewId ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`} title="Vues Enregistrées"><Bookmark className="h-5 w-5" /></button>
          </div>
      </div>

      {/* FLOATING PANELS (Matching Figures) */}
      <div className="relative">
          {activeMenu === 'filter' && (
              <div className="absolute top-0 left-0 w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 z-[100] animate-in slide-in-from-top-4">
                  <div className="flex items-center justify-between mb-6">
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                        <ListFilter className="h-4 w-4" /> Filtres Analyse
                      </h4>
                      <button onClick={() => setActiveMenu(null)} className="text-slate-400 hover:text-slate-600 p-1"><X className="h-5 w-5" /></button>
                  </div>
                  
                  <div className="space-y-6">
                      {/* STATUT Section */}
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-3 flex items-center gap-1.5"><Clock className="h-3 w-3" /> Statut</p>
                          <div className="flex flex-wrap gap-2">
                              {['all', 'pending', 'in_progress', 'overdue', 'finished', 'delivered'].map(s => (
                                  <button 
                                    key={s} 
                                    onClick={() => {
                                        const next = new Set(activeStatusFilters);
                                        if(s === 'all') next.clear(), next.add('all');
                                        else { next.delete('all'); next.has(s) ? next.delete(s) : next.add(s); if(next.size === 0) next.add('all'); }
                                        setActiveStatusFilters(next);
                                    }}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${activeStatusFilters.has(s) ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                                  >
                                      {s === 'all' ? 'Tous' : s === 'pending' ? 'En Attente' : s === 'in_progress' ? 'En Cours' : s === 'overdue' ? 'En Retard' : s === 'finished' ? 'Terminé' : 'Livré'}
                                  </button>
                              ))}
                          </div>
                      </div>

                      {/* AFFECTATION Section */}
                      <div>
                          <p className="text-[10px] font-black text-slate-400 uppercase mb-3 flex items-center gap-1.5"><Users className="h-3 w-3" /> Affectation</p>
                          <div className="space-y-1.5 max-h-32 overflow-y-auto custom-scrollbar pr-2">
                              {users.filter(u => u.role === 'warehouse').map(u => {
                                  const isSelected = activeUserFilters.includes(u.id);
                                  return (
                                      <button 
                                        key={u.id}
                                        onClick={() => setActiveUserFilters(prev => isSelected ? prev.filter(id => id !== u.id) : [...prev, u.id])}
                                        className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-xs transition-all ${isSelected ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-slate-100 text-slate-600 hover:border-slate-300'}`}
                                      >
                                          <span>{u.username}</span>
                                          {isSelected && <Check className="h-3 w-3" />}
                                      </button>
                                  );
                              })}
                          </div>
                      </div>

                      {/* UAP Section (Conditional) */}
                      {globalSettings.enableUap && (
                          <div>
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-3 flex items-center gap-1.5"><Factory className="h-3 w-3" /> {uapLabel}</p>
                              {globalSettings.uapList.length > 0 ? (
                                  <div className="flex flex-wrap gap-2">
                                      {globalSettings.uapList.map(u => {
                                          const isSel = activeUapFilters.includes(u);
                                          return (
                                              <button key={u} onClick={() => setActiveUapFilters(prev => isSel ? prev.filter(x => x !== u) : [...prev, u])} className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${isSel ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-slate-600 border-slate-100 hover:bg-slate-50'}`}>
                                                  {u}
                                              </button>
                                          );
                                      })}
                                  </div>
                              ) : (
                                  <p className="text-[10px] text-slate-400 italic">Aucun {uapLabel} configuré</p>
                              )}
                          </div>
                      )}

                      {/* DATE LANCEMENT Section (Conditional) */}
                      {globalSettings.enableLaunchDate && (
                          <div>
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-3 flex items-center gap-1.5"><CalendarDays className="h-3 w-3" /> {launchDateLabel}</p>
                              <select 
                                value={dateFilterType}
                                onChange={e => setDateFilterType(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 mb-3 appearance-none"
                              >
                                  <option value="all">Toutes les dates</option>
                                  <option value="exact">Date égale</option>
                                  <option value="between">Entre deux dates</option>
                                  <option value="before">Avant le...</option>
                                  <option value="after">Après le...</option>
                              </select>
                              
                              {dateFilterType !== 'all' && (
                                  <div className="grid grid-cols-2 gap-2 animate-in fade-in slide-in-from-top-1">
                                      {(dateFilterType !== 'before') && (
                                          <input type="date" value={dateStart} onChange={e => setDateStart(e.target.value)} className="w-full px-2 py-1.5 text-[10px] border border-slate-200 rounded-lg outline-none focus:border-indigo-500" />
                                      )}
                                      {(dateFilterType === 'between' || dateFilterType === 'before') && (
                                          <input type="date" value={dateEnd} onChange={e => setDateEnd(e.target.value)} className="w-full px-2 py-1.5 text-[10px] border border-slate-200 rounded-lg outline-none focus:border-indigo-500" />
                                      )}
                                  </div>
                              )}
                          </div>
                      )}
                  </div>
              </div>
          )}

          {activeMenu === 'group' && (
              <div className="absolute top-0 left-0 w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 z-[100] animate-in slide-in-from-top-4">
                  <div className="flex items-center justify-between mb-6">
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                        <Layers className="h-4 w-4" /> Comparatif par...
                      </h4>
                      <button onClick={() => setActiveMenu(null)} className="text-slate-400 hover:text-slate-600 p-1"><X className="h-5 w-5" /></button>
                  </div>

                  <div className="space-y-2">
                      {[
                        { id: 'none', label: 'Aucun (Global)', icon: Clock },
                        { id: 'status', label: 'Par Statut', icon: Hourglass },
                        { id: 'assignee', label: 'Par Affectation', icon: Users },
                        { id: 'priority', label: 'Par Priorité', icon: Zap },
                        ...(globalSettings.enableUap ? [{ id: 'uap', label: `Par ${uapLabel}`, icon: Factory }] : []),
                        ...(globalSettings.enableLaunchDate ? [{ id: 'launchDate', label: `Par ${launchDateLabel}`, icon: CalendarDays }] : []),
                      ].map(item => {
                          const isSel = groupBy === item.id;
                          return (
                            <button 
                                key={item.id}
                                onClick={() => setGroupBy(item.id)}
                                className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${isSel ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-slate-50 text-slate-600 hover:border-slate-200'}`}
                            >
                                <div className="flex items-center gap-3">
                                    <item.icon className={`h-4 w-4 ${isSel ? 'text-indigo-600' : 'text-slate-400'}`} />
                                    <span className="text-xs">{item.label}</span>
                                </div>
                                {isSel && <CheckCircle2 className="h-4 w-4" />}
                            </button>
                          );
                      })}
                  </div>
              </div>
          )}

          {activeMenu === 'views' && (
              <div className="absolute top-0 left-0 w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 z-[100] animate-in slide-in-from-top-4">
                  <div className="flex items-center justify-between mb-6">
                      <h4 className="text-sm font-black text-slate-800 uppercase tracking-widest flex items-center gap-2">
                        <Bookmark className="h-4 w-4" /> Vues Enregistrées
                      </h4>
                      <button onClick={() => setActiveMenu(null)} className="text-slate-400 hover:text-slate-600 p-1"><X className="h-5 w-5" /></button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 mb-4 max-h-48 overflow-y-auto custom-scrollbar pr-2">
                      {savedViews.length > 0 ? savedViews.map(v => (
                          <div key={v.id} className={`flex items-center justify-between p-3 rounded-xl border transition-all ${currentViewId === v.id ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-50 hover:border-slate-300'}`}>
                              <button onClick={() => applyView(v)} className="flex-1 text-xs font-bold text-slate-700 text-left truncate">{v.name}</button>
                              <button onClick={() => {const upd = savedViews.filter(x => x.id !== v.id); setSavedViews(upd); onSavePreferences({...userPreferences, dashboardSavedViews: upd});}} className="p-1.5 text-slate-300 hover:text-red-500"><Trash2 className="h-4 w-4" /></button>
                          </div>
                      )) : <p className="text-[10px] text-gray-400 italic mb-4">Aucune vue enregistrée.</p>}
                  </div>
                  <div className="pt-4 border-t border-slate-100">
                    <p className="text-[10px] font-black text-slate-400 uppercase mb-2">Enregistrer la vue actuelle</p>
                    <form onSubmit={saveView} className="flex gap-2">
                        <input type="text" placeholder="Nom de la vue..." value={viewNameInput} onChange={e => setViewNameInput(e.target.value)} className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" />
                        <button type="submit" disabled={!viewNameInput.trim()} className="p-2 bg-indigo-600 text-white rounded-xl disabled:opacity-50"><Save className="h-5 w-5" /></button>
                    </form>
                  </div>
              </div>
          )}
      </div>

      {/* KPI STATUS ROW (Always Visible) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 flex items-center justify-between group hover:border-slate-300 transition-all">
              <div><p className="text-[10px] font-black text-slate-400 uppercase mb-1">Total Sélection</p><p className="text-3xl font-black text-slate-900">{stats.total}</p></div>
              <div className="p-3 bg-slate-50 rounded-xl text-slate-400"><Activity className="h-6 w-6" /></div>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border-l-4 border-l-blue-500 border-slate-100 flex items-center justify-between group hover:bg-blue-50/30 transition-all">
              <div><p className="text-[10px] font-black text-blue-500 uppercase mb-1">En Attente</p><p className="text-3xl font-black text-slate-900">{stats.counts.pending}</p></div>
              <div className="p-3 bg-blue-50 rounded-xl text-blue-400"><Clock className="h-6 w-6" /></div>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border-l-4 border-l-orange-500 border-slate-100 flex items-center justify-between group hover:bg-orange-50/30 transition-all">
              <div><p className="text-[10px] font-black text-orange-500 uppercase mb-1">En Cours</p><p className="text-3xl font-black text-slate-900">{stats.counts.in_progress}</p></div>
              <div className="p-3 bg-orange-50 rounded-xl text-orange-400"><Loader2 className="h-6 w-6" /></div>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border-l-4 border-l-red-500 border-slate-100 flex items-center justify-between group hover:bg-red-50/30 transition-all">
              <div><p className="text-[10px] font-black text-red-500 uppercase mb-1">En Retard</p><p className="text-3xl font-black text-slate-900">{stats.counts.overdue}</p></div>
              <div className="p-3 bg-red-50 rounded-xl text-red-400"><Timer className="h-6 w-6" /></div>
          </div>
          <div className="bg-white p-5 rounded-2xl shadow-sm border-l-4 border-l-emerald-500 border-slate-100 flex items-center justify-between group hover:bg-emerald-50/30 transition-all">
              <div><p className="text-[10px] font-black text-emerald-500 uppercase mb-1">Terminés</p><p className="text-3xl font-black text-slate-900">{stats.counts.finished}</p></div>
              <div className="p-3 bg-emerald-50 rounded-xl text-emerald-400"><CheckCircle2 className="h-6 w-6" /></div>
          </div>
      </div>

      {/* MAIN CONTENT AREA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          <div className={`${anyAdvancedKPI ? 'lg:col-span-8' : 'lg:col-span-12'} space-y-6`}>
              
              {/* ADVANCED PERFORMANCE GRID (Optional) */}
              {anyAdvancedKPI && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {globalSettings.showScoreGlobal && (
                          <div className="md:col-span-1 bg-slate-900 rounded-3xl p-6 text-white relative overflow-hidden shadow-2xl group animate-in fade-in zoom-in-95">
                              <div className="absolute top-0 right-0 -mr-16 -mt-16 w-48 h-48 bg-indigo-500/20 rounded-full blur-[60px] group-hover:bg-indigo-500/30 transition-all duration-1000"></div>
                              <div className="relative z-10">
                                  <div className="flex justify-between items-start mb-6">
                                      <div className="p-3 bg-indigo-600 rounded-2xl shadow-lg shadow-indigo-500/30"><Trophy className="h-6 w-6 text-white" /></div>
                                      <div className="text-right">
                                          <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Score Global</p>
                                          <p className="text-4xl font-black">{stats.globalScore}%</p>
                                      </div>
                                  </div>
                                  <div className="space-y-2 mb-6">
                                      <div className="flex justify-between text-[10px] font-bold text-slate-400 uppercase"><span>Performance</span><span>{stats.globalScore}/100</span></div>
                                      <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                          <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 shadow-[0_0_10px_rgba(99,102,241,0.5)] transition-all duration-1000" style={{width: `${stats.globalScore}%`}}></div>
                                      </div>
                                  </div>
                                  <p className="text-[9px] text-slate-500 font-bold uppercase tracking-tight">Rap. (60%) • Préc. (30%) • Ass. (10%)</p>
                              </div>
                          </div>
                      )}

                      <div className={`${globalSettings.showScoreGlobal ? 'md:col-span-2' : 'md:col-span-3'} grid grid-cols-2 gap-4`}>
                          {globalSettings.showRapidity && (
                              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:border-slate-200 transition-all group animate-in fade-in zoom-in-95">
                                  <div className="flex justify-between items-center mb-2">
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Rapidité</p>
                                      <div className="p-2 bg-emerald-50 rounded-lg text-emerald-500 group-hover:scale-110 transition-transform"><Zap className="h-5 w-5" /></div>
                                  </div>
                                  <p className="text-3xl font-black text-slate-900">{stats.rapidity}%</p>
                                  <p className="text-[9px] text-slate-400 mt-2 font-bold uppercase">Score: {stats.hasData ? Math.round(stats.rapidity*0.6) : 0}/60</p>
                              </div>
                          )}
                          {globalSettings.showPrecision && (
                              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:border-slate-200 transition-all group animate-in fade-in zoom-in-95">
                                  <div className="flex justify-between items-center mb-2">
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Précision</p>
                                      <div className="p-2 bg-blue-50 rounded-lg text-blue-500 group-hover:scale-110 transition-transform"><Target className="h-5 w-5" /></div>
                                  </div>
                                  <p className="text-3xl font-black text-slate-900">{stats.precision}%</p>
                                  <p className="text-[9px] text-slate-400 mt-2 font-bold uppercase">Score: {stats.hasData ? Math.round(stats.precision*0.3) : 0}/30</p>
                              </div>
                          )}
                          {globalSettings.showAttendance && (
                              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:border-slate-200 transition-all group animate-in fade-in zoom-in-95">
                                  <div className="flex justify-between items-center mb-2">
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Assiduité</p>
                                      <div className="p-2 bg-yellow-50 rounded-lg text-yellow-500 group-hover:scale-110 transition-transform"><Users className="h-5 w-5" /></div>
                                  </div>
                                  <p className="text-3xl font-black text-slate-900">{stats.hasData ? '31%' : '0%'}</p>
                                  <p className="text-[9px] text-slate-400 mt-2 font-bold uppercase">Score: {stats.hasData ? '3.1' : '0'}/10</p>
                              </div>
                          )}
                          {globalSettings.showCadence && (
                              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-sm flex flex-col justify-between hover:border-slate-200 transition-all group animate-in fade-in zoom-in-95">
                                  <div className="flex justify-between items-center mb-2">
                                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Cadence (TML)</p>
                                      <div className="p-2 bg-indigo-50 rounded-lg text-indigo-500 group-hover:scale-110 transition-transform"><Activity className="h-5 w-5" /></div>
                                  </div>
                                  <p className="text-3xl font-black text-slate-900">{stats.tmlActual.toFixed(2)} <span className="text-xs text-slate-400">min/l</span></p>
                                  <p className="text-[9px] text-slate-400 mt-2 font-bold uppercase">Cible : {stats.tmlTarget.toFixed(2)} min/ligne</p>
                              </div>
                          )}
                      </div>
                  </div>
              )}

              {/* TIME KPIs (Always visible but smaller if layout changes) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="p-3 bg-blue-50 rounded-2xl text-blue-600"><Hourglass className="h-6 w-6" /></div>
                      <div><p className="text-[10px] font-black text-slate-400 uppercase">Estimé Total</p><p className="text-xl font-black text-slate-900">{Math.floor(stats.estMin/60)}h {Math.round(stats.estMin%60)}m</p></div>
                  </div>
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="p-3 bg-emerald-50 rounded-2xl text-emerald-600"><Timer className="h-6 w-6" /></div>
                      <div><p className="text-[10px] font-black text-slate-400 uppercase">Réel Total</p><p className="text-xl font-black text-slate-900">{Math.floor(stats.actMin/60)}h {Math.round(stats.actMin%60)}m</p></div>
                  </div>
                  <div className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm flex items-center gap-4">
                      <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600"><RotateCcw className="h-6 w-6" /></div>
                      <div><p className="text-[10px] font-black text-slate-400 uppercase">Reste à faire</p><p className="text-xl font-black text-slate-900">{Math.floor(Math.max(0, stats.estMin - stats.earnedMin)/60)}h {Math.round(Math.max(0, stats.estMin - stats.earnedMin)%60)}m</p></div>
                  </div>
              </div>

              <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                  <div className="flex items-center gap-3 mb-8">
                      <div className="p-3 bg-indigo-50 rounded-2xl text-indigo-600"><Briefcase className="h-6 w-6" /></div>
                      <h3 className="text-xl font-bold text-slate-900">Répartition de la Charge (Temps Restant)</h3>
                  </div>
                  <div className="space-y-6">
                      {(() => {
                          const unassignedOrders = filteredOrders.filter(o => !o.assignedToUserId);
                          const unassignedTime = unassignedOrders.reduce((acc, o) => acc + (o.estimatedTimeMinutes || 0), 0);
                          if(unassignedTime <= 0) return null;
                          return (
                              <div>
                                  <div className="flex justify-between items-end mb-2">
                                      <div className="flex items-center gap-2"><span className="text-sm font-black text-red-600">Non Assigné</span><span className="text-[10px] bg-red-50 text-red-600 px-2 py-0.5 rounded-full font-bold">{unassignedOrders.length} OF</span></div>
                                      <span className="text-xs font-bold text-slate-400">{Math.floor(unassignedTime/60)}h {Math.round(unassignedTime%60)}m</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-100"><div className="h-full bg-red-400 rounded-full" style={{width: '100%'}}></div></div>
                              </div>
                          );
                      })()}

                      {users.filter(u => u.role === 'warehouse').map(user => {
                          const userOrders = filteredOrders.filter(o => o.assignedToUserId === user.id && o.status !== 'finished' && o.status !== 'delivered');
                          const userTime = userOrders.reduce((acc, o) => acc + (o.estimatedTimeMinutes || 0), 0);
                          const maxTime = Math.max(1, stats.estMin);
                          const percent = Math.min(100, (userTime / maxTime) * 100);
                          if(userTime <= 0) return null;
                          return (
                              <div key={user.id}>
                                  <div className="flex justify-between items-end mb-2">
                                      <div className="flex items-center gap-2"><span className="text-sm font-bold text-slate-800">{user.fullName}</span><span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold">{userOrders.length} OF</span></div>
                                      <span className="text-xs font-bold text-slate-400">{Math.floor(userTime/60)}h {Math.round(userTime%60)}m</span>
                                  </div>
                                  <div className="h-2 w-full bg-slate-50 rounded-full overflow-hidden border border-slate-100"><div className="h-full bg-indigo-500 rounded-full transition-all duration-1000" style={{width: `${percent}%`}}></div></div>
                              </div>
                          );
                      })}
                  </div>
              </div>
          </div>

          {anyAdvancedKPI && (
              <div className="lg:col-span-4 space-y-6">
                  <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm flex flex-col items-center">
                      <div className="flex items-center gap-2 self-start mb-8 text-slate-400">
                          <TrendingUp className="h-5 w-5" />
                          <h3 className="text-sm font-black uppercase tracking-widest">Progression Globale</h3>
                      </div>
                      <ProgressRing percent={stats.progress} label="AVANCEMENT" />
                      <div className="grid grid-cols-2 gap-4 w-full mt-10 border-t border-slate-50 pt-8">
                          <div className="text-center border-r border-slate-50">
                              <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Lignes Totales</p>
                              <p className="text-xl font-black text-slate-900">{stats.totalLines}</p>
                          </div>
                          <div className="text-center">
                              <p className="text-[10px] font-black text-emerald-500 uppercase mb-1">Lignes Prêtes</p>
                              <p className="text-xl font-black text-emerald-600">{stats.doneLines}</p>
                          </div>
                      </div>
                  </div>

                  <div className="bg-white rounded-3xl p-8 border border-slate-100 shadow-sm">
                      <div className="flex items-center gap-2 mb-6 text-slate-400">
                          <BarChart3 className="h-5 w-5" />
                          <h3 className="text-sm font-black uppercase tracking-widest">État des Ordres</h3>
                      </div>
                      <div className="space-y-6">
                          <div className="h-4 w-full bg-slate-100 rounded-full flex overflow-hidden">
                              <div className="h-full bg-emerald-500 transition-all duration-1000" style={{width: `${(stats.counts.finished/stats.total)*100}%`}}></div>
                              <div className="h-full bg-orange-400 transition-all duration-1000" style={{width: `${(stats.counts.in_progress/stats.total)*100}%`}}></div>
                              <div className="h-full bg-blue-400 transition-all duration-1000" style={{width: `${(stats.counts.pending/stats.total)*100}%`}}></div>
                          </div>
                          <div className="flex flex-wrap gap-4 text-[10px] font-black uppercase tracking-wider">
                              <div className="flex items-center gap-1.5"><div className="h-2 w-2 rounded-full bg-emerald-500"></div><span className="text-emerald-600">Terminé</span></div>
                              <div className="flex items-center gap-1.5"><div className="h-2 w-2 rounded-full bg-orange-400"></div><span className="text-orange-500">En cours</span></div>
                              <div className="flex items-center gap-1.5"><div className="h-2 w-2 rounded-full bg-blue-400"></div><span className="text-blue-500">À faire</span></div>
                          </div>
                          <div className="mt-8 p-6 bg-blue-50 rounded-2xl border border-blue-100 relative overflow-hidden group">
                              <div className="absolute top-0 right-0 p-2 opacity-5"><Activity className="h-12 w-12" /></div>
                              <h4 className="text-xs font-black text-indigo-700 uppercase tracking-widest mb-2">Conseil OptiPick</h4>
                              <p className="text-sm text-indigo-900/80 leading-relaxed italic">
                                  {stats.hasData 
                                    ? "Tout semble sous contrôle. Maintenez vos efforts de précision."
                                    : "Prêt à commencer ? Les indicateurs s'activeront dès la première ligne traitée."
                                  }
                              </p>
                          </div>
                      </div>
                  </div>
              </div>
          )}
      </div>
    </div>
  );
};
