import React, { useState, useMemo } from 'react';
import { WidgetConfig } from '../types';
import { BarChart, LineChart, PieChart, LayoutTemplate, Plus, Save, Trash2, Edit } from 'lucide-react';
import { useAuth } from '../AuthContext';

export const WidgetBuilder: React.FC = () => {
    const { systemConfig, setSystemConfig } = useAuth();
    const [widgets, setWidgets] = useState<WidgetConfig[]>(systemConfig.widgets || []);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState<Partial<WidgetConfig>>({
        dimension: 'date',
        metric: 'quantity',
        chartType: 'bar',
        sortOrder: 'desc',
        sortBy: 'value',
        limit: 10
    });

    const handleSave = () => {
        if (!formData.title || !formData.dimension || !formData.metric || !formData.chartType) return;
        
        let newWidgets;
        if (editingId) {
            newWidgets = widgets.map(w => w.id === editingId ? { ...w, ...formData } as WidgetConfig : w);
        } else {
            newWidgets = [...widgets, { ...formData, id: Date.now().toString() } as WidgetConfig];
        }
        
        setWidgets(newWidgets);
        setSystemConfig({ ...systemConfig, widgets: newWidgets });
        setShowForm(false);
        setEditingId(null);
        setFormData({ dimension: 'date', metric: 'quantity', chartType: 'bar', sortOrder: 'desc', sortBy: 'value', limit: 10 });
    };

    const handleEdit = (widget: WidgetConfig) => {
        setFormData(widget);
        setEditingId(widget.id);
        setShowForm(true);
    };

    const handleDelete = (id: string) => {
        const newWidgets = widgets.filter(w => w.id !== id);
        setWidgets(newWidgets);
        setSystemConfig({ ...systemConfig, widgets: newWidgets });
    };

    // Chart suggestion logic based on dimension
    const recommendedCharts = useMemo(() => {
        const charts = [
            { id: 'bar', icon: BarChart, label: 'Barres', disabled: false },
            { id: 'line', icon: LineChart, label: 'Courbes', disabled: formData.dimension !== 'date' },
            { id: 'pie', icon: PieChart, label: 'Secteurs', disabled: formData.dimension === 'date' },
            { id: 'scorecard', icon: LayoutTemplate, label: 'Scorecard', disabled: formData.dimension !== 'global' }
        ];
        return charts;
    }, [formData.dimension]);

    return (
        <div className="mt-8 bg-white rounded-xl shadow-lg border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
                <div className="flex items-center gap-2">
                    <LayoutTemplate className="w-5 h-5 text-indigo-600" />
                    <h2 className="text-lg font-bold text-slate-800">Éditeur de Widgets (Tableau de bord)</h2>
                </div>
                <button onClick={() => { setEditingId(null); setFormData({ dimension: 'date', metric: 'quantity', chartType: 'bar', sortOrder: 'desc', sortBy: 'value', limit: 10 }); setShowForm(true); }} className="flex items-center gap-1.5 text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 px-4 py-2 rounded-lg transition-colors shadow-sm">
                    <Plus size={16} /> Créer un Widget
                </button>
            </div>

            <div className="p-6">
                {showForm && (
                    <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-6 mb-8">
                        <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                            {editingId ? <Edit size={16} className="text-indigo-600" /> : <Plus size={16} className="text-indigo-600" />}
                            {editingId ? 'Modifier le Widget' : 'Configurer un Nouveau Widget'}
                        </h3>
                        
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                            {/* Section 1: Données */}
                            <div className="space-y-4">
                                <h4 className="text-sm font-bold text-slate-700 border-b pb-2">1. Données (Source)</h4>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Titre du widget</label>
                                    <input type="text" value={formData.title || ''} onChange={e => setFormData({...formData, title: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none" placeholder="Ex: Évolution des anomalies" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Dimension (Axe X)</label>
                                    <select value={formData.dimension || 'date'} onChange={e => {
                                        const dim = e.target.value;
                                        setFormData(prev => ({
                                            ...prev, 
                                            dimension: dim, 
                                            // Auto-switch chart type if incompatible
                                            chartType: dim === 'global' ? 'scorecard' : (dim === 'date' && prev.chartType === 'pie' ? 'line' : prev.chartType)
                                        }));
                                    }} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none bg-white">
                                        <option value="date">Date</option>
                                        <option value="supplier">Fournisseur</option>
                                        <option value="category">Catégorie</option>
                                        <option value="user">Utilisateur</option>
                                        <option value="global">Global (Pas d'axe X)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Métrique (Axe Y)</label>
                                    <select value={formData.metric || 'quantity'} onChange={e => setFormData({...formData, metric: e.target.value})} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none bg-white">
                                        <optgroup label="Métriques natives">
                                            <option value="sessions">Nombre de sessions</option>
                                            <option value="quantity">Quantité reçue</option>
                                            <option value="anomalies">Anomalies</option>
                                            <option value="lines">Lignes traitées</option>
                                        </optgroup>
                                        {(systemConfig.customKpis || []).length > 0 && (
                                            <optgroup label="KPIs calculés (Formula Builder)">
                                                {(systemConfig.customKpis || []).map(k => (
                                                    <option key={k.id} value={k.id}>{k.name}</option>
                                                ))}
                                            </optgroup>
                                        )}
                                    </select>
                                </div>
                            </div>

                            {/* Section 2: Présentation */}
                            <div className="space-y-4">
                                <h4 className="text-sm font-bold text-slate-700 border-b pb-2">2. Présentation (Graphique)</h4>
                                <div className="grid grid-cols-2 gap-3">
                                    {recommendedCharts.map(chart => (
                                        <button
                                            key={chart.id}
                                            onClick={() => setFormData({...formData, chartType: chart.id as any})}
                                            disabled={chart.disabled}
                                            className={`flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all ${chart.disabled ? 'opacity-40 cursor-not-allowed bg-slate-50 border-slate-100' : formData.chartType === chart.id ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-sm' : 'bg-white border-slate-200 hover:border-indigo-300 text-slate-600'}`}
                                        >
                                            <chart.icon size={24} className="mb-2" />
                                            <span className="text-xs font-bold">{chart.label}</span>
                                        </button>
                                    ))}
                                </div>
                                {formData.dimension === 'date' && formData.chartType === 'pie' && (
                                    <p className="text-xs text-rose-500 font-medium">Les secteurs (Pie) ne sont pas recommandés pour les séries temporelles.</p>
                                )}
                            </div>

                            {/* Section 3: Options avancées */}
                            <div className="space-y-4">
                                <h4 className="text-sm font-bold text-slate-700 border-b pb-2">3. Options avancées</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Trié par</label>
                                        <select value={formData.sortBy || 'value'} onChange={e => setFormData({...formData, sortBy: e.target.value as any})} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none bg-white">
                                            <option value="value">Valeur (Métrique)</option>
                                            <option value="dimension">Nom (Dimension)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Ordre de tri</label>
                                        <select value={formData.sortOrder || 'desc'} onChange={e => setFormData({...formData, sortOrder: e.target.value as any})} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none bg-white">
                                            <option value="desc">Décroissant</option>
                                            <option value="asc">Croissant</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Limite de lignes (Max)</label>
                                    <input type="number" min="1" max="50" value={formData.limit || 10} onChange={e => setFormData({...formData, limit: parseInt(e.target.value) || undefined})} className="w-full px-3 py-2 border rounded-lg focus:border-indigo-500 outline-none" placeholder="10" />
                                </div>
                            </div>
                        </div>
                        
                        <div className="flex justify-end gap-3 mt-8 pt-4 border-t border-indigo-100">
                            <button onClick={() => setShowForm(false)} className="px-4 py-2 font-bold text-slate-600 hover:bg-slate-200 rounded-lg transition-colors">Annuler</button>
                            <button onClick={handleSave} disabled={!formData.title} className="px-6 py-2 font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-2 disabled:opacity-50 transition-colors shadow-sm">
                                <Save size={18} /> Sauvegarder le widget
                            </button>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {widgets.map(widget => (
                        <div key={widget.id} className="bg-white border text-sm border-slate-200 rounded-xl p-4 shadow-sm hover:shadow-md transition-shadow">
                            <div className="flex items-start justify-between mb-3">
                                <div>
                                    <h4 className="font-bold text-slate-800">{widget.title}</h4>
                                    <div className="flex items-center gap-2 mt-1">
                                        <span className="text-[10px] uppercase font-bold tracking-wider text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded">{widget.chartType}</span>
                                        <span className="text-xs text-slate-500 text-truncate max-w-[150px]" title={widget.metric}>
                                            {widget.dimension} → {widget.metric}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1">
                                    <button onClick={() => handleEdit(widget)} className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-md transition-colors"><Edit size={16} /></button>
                                    <button onClick={() => handleDelete(widget.id)} className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-md transition-colors"><Trash2 size={16} /></button>
                                </div>
                            </div>
                            <div className="bg-slate-50 rounded p-2 text-xs text-slate-600 font-medium flex justify-between items-center">
                                <span>Tri: {widget.sortBy === 'value' ? 'Valeur' : 'Dimension'} ({widget.sortOrder})</span>
                                <span>Max: {widget.limit || '∞'}</span>
                            </div>
                        </div>
                    ))}
                    {widgets.length === 0 && !showForm && (
                        <div className="col-span-full py-12 text-center border-2 border-dashed border-slate-200 rounded-xl">
                            <LayoutTemplate size={48} className="mx-auto text-slate-300 mb-4" />
                            <h3 className="text-lg font-bold text-slate-700 mb-2">Aucun widget configuré</h3>
                            <p className="text-slate-500 mb-4 max-w-md mx-auto">Créez votre premier widget pour visualiser vos données et KPIs personnalisés sur le tableau de bord principal.</p>
                            <button onClick={() => setShowForm(true)} className="inline-flex items-center gap-2 text-sm font-bold text-indigo-600 hover:text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 rounded-lg transition-colors">
                                <Plus size={16} /> Ajouter un widget
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
