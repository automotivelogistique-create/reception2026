import React, { useState, useEffect } from 'react';
import { ReconciliationStatus } from '../types';
import { Save, X, RotateCcw } from 'lucide-react';

interface Props {
  data: ReconciliationStatus;
  onClose: () => void;
  onSave: (newQuantity: number) => void;
}

export const EditQuantityModal: React.FC<Props> = ({ data, onClose, onSave }) => {
  const [qty, setQty] = useState<number>(data.scannedQuantity);

  useEffect(() => {
      setQty(data.scannedQuantity);
  }, [data]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(qty);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-800 text-lg">Correction de Pointage</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>
        
        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-6">
            <div className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">Article</div>
            <div className="text-xl font-bold text-slate-900">{data.item.code}</div>
            <div className="text-sm text-slate-600">{data.item.designation}</div>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                  <div className="text-xs text-slate-500 mb-1">Attendu</div>
                  <div className="text-xl font-mono font-semibold text-slate-700">{data.item.expectedQuantity}</div>
              </div>
              <div className="p-3 bg-indigo-50 rounded-xl border border-indigo-100">
                  <div className="text-xs text-indigo-500 mb-1 font-bold">Actuel Reçu</div>
                  <div className="text-xl font-mono font-bold text-indigo-700">{data.scannedQuantity}</div>
              </div>
          </div>

          <div className="mb-8">
            <label className="block text-sm font-bold text-slate-700 mb-2">Nouvelle Quantité Reçue (Totale)</label>
            <input 
              type="number" 
              min="0"
              value={qty}
              onChange={(e) => setQty(parseInt(e.target.value) || 0)}
              className="block w-full px-4 py-3 bg-white border-2 border-indigo-500 rounded-xl text-2xl font-bold text-center text-indigo-700 focus:outline-none focus:ring-4 focus:ring-indigo-100"
              autoFocus
            />
            <p className="text-xs text-slate-500 mt-2 text-center">
                Cela ajustera automatiquement l'écart de {qty - data.scannedQuantity > 0 ? '+' : ''}{qty - data.scannedQuantity}.
            </p>
          </div>

          <div className="flex gap-3">
            <button 
                type="button"
                onClick={() => setQty(data.item.expectedQuantity)}
                className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-semibold flex justify-center items-center gap-2 transition-colors"
            >
                <RotateCcw size={18} />
                <span>Mettre à l'Attendu</span>
            </button>
            <button 
                type="submit"
                className="flex-[2] py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 flex justify-center items-center gap-2 transition-all"
            >
                <Save size={18} />
                <span>Enregistrer Correction</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};