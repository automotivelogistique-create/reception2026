import React, { useMemo, useState, useEffect } from 'react';
import { Package, TrendingUp, Clock, AlertCircle, Filter, Activity, LayoutDashboard } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { SessionMetadata } from '../types';
import { useAuth } from '../AuthContext';
import { WidgetRenderer } from './WidgetRenderer';
import { QualityAdminPanel } from './QualityAdminPanel';
import { api } from '../services/api';

interface MainDashboardProps {
    sessions: SessionMetadata[];
}

export const MainDashboard: React.FC<MainDashboardProps> = ({ sessions }) => {
    const { systemConfig, hasRight } = useAuth();
    const [periodFilter, setPeriodFilter] = useState<string>('ALL');
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
    const [dashboardData, setDashboardData] = useState<any>(null);

    if (!hasRight('view_dashboard')) {
      return null;
    }

    // Fetch real dashboard data from API
    const fetchDashboard = async () => {
      try {
        const stats = await api.dashboard.stats();
        setDashboardData(stats);
      } catch (err) {
        console.error('Failed to fetch dashboard stats:', err);
      }
    };

    useEffect(() => {
      fetchDashboard();
    }, []);

    // Poll dashboard every 15s
    useEffect(() => {
      const interval = setInterval(fetchDashboard, 15000);
      return () => clearInterval(interval);
    }, []);

    const sessionsList = useMemo(() => {
      if (dashboardData?.sessions_summary) {
        return dashboardData.sessions_summary.map((s: any) => ({ ...s, items: [], scannedItems: [] }));
      }
      return sessions.map(s => ({
        id: s.id,
        reference: s.reference,
        third_party: s.thirdParty,
        status: s.status,
        type: s.mode,
        created_at: s.date,
        total_expected_qty: s.totalExpectedQty || 0,
        total_scanned_qty: s.totalScannedQty || 0,
        anomaly_count: s.anomalyCount || 0,
      }));
    }, [dashboardData, sessions]);

    const filteredSessions = useMemo(() => {
        let filtered = sessionsList;

        // Apply supplier filter
        if (supplierFilter !== 'ALL') {
            filtered = filtered.filter((s: any) => s.third_party === supplierFilter);
        }

        // Apply period filter
        if (periodFilter !== 'ALL') {
            const now = new Date();
            filtered = filtered.filter((s: any) => {
                if (!s.created_at) return false;
                const sessionDate = new Date(s.created_at);
                if (periodFilter === 'TODAY') {
                    return sessionDate.toDateString() === now.toDateString();
                } else if (periodFilter === 'THIS_WEEK') {
                    const firstDayOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
                    return sessionDate >= firstDayOfWeek;
                } else if (periodFilter === 'THIS_MONTH') {
                    return sessionDate.getMonth() === now.getMonth() && sessionDate.getFullYear() === now.getFullYear();
                } else if (periodFilter === 'CUSTOM') {
                    if (startDate && sessionDate < new Date(startDate)) return false;
                    if (endDate && sessionDate > new Date(endDate)) return false;
                    return true;
                }
                return true;
            });
        }

        return filtered;
    }, [sessionsList, periodFilter, supplierFilter, startDate, endDate]);

    const suppliers = useMemo(() => {
        const uniqueSuppliers = new Set(sessionsList.map((s: any) => s.third_party).filter(Boolean));
        return Array.from(uniqueSuppliers).sort();
    }, [sessionsList]);

    const metrics = useMemo(() => {
        const totalReceived = filteredSessions.filter((s: any) => s.status === 'COMPLETED').length;

        const fullOTIFSessions = filteredSessions.filter((s: any) => s.status === 'COMPLETED' && s.total_scanned_qty >= s.total_expected_qty).length;
        const otifPercent = totalReceived > 0 ? ((fullOTIFSessions / totalReceived) * 100).toFixed(1) : '0.0';

        const pending = filteredSessions.filter((s: any) => s.status === 'IN_PROGRESS' || s.status === 'DRAFT').length;

        let backlogValue = 0;
        filteredSessions.forEach((s: any) => {
            if (s.total_expected_qty > s.total_scanned_qty) {
                backlogValue += (s.total_expected_qty - s.total_scanned_qty);
            }
        });

        const completed = filteredSessions.filter((s: any) => s.status === 'COMPLETED').length;
        const inProgress = filteredSessions.filter((s: any) => s.status === 'IN_PROGRESS').length;
        const draft = filteredSessions.filter((s: any) => s.status === 'DRAFT').length;
        const blocked = filteredSessions.filter((s: any) => s.status === 'BLOCKED').length;

        const pieData = [
            { name: 'Clôturée', value: completed, color: '#10b981' },
            { name: 'En Cours', value: inProgress, color: '#3b82f6' },
            { name: 'En Attente', value: draft, color: '#f59e0b' },
            { name: 'Bloqué/Reliquat', value: blocked, color: '#f97316' },
        ].filter((d: any) => d.value > 0);

        if (pieData.length === 0) {
            pieData.push({ name: 'Aucune donnée', value: 1, color: '#e2e8f0' });
        }

        const supplierStats = filteredSessions.reduce((acc: any, session: any) => {
            if (!acc[session.third_party]) {
                acc[session.third_party] = { total: 0, full: 0 };
            }
            if (session.status === 'COMPLETED' || session.status === 'IN_PROGRESS') {
                acc[session.third_party].total += 1;
                if (session.status === 'COMPLETED' && session.total_scanned_qty >= session.total_expected_qty) {
                    acc[session.third_party].full += 1;
                }
            }
            return acc;
        }, {});

        const barData = Object.keys(supplierStats).map((name: string) => {
            const stat = supplierStats[name];
            return {
                name,
                value: stat.total > 0 ? Math.round((stat.full / stat.total) * 100) : 0
            };
        }).filter((d: any) => d.value > 0).slice(0, 5);

        let Quantite_Packing_List = 0;
        let Quantite_Recue = 0;
        let Quantite_Manquante = 0;
        let Quantite_En_Plus = 0;
        let Total_Lignes = 0;
        let Lignes_Conformes = 0;
        let Lignes_Ecart = 0;
        let Lignes_Traitees = 0;
        let Articles_Conformes = 0;
        let totalAnomalies = 0;

        filteredSessions.forEach((s: any) => {
            Total_Lignes += 1;
            Quantite_Packing_List += s.total_expected_qty || 0;
            Quantite_Recue += s.total_scanned_qty || 0;
            if ((s.total_scanned_qty || 0) > 0) Lignes_Traitees += 1;
            if ((s.total_scanned_qty || 0) < (s.total_expected_qty || 0)) {
                Quantite_Manquante += (s.total_expected_qty - s.total_scanned_qty);
                Lignes_Ecart += 1;
                totalAnomalies += s.anomaly_count || 0;
            } else if ((s.total_scanned_qty || 0) > (s.total_expected_qty || 0)) {
                Quantite_En_Plus += (s.total_scanned_qty - s.total_expected_qty);
                Lignes_Ecart += 1;
                totalAnomalies += s.anomaly_count || 0;
            } else {
                Lignes_Conformes += 1;
                Articles_Conformes += s.total_scanned_qty || 0;
            }
        });

        const variables = {
            Receptions_Completes: fullOTIFSessions,
            Total_Receptions: totalReceived,
            Delai_Moyen: 15,
            Cout_Transport: 100,
            Articles_Conformes,
            Anomalies: totalAnomalies,
            Quantite_Packing_List,
            Quantite_Recue,
            Quantite_Manquante,
            Quantite_En_Plus,
            Total_Lignes,
            Lignes_Conformes,
            Lignes_Ecart,
            Lignes_Traitees
        };

        const customKpisComputed = (systemConfig.customKpis || [])
            .filter(kpi => kpi.isVisible)
            .map(kpi => {
                let testFormula = kpi.formula;
                for (const [key, value] of Object.entries(variables)) {
                   testFormula = testFormula.replace(new RegExp(`\\b${key}\\b`, 'g'), String(value));
                }
                try {
                    const fn = new Function(`return ${testFormula}`);
                    const result = fn();
                    return { ...kpi, result };
                } catch(e) {
                    return { ...kpi, result: 0 };
                }
            });

        return {
            totalReceived,
            otifPercent,
            pending,
            backlogValue,
            pieData,
            barData,
            customKpisComputed
        };
    }, [filteredSessions, systemConfig.customKpis]);

    return (
        <div className="p-6 mb-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800">Tableau de Bord Principal</h2>
                    <p className="text-slate-500">Vue d'ensemble des KPI et analytiques de réception</p>
                </div>
                
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-sm">
                        <Filter size={16} className="text-slate-400" />
                        <select 
                            className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer"
                            value={periodFilter}
                            onChange={(e) => setPeriodFilter(e.target.value)}
                        >
                            <option value="ALL">Toute la période</option>
                            <option value="TODAY">Aujourd'hui</option>
                            <option value="THIS_WEEK">Cette Semaine</option>
                            <option value="THIS_MONTH">Ce Mois-ci</option>
                            <option value="CUSTOM">Période personnalisée</option>
                        </select>
                    </div>

                    {periodFilter === 'CUSTOM' && (
                        <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-sm">
                            <input 
                                type="date" 
                                className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                            />
                            <span className="text-slate-400 text-sm">au</span>
                            <input 
                                type="date" 
                                className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                            />
                        </div>
                    )}

                    <div className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 shadow-sm">
                        <Package size={16} className="text-slate-400" />
                        <select 
                            className="bg-transparent text-sm font-bold text-slate-700 outline-none cursor-pointer max-w-[150px]"
                            value={supplierFilter}
                            onChange={(e) => setSupplierFilter(e.target.value)}
                        >
                            <option value="ALL">Tous les fournisseurs</option>
                            {suppliers.map(supplier => (
                                <option key={supplier} value={supplier}>{supplier}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-5 p-6 flex flex-col pt-6">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-500">Total Received</span>
                        <div className="bg-emerald-500 flex items-center justify-center w-10 h-10 rounded-lg text-white">
                            <Package size={20} />
                        </div>
                    </div>
                    <div className="text-3xl font-black text-slate-800 mb-1">{metrics.totalReceived}</div>
                    <div className="text-xs font-bold text-slate-400">Sessions clôturées</div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-500">Supplier OTIF %</span>
                        <div className="bg-blue-500 flex items-center justify-center w-10 h-10 rounded-lg text-white">
                            <TrendingUp size={20} />
                        </div>
                    </div>
                    <div className="text-3xl font-black text-slate-800 mb-1">{metrics.otifPercent}%</div>
                    <div className="text-xs font-bold text-slate-400">Taux de service global</div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-500">Pending Receptions</span>
                        <div className="bg-amber-500 flex items-center justify-center w-10 h-10 rounded-lg text-white">
                            <Clock size={20} />
                        </div>
                    </div>
                    <div className="text-3xl font-black text-slate-800 mb-1">{metrics.pending}</div>
                    <div className="text-xs font-bold text-slate-400">Sessions en attente/cours</div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col">
                    <div className="flex justify-between items-start mb-2">
                        <span className="text-xs font-bold text-slate-500">Total Reliquat</span>
                        <div className="bg-orange-600 flex items-center justify-center w-10 h-10 rounded-lg text-white">
                            <AlertCircle size={20} />
                        </div>
                    </div>
                    <div className="text-3xl font-black text-slate-800 mb-1">{metrics.backlogValue}</div>
                    <div className="text-xs font-bold text-slate-400">Articles manquants cumulés</div>
                </div>
            </div>

            {/* Custom KPI Cards */}
            {metrics.customKpisComputed.length > 0 && (
                <div className="mb-6">
                    <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                        <Activity size={16} className="text-indigo-500" /> Indicateurs Personnalisés
                    </h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {metrics.customKpisComputed.map(kpi => {
                            let displayValue = String(typeof kpi.result === 'number' ? kpi.result.toFixed(2).replace(/\.00$/, '') : kpi.result);
                            if (kpi.type === 'Pourcentage') displayValue += '%';
                            if (kpi.type === 'Monetaire') displayValue += ' €';
                            return (
                                <div key={kpi.id} className="bg-indigo-50/50 rounded-xl border border-indigo-100 p-4">
                                    <div className="text-[10px] font-bold text-indigo-500 uppercase tracking-wider mb-1 line-clamp-1" title={kpi.name}>{kpi.name}</div>
                                    <div className="text-2xl font-black text-slate-800">{displayValue}</div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Charts (Dynamic Widgets) */}
            <div className="mb-6">
                <div className="flex items-center gap-2 mb-4">
                    <LayoutDashboard size={18} className="text-slate-600" />
                    <h3 className="text-lg font-bold text-slate-800">Graphiques (KPIs)</h3>
                </div>
                
                {(!systemConfig.widgets || systemConfig.widgets.length === 0) ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Bar Chart (Fallback) */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col" style={{ minHeight: '350px' }}>
                            <h3 className="text-sm font-bold text-slate-800 mb-6">OTIF % par Fournisseur</h3>
                            <div className="flex-1 w-full relative" style={{ minHeight: '250px' }}>
                                {metrics.barData.length > 0 ? (
                                    <ResponsiveContainer width="100%" height="100%" minHeight={250}>
                                        <BarChart data={metrics.barData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                            <XAxis dataKey="name" tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} />
                                            <YAxis tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} domain={[0, 100]} />
                                            <RechartsTooltip cursor={{fill: 'transparent'}} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                            <Bar dataKey="value" fill="#10b981" radius={[4, 4, 0, 0]} barSize={40} />
                                        </BarChart>
                                    </ResponsiveContainer>
                                ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400" style={{ minHeight: '250px' }}>
                                        <TrendingUp size={48} className="mb-2 opacity-20" />
                                        <span className="text-sm">Pas assez de données valides</span>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Donut Chart (Fallback) */}
                        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col" style={{ minHeight: '350px' }}>
                            <h3 className="text-sm font-bold text-slate-800 mb-6">Répartition des Sessions</h3>
                            <div className="flex-1 w-full relative flex items-center justify-center" style={{ minHeight: '250px' }}>
                                <ResponsiveContainer width="100%" height="100%" minHeight={250}>
                                    <PieChart>
                                        <Pie
                                            data={metrics.pieData}
                                            innerRadius={70}
                                            outerRadius={100}
                                            paddingAngle={2}
                                            dataKey="value"
                                            stroke="white"
                                            strokeWidth={2}
                                        >
                                            {metrics.pieData.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.color} />
                                            ))}
                                        </Pie>
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                            {/* Custom Legend */}
                            <div className="flex flex-wrap items-center justify-center gap-4 mt-2">
                                 {metrics.pieData.map((entry, index) => (
                                    <div key={`legend-${index}`} className="flex items-center gap-1.5 text-xs text-slate-500">
                                        <div className="w-3 h-3 rounded-sm" style={{backgroundColor: entry.color}}></div>
                                        <span>{entry.name} ({entry.value})</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                        {systemConfig.widgets.map((widget) => (
                            <WidgetRenderer key={widget.id} widget={widget} sessions={filteredSessions} />
                        ))}
                    </div>
                )}
            </div>

            {/* Quality Admin Panel (Liste Rouge) */}
            {hasRight('manage_quality_red_list') && (
                <QualityAdminPanel />
            )}
        </div>
    );
};
