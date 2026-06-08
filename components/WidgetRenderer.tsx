import React, { useMemo } from 'react';
import { SessionMetadata, WidgetConfig } from '../types';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { useAuth } from '../AuthContext';
import { AlertCircle, Activity } from 'lucide-react';

interface WidgetRendererProps {
    widget: WidgetConfig;
    sessions: SessionMetadata[];
}

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

export const WidgetRenderer: React.FC<WidgetRendererProps> = ({ widget, sessions }) => {
    const { systemConfig } = useAuth();
    
    // Grouping and aggregating logic
    const data = useMemo(() => {
        let aggregated: Record<string, number> = {};

        sessions.forEach(session => {
            const items = session.items || [];
            // Determine grouping key
            let key = 'Tous';
            if (widget.dimension === 'date') {
                key = session.date ? new Date(session.date).toLocaleDateString() : 'Sans date';
            } else if (widget.dimension === 'supplier') {
                key = session.thirdParty || 'Inconnu';
            } else if (widget.dimension === 'user') {
                key = session.assignedTo || 'Non assigné';
            } else if (widget.dimension === 'category') {
                // Approximate category if not explicitly in session
                key = 'Standard';
            }

            // Init key
            if (!aggregated[key]) aggregated[key] = 0;

            // Determine metric value to aggregate
            if (widget.metric === 'sessions') {
                aggregated[key] += 1;
            } else if (widget.metric === 'quantity') {
                aggregated[key] += items.reduce((sum, item) => sum + item.scannedQty, 0);
            } else if (widget.metric === 'anomalies') {
                aggregated[key] += items.filter(item => item.scannedQty !== item.expectedQty).length;
            } else if (widget.metric === 'lines') {
                aggregated[key] += items.length;
            } else {
                // Must be a custom KPI ID
                const customKpi = systemConfig.customKpis?.find(k => k.id === widget.metric);
                if (customKpi) {
                    // Try to calculate formula for this specific session
                    // Note: This is an approximation since global formulas might need total context.
                    // For a simpler implementation, we'll assign 1 for now if it requires complex evaluation at grouped level,
                    // or evaluate simple variable replacements.
                    let Quantite_Packing_List = items.reduce((sum, i) => sum + i.expectedQty, 0);
                    let Quantite_Recue = items.reduce((sum, i) => sum + i.scannedQty, 0);
                    let Total_Lignes = items.length;
                    let Lignes_Traitees = items.filter(i => i.scannedQty > 0).length;
                    
                    let testFormula = customKpi.formula
                        .replace(/Quantite_Packing_List/g, String(Quantite_Packing_List))
                        .replace(/Quantite_Recue/g, String(Quantite_Recue))
                        .replace(/Total_Lignes/g, String(Total_Lignes))
                        .replace(/Lignes_Traitees/g, String(Lignes_Traitees))
                        // Any remaining variables will probably break, fallback to 0
                    
                    try {
                        const fn = new Function(`return ${testFormula.replace(/[a-zA-Z_]+/g, '0')}`);
                        aggregated[key] += fn() || 0;
                    } catch {
                        aggregated[key] += 0;
                    }
                }
            }
        });

        // Convert to array
        let chartData = Object.entries(aggregated).map(([name, value]) => ({ name, value }));

        // Sorting
        chartData.sort((a, b) => {
            let valA = widget.sortBy === 'value' ? a.value : a.name;
            let valB = widget.sortBy === 'value' ? b.value : b.name;
            if (valA < valB) return widget.sortOrder === 'asc' ? -1 : 1;
            if (valA > valB) return widget.sortOrder === 'asc' ? 1 : -1;
            return 0;
        });

        // Limiting
        if (widget.limit && widget.limit > 0) {
            chartData = chartData.slice(0, widget.limit);
        }

        return chartData;
    }, [sessions, widget, systemConfig.customKpis]);


    // Return specific rendering based on chart type
    if (widget.chartType === 'scorecard') {
        const total = data.reduce((sum, item) => sum + item.value, 0);
        return (
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col h-full justify-center text-center">
                <h3 className="text-sm font-bold text-slate-500 mb-2">{widget.title}</h3>
                <div className="text-4xl font-black text-indigo-600">{total.toLocaleString()}</div>
            </div>
        );
    }

    return (
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 flex flex-col h-[350px]">
            <h3 className="text-sm font-bold text-slate-800 mb-6">{widget.title}</h3>
            <div className="flex-1 w-full relative">
                {data.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%" minHeight={250}>
                        {widget.chartType === 'bar' ? (
                            <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                <XAxis dataKey="name" tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} />
                                <YAxis tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} />
                                <RechartsTooltip cursor={{fill: 'transparent'}} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                <Bar dataKey="value" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={40} />
                            </BarChart>
                        ) : widget.chartType === 'line' ? (
                            <LineChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                <XAxis dataKey="name" tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} />
                                <YAxis tick={{fill: '#64748b', fontSize: 10}} axisLine={false} tickLine={false} />
                                <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                <Line type="monotone" dataKey="value" stroke="#6366f1" strokeWidth={3} dot={{r: 4, strokeWidth: 2}} activeDot={{r: 6}} />
                            </LineChart>
                        ) : (
                            // Pie chart
                            <div className="h-full w-full flex flex-col">
                                <ResponsiveContainer width="100%" height="90%" minHeight={200}>
                                    <PieChart>
                                        <Pie
                                            data={data}
                                            innerRadius={60}
                                            outerRadius={90}
                                            paddingAngle={2}
                                            dataKey="value"
                                            stroke="white"
                                            strokeWidth={2}
                                        >
                                            {data.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <RechartsTooltip contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }} />
                                    </PieChart>
                                </ResponsiveContainer>
                                <div className="flex flex-wrap items-center justify-center gap-2 mt-2 h-[10%]">
                                    {data.slice(0, 5).map((entry, index) => (
                                        <div key={`legend-${index}`} className="flex items-center gap-1 text-[10px] text-slate-500">
                                            <div className="w-2 h-2 rounded-sm" style={{backgroundColor: COLORS[index % COLORS.length]}}></div>
                                            <span className="truncate max-w-[80px]">{entry.name}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </ResponsiveContainer>
                ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                        <Activity size={48} className="mb-2 opacity-20" />
                        <span className="text-sm">Aucune donnée disponible</span>
                    </div>
                )}
            </div>
        </div>
    );
};
