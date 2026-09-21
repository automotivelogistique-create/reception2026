import React, { useState } from 'react';
import { X, PackagePlus, Archive, ArrowRight } from 'lucide-react';
import { Material, ManufacturingOrder } from '../types';

interface ManageShortageModalProps {
    isOpen: boolean;
    onClose: () => void;
    order: ManufacturingOrder;
    material: Material;
    onIncrementLink: (qty: number) => void;
    onAbandonLink: (qty: number) => void;
    onForceClose: () => void;
}

export const ManageShortageModal: React.FC<ManageShortageModalProps> = ({
    isOpen,
    onClose,
    order,
    material,
    onIncrementLink,
    onAbandonLink,
    onForceClose
}) => {
    const [incrementQty, setIncrementQty] = useState<number | ''>('');
    const [abandonQty, setAbandonQty] = useState<number | ''>('');

    if (!isOpen) return null;

    // Remaining = Total - (Prepared + Replenished via Prepared update) - Abandoned
    // Note: Since pickedQuantity is updated when replenished, we don't double subtract replenished here, 
    // unless the logic in App.tsx hasn't run yet. 
    // Actually, remaining is simply: Quantity - Current Prepared - Abandoned.
    // If Prepared includes Replenished, then Remaining decreases. Correct.
    const remainingQuantity = (material.quantity || 0) - (material.pickedQuantity || 0) - (material.abandonedQuantity || 0);

    // Initial Missing = Total - (Prepared BEFORE Replenishment)
    // = Total - (Current Prepared - Current Replenished)
    const initialMissing = (material.quantity || 0) - ((material.pickedQuantity || 0) - (material.replenishedQuantity || 0));

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">

                {/* Header */}
                <div className="p-6 border-b border-gray-100 flex justify-between items-start">
                    <div>
                        <h2 className="text-xl font-bold text-gray-900">Gérer le manquant</h2>
                        <p className="text-sm text-gray-500 mt-1">{material.materialCode} - {order.workOrderNumber}</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 transition-colors">
                        <X className="h-6 w-6" />
                    </button>
                </div>

                {/* Content */}
                <div className="p-6 space-y-8">

                    {/* Flux Réel */}
                    <section>
                        <div className="flex items-center gap-2 mb-3">
                            <PackagePlus className="h-5 w-5 text-blue-600" />
                            <h3 className="font-bold text-gray-900">Flux Réel (Entrée Stock)</h3>
                        </div>

                        <div className="bg-blue-50/50 rounded-xl p-4 border border-blue-100">
                            <div className="flex justify-between items-center mb-2 text-sm">
                                <span className="font-bold text-blue-800">Manquant Initial : {Math.round(initialMissing * 1000) / 1000}</span>
                                <span className="font-bold text-red-600 underline decoration-red-300">Reste : {Math.round(remainingQuantity * 1000) / 1000}</span>
                            </div>

                            <div className="flex gap-3">
                                <input
                                    type="number"
                                    placeholder="Quantité..."
                                    value={incrementQty}
                                    onChange={(e) => setIncrementQty(e.target.value === '' ? '' : parseFloat(e.target.value))}
                                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500 outline-none font-bold text-center"
                                />
                                <button
                                    onClick={() => { if (typeof incrementQty === 'number') { onIncrementLink(incrementQty); setIncrementQty(''); } }}
                                    disabled={!incrementQty || incrementQty <= 0}
                                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-bold transition-colors shadow-sm shadow-blue-200 disabled:opacity-50"
                                >
                                    Incrémenter
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Clôture Administrative */}
                    <section>
                        <div className="flex items-center gap-2 mb-3">
                            <Archive className="h-5 w-5 text-purple-600" />
                            <h3 className="font-bold text-gray-900">Clôture Administrative (Abandon)</h3>
                        </div>

                        <p className="text-xs text-gray-500 mb-4 italic">
                            Déclarez ici les quantités manquantes acceptées par le client.<br />
                            <b>Note:</b> Ne modifie pas la quantité préparée physiquement.
                        </p>

                        <div className="bg-purple-50/50 rounded-xl p-4 border border-purple-100">
                            <label className="block text-sm font-bold text-purple-800 mb-2">Quantité à abandonner :</label>
                            <div className="flex gap-3">
                                <input
                                    type="number"
                                    min="1"
                                    placeholder="Quantité abandonnée..."
                                    value={abandonQty}
                                    onChange={(e) => setAbandonQty(e.target.value === '' ? '' : parseInt(e.target.value))}
                                    className="flex-1 border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 outline-none text-sm"
                                />
                                <button
                                    onClick={() => {
                                        if (typeof abandonQty === 'number' && abandonQty > 0) {
                                            onAbandonLink(abandonQty);
                                            setAbandonQty('');
                                        }
                                    }}
                                    disabled={!abandonQty || abandonQty <= 0}
                                    className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-bold transition-colors shadow-sm shadow-purple-200 disabled:opacity-50"
                                >
                                    Abandonner
                                </button>
                            </div>
                        </div>
                    </section>

                    {/* Forcer clôture */}
                    <button
                        onClick={onForceClose}
                        className="w-full flex justify-between items-center p-4 rounded-xl border border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50 transition-all group"
                    >
                        <div className="text-left">
                            <h4 className="font-bold text-gray-800">Forcer clôture complète</h4>
                            <p className="text-[10px] text-gray-500 uppercase tracking-wider font-bold mt-1">TOUT LE RESTE SERA MARQUÉ COMME ABANDONNÉ</p>
                        </div>
                        <ArrowRight className="h-5 w-5 text-gray-400 group-hover:text-gray-600 transition-colors" />
                    </button>

                </div>

                {/* Footer */}
                <div className="p-4 border-t border-gray-100 bg-gray-50 flex justify-end">
                    <button onClick={onClose} className="text-gray-500 font-bold hover:text-gray-700 px-4 py-2">Fermer</button>
                </div>

            </div>
        </div>
    );
};
