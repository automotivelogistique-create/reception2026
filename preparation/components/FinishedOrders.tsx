
import React, { useState } from 'react';
import { ManufacturingOrder } from '../types';
import { CheckCircle2, Truck, RotateCcw, Search, Calendar, PackageCheck } from 'lucide-react';

interface FinishedOrdersProps {
    orders: ManufacturingOrder[];
    onDeliverOrder: (id: string) => void;
    onRecoverOrder: (id: string) => void;
}

export const FinishedOrders: React.FC<FinishedOrdersProps> = ({ orders, onDeliverOrder, onRecoverOrder }) => {
    const [searchTerm, setSearchTerm] = useState('');

    const finishedOrders = orders.filter(o => {
        const matchesStatus = o.status === 'finished';
        const matchesSearch = o.workOrderNumber.toLowerCase().includes(searchTerm.toLowerCase()) || 
                              o.productCode.toLowerCase().includes(searchTerm.toLowerCase());
        return matchesStatus && matchesSearch;
    });

    const formatDuration = (seconds: number) => {
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        return `${h}h ${m}m`;
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col h-[calc(100vh-8rem)] overflow-hidden">
            <div className="p-6 border-b border-gray-100 bg-green-50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="text-2xl font-bold text-green-800 flex items-center gap-2">
                        <CheckCircle2 className="h-6 w-6" />
                        Ordres Terminés
                    </h2>
                    <p className="text-sm text-green-600 mt-1">
                        Prêts pour expédition/livraison ({finishedOrders.length})
                    </p>
                </div>
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-green-600" />
                    <input 
                        type="text" 
                        placeholder="Rechercher OF..." 
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-9 pr-4 py-2 border border-green-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-green-500 bg-white"
                    />
                </div>
            </div>

            <div className="overflow-y-auto flex-1 p-0">
                {finishedOrders.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8">
                        <PackageCheck className="h-16 w-16 mb-4 opacity-20 text-green-500" />
                        <p className="font-medium text-gray-600">Aucun ordre en attente de livraison.</p>
                    </div>
                ) : (
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-green-50/50 text-green-800 text-xs font-semibold uppercase tracking-wider sticky top-0 z-10 backdrop-blur-sm">
                            <tr>
                                <th className="px-6 py-3 border-b border-green-100">Ordre N°</th>
                                <th className="px-6 py-3 border-b border-green-100">Code Produit</th>
                                <th className="px-6 py-3 border-b border-green-100 text-center">Quantité</th>
                                <th className="px-6 py-3 border-b border-green-100 text-center">Temps Total</th>
                                <th className="px-6 py-3 border-b border-green-100 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {finishedOrders.map(order => (
                                <tr key={order.id} className="hover:bg-green-50/30 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="font-medium text-gray-900">{order.workOrderNumber}</div>
                                        <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                                            <Calendar className="h-3 w-3" />
                                            {new Date(order.createdAt).toLocaleDateString()}
                                        </div>
                                    </td>
                                    <td className="px-6 py-4 font-mono text-sm text-gray-700">{order.productCode}</td>
                                    <td className="px-6 py-4 text-center font-bold text-gray-900">{order.targetQuantity}</td>
                                    <td className="px-6 py-4 text-center text-sm text-gray-600">
                                        {formatDuration(order.timer.seconds)}
                                    </td>
                                    <td className="px-6 py-4 flex justify-end gap-3">
                                        <button 
                                            onClick={() => onRecoverOrder(order.id)}
                                            className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-50 transition-colors"
                                            title="Remettre en préparation"
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            Récupérer
                                        </button>
                                        <button 
                                            onClick={() => onDeliverOrder(order.id)}
                                            className="flex items-center gap-1 px-4 py-1.5 bg-green-600 text-white rounded-lg text-xs font-bold hover:bg-green-700 shadow-sm transition-colors"
                                        >
                                            <Truck className="h-3.5 w-3.5" />
                                            LIVRER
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
