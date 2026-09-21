
import React, { useState } from 'react';
import { ManufacturingOrder } from '../types';
import { Truck, RotateCcw, Search, Archive, Calendar } from 'lucide-react';

interface DeliveredOrdersProps {
    orders: ManufacturingOrder[];
    onRecoverOrder: (id: string) => void;
}

export const DeliveredOrders: React.FC<DeliveredOrdersProps> = ({ orders, onRecoverOrder }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const deliveredOrders = orders.filter(o => {
        const matchesStatus = o.status === 'delivered';
        const matchesSearch = o.workOrderNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              o.productCode.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesStatus && matchesSearch;
    });

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-[calc(100vh-8rem)] overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-slate-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
                        <Archive className="h-6 w-6" />
                        Archives (Livrés)
                    </h2>
                    <p className="text-sm text-slate-600 mt-1">
                        Historique des ordres expédiés ({deliveredOrders.length})
                    </p>
                </div>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input 
                        type="text" 
                        placeholder="Rechercher OF..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-500 bg-white"
                    />
                </div>
            </div>

            <div className="overflow-y-auto flex-1 p-0">
                {deliveredOrders.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                        <Truck className="h-16 w-16 mb-4 opacity-20 text-slate-500" />
                        <p className="font-medium text-gray-600">Aucun ordre archivé.</p>
                    </div>
                ) : (
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-slate-50/50 text-slate-700 text-xs font-semibold uppercase tracking-wider sticky top-0 z-10 backdrop-blur-sm">
                            <tr>
                                <th className="px-6 py-3 border-b border-slate-200">Ordre N°</th>
                                <th className="px-6 py-3 border-b border-slate-200">Code Produit</th>
                                <th className="px-6 py-3 border-b border-slate-200 text-center">Quantité</th>
                                <th className="px-6 py-3 border-b border-slate-200 text-center">Date</th>
                                <th className="px-6 py-3 border-b border-slate-200 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {deliveredOrders.map(order => (
                                <tr key={order.id} className="hover:bg-slate-50/50 transition-colors opacity-75 hover:opacity-100">
                                    <td className="px-6 py-4">
                                        <div className="font-medium text-gray-900">{order.workOrderNumber}</div>
                                    </td>
                                    <td className="px-6 py-4 font-mono text-sm text-gray-600">{order.productCode}</td>
                                    <td className="px-6 py-4 text-center font-bold text-gray-700">{order.targetQuantity}</td>
                                    <td className="px-6 py-4 text-center text-sm text-gray-500">
                                        {new Date(order.createdAt).toLocaleDateString()}
                                    </td>
                                    <td className="px-6 py-4 flex justify-end">
                                        <button 
                                            onClick={() => onRecoverOrder(order.id)}
                                            className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 text-gray-500 rounded-lg text-xs font-medium hover:bg-white hover:text-blue-600 hover:border-blue-300 transition-colors"
                                            title="Remettre en statut Terminé"
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            Récupérer
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
};
