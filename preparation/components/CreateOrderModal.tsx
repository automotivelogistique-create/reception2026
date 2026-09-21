import React, { useState } from 'react';
import { X, Plus, Save, Trash2, Package, Layers, MapPin, Hash, AlertCircle } from 'lucide-react';
import { ManufacturingOrder, Material, OrderPriority, GlobalSettings } from '../types';

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    try { return crypto.randomUUID(); } catch (e) { }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

interface CreateOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (order: ManufacturingOrder) => void;
  globalSettings: GlobalSettings;
}

export const CreateOrderModal: React.FC<CreateOrderModalProps> = ({ isOpen, onClose, onCreate, globalSettings }) => {
  // Order Header State
  const [orderNumber, setOrderNumber] = useState('');
  const [productCode, setProductCode] = useState('');
  const [productionQuantity, setProductionQuantity] = useState(1);
  const [priority, setPriority] = useState<OrderPriority>('normal');

  // Materials State
  const [materials, setMaterials] = useState<Material[]>([]);

  // Current Material Input State
  const [currentMat, setCurrentMat] = useState({
    materialCode: '',
    designation: '',
    location: 'Z-00',
    quantity: 1,
    unit: 'pcs'
  });

  if (!isOpen) return null;

  const handleAddMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentMat.materialCode) return;

    const newMaterial: Material = {
      id: generateUUID(),
      materialCode: currentMat.materialCode,
      designation: currentMat.designation || 'Sans désignation',
      location: currentMat.location,
      quantity: Number(currentMat.quantity),
      unit: currentMat.unit,
      pickedQuantity: 0,
      replenishedQuantity: 0,
      history: [],
      isValidated: false
    };

    setMaterials([...materials, newMaterial]);

    // Reset material input but keep location for faster entry
    setCurrentMat({
      materialCode: '',
      designation: '',
      location: currentMat.location,
      quantity: 1,
      unit: 'pcs'
    });
  };

  const removeMaterial = (id: string) => {
    setMaterials(materials.filter(m => m.id !== id));
  };

  const handleSubmit = () => {
    if (materials.length === 0) return;

    const estimatedTime = materials.length * globalSettings.timePerLine;

    const newOrder: ManufacturingOrder = {
      id: generateUUID(),
workOrderNumber: orderNumber || `OF-${Date.now()}`,
      productCode: productCode,
      targetQuantity: Number(productionQuantity),
      status: 'pending',
      createdAt: new Date().toISOString(),
      estimatedTimeMinutes: estimatedTime,
      priority: priority,
      timer: {
        seconds: 0,
        status: 'idle'
      },
      materials: materials
    };

    onCreate(newOrder);
    handleClose();
  };

  const handleClose = () => {
    // Reset all states
    setOrderNumber('');
    setProductCode('');
    setProductionQuantity(1);
    setPriority('normal');
    setMaterials([]);
    setCurrentMat({
      materialCode: '',
      designation: '',
      location: 'Z-00',
      quantity: 1,
      unit: 'pcs'
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 transition-all">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col ring-1 ring-gray-200">

        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-100 bg-gray-50">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-indigo-100">
              <Plus className="h-6 w-6 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-gray-900">Créer un Ordre Manuel</h2>
              <p className="text-xs text-gray-500 mt-0.5">Ajoutez un OF et ses matières</p>
            </div>
          </div>
          <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-100 rounded-full">
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">

          {/* 1. ORDER DETAILS */}
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-gray-700 uppercase flex items-center gap-2 border-b border-gray-100 pb-2">
              <Package className="h-4 w-4" /> Détails de l'Ordre
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="text-xs font-semibold text-gray-500">Numéro d'Ordre (OF)</label>
                <input
                  type="text"
                  value={orderNumber}
                  onChange={e => setOrderNumber(e.target.value)}
                  placeholder="Ex: OF-2024-001"
                  className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Code Produit / Câble</label>
                <input
                  type="text"
                  value={productCode}
                  onChange={e => setProductCode(e.target.value)}
                  placeholder="Ex: CAB-XYZ"
                  className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                  required
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Quantité à produire</label>
                <input
                  type="number"
                  min="1"
                  value={productionQuantity}
                  onChange={e => setProductionQuantity(Number(e.target.value))}
                  className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-gray-500">Priorité</label>
                <select
                  value={priority}
                  onChange={e => setPriority(e.target.value as OrderPriority)}
                  className="w-full mt-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 outline-none bg-white"
                >
                  <option value="normal">Normal</option>
                  <option value="urgent">Urgent</option>
                  <option value="very_urgent">Très Urgent</option>
                </select>
              </div>
            </div>
          </div>

          {/* 2. ADD MATERIAL FORM */}
          <div className="bg-indigo-50 rounded-xl p-4 border border-indigo-100 space-y-4">
            <h3 className="text-sm font-bold text-indigo-800 uppercase flex items-center gap-2">
              <Layers className="h-4 w-4" /> Ajouter une matière
            </h3>
            <form onSubmit={handleAddMaterial} className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-indigo-600">Code Matière</label>
                <input
                  required
                  type="text"
                  placeholder="Code..."
                  value={currentMat.materialCode}
                  onChange={e => setCurrentMat({ ...currentMat, materialCode: e.target.value })}
                  className="w-full mt-1 px-3 py-2 text-sm border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-semibold text-indigo-600">Désignation</label>
                <input
                  type="text"
                  placeholder="Description..."
                  value={currentMat.designation}
                  onChange={e => setCurrentMat({ ...currentMat, designation: e.target.value })}
                  className="w-full mt-1 px-3 py-2 text-sm border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div className="md:col-span-1">
                <label className="text-xs font-semibold text-indigo-600">Emplacement</label>
                <input
                  type="text"
                  value={currentMat.location}
                  onChange={e => setCurrentMat({ ...currentMat, location: e.target.value })}
                  className="w-full mt-1 px-3 py-2 text-sm border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                />
              </div>
              <div className="md:col-span-1">
                <div className="flex gap-1">
                  <div className="flex-1">
                    <label className="text-xs font-semibold text-indigo-600">Qté</label>
                    <input
                      required
                      type="number"
                      min="0.001"
                      step="any"
                      value={currentMat.quantity}
                      onChange={e => setCurrentMat({ ...currentMat, quantity: Number(e.target.value) })}
                      className="w-full mt-1 px-2 py-2 text-sm border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                  <div className="w-16">
                    <label className="text-xs font-semibold text-indigo-600">Unité</label>
                    <input
                      type="text"
                      value={currentMat.unit}
                      onChange={e => setCurrentMat({ ...currentMat, unit: e.target.value })}
                      className="w-full mt-1 px-2 py-2 text-sm border border-indigo-200 rounded-md focus:ring-2 focus:ring-indigo-500 outline-none"
                    />
                  </div>
                </div>
              </div>
              <div className="md:col-span-1">
                <button
                  type="submit"
                  className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2 rounded-md text-sm font-bold transition-colors shadow-sm flex items-center justify-center gap-1"
                >
                  <Plus className="h-4 w-4" /> Ajouter
                </button>
              </div>
            </form>
          </div>

          {/* 3. MATERIALS LIST */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-700 uppercase flex items-center gap-2">
                Liste des matières ({materials.length})
              </h3>
              {materials.length === 0 && (
                <span className="text-xs text-red-500 font-medium flex items-center gap-1 bg-red-50 px-2 py-1 rounded">
                  <AlertCircle className="h-3 w-3" /> Minimum 1 ligne requise
                </span>
              )}
            </div>

            <div className="border border-gray-200 rounded-xl overflow-hidden bg-gray-50 min-h-[150px]">
              {materials.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-10 text-gray-400">
                  <Layers className="h-8 w-8 mb-2 opacity-20" />
                  <p className="text-sm">Aucune matière ajoutée.</p>
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-100 text-xs text-gray-500 uppercase font-semibold sticky top-0">
                      <tr>
                        <th className="px-4 py-2">Code</th>
                        <th className="px-4 py-2">Désignation</th>
                        <th className="px-4 py-2">Emp.</th>
                        <th className="px-4 py-2 text-right">Qté</th>
                        <th className="px-4 py-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {materials.slice().reverse().map((mat, idx) => (
                        <tr key={mat.id} className="hover:bg-gray-50">
                          <td className="px-4 py-2 font-mono text-gray-700">{mat.materialCode}</td>
                          <td className="px-4 py-2 text-gray-600 truncate max-w-[200px]">{mat.designation}</td>
                          <td className="px-4 py-2 text-gray-500 flex items-center gap-1">
                            <MapPin className="h-3 w-3" /> {mat.location}
                          </td>
                          <td className="px-4 py-2 text-right font-bold text-gray-800">
                            {mat.quantity} <span className="text-xs font-normal text-gray-400">{mat.unit}</span>
                          </td>
                          <td className="px-4 py-2 text-right">
                            <button onClick={() => removeMaterial(mat.id)} className="text-red-400 hover:text-red-600 p-1">
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <button
            onClick={handleClose}
            className="px-5 py-2.5 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium text-sm transition-all shadow-sm"
          >
            Annuler
          </button>
          <button
            onClick={handleSubmit}
            disabled={materials.length === 0 || !orderNumber || !productCode}
            className="flex items-center gap-2 px-6 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 font-medium text-sm transition-all shadow-md active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            Créer l'ordre
          </button>
        </div>
      </div>
    </div>
  );
};