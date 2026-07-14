import React, { useState } from 'react';
import { ReconciliationStatus } from '../types';
import { Save, X, RotateCcw, Pencil, ChevronDown, ChevronUp, History } from 'lucide-react';
import { ModificationHistory } from './ModificationHistory';

interface Props {
  data: ReconciliationStatus;
  onClose: () => void;
  onSave: (newQuantity: number) => void;
  onSaveExpected?: (code: string, orderNumber: string | undefined, newExpected: number) => void;
  onSaveScanned?: (newScanned: number) => void;
}

export const EditQuantityModal: React.FC<Props> = ({ data, onClose, onSave, onSaveExpected, onSaveScanned }) => {
  const [addQty, setAddQty] = useState<number | ''>('');
  const [isEditing, setIsEditing] = useState(false);
  const [editExpected, setEditExpected] = useState(data.item.expectedQuantity);
  const [editScanned, setEditScanned] = useState(data.scannedQuantity);
  const [showHistory, setShowHistory] = useState(false);

  const currentScanned = data.scannedQuantity;
  const expected = data.item.expectedQuantity;
  const parsedAdd = addQty === '' ? 0 : addQty;
  const newTotal = currentScanned + parsedAdd;
  const newDiff = expected - newTotal;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (addQty === '' || addQty <= 0) return;
    onSave(currentScanned + addQty);
  };

  const handleSetToExpected = () => {
    const delta = expected - currentScanned;
    if (delta > 0) {
      onSave(expected);
    }
  };

  const enterEditMode = () => {
    setEditExpected(data.item.expectedQuantity);
    setEditScanned(data.scannedQuantity);
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
  };

  const handleSaveDirectEdit = () => {
    const expectedChanged = editExpected !== data.item.expectedQuantity;
    const scannedChanged = editScanned !== data.scannedQuantity;
    if (expectedChanged && onSaveExpected) onSaveExpected(data.item.code, data.item.orderNumber, editExpected);
    if (scannedChanged && onSaveScanned) onSaveScanned(editScanned);
    if (!expectedChanged && !scannedChanged) { onClose(); return; }
    if (scannedChanged && !onSaveScanned) onSave(editScanned);
    onClose();
  };

  const onSubmit = isEditing ? (e: React.FormEvent) => { e.preventDefault(); handleSaveDirectEdit(); } : handleSubmit;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[85vh]">
        <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg">Correction de Pointage</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 hover:bg-slate-200 rounded-full transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto p-6">
          <form onSubmit={onSubmit}>
            <div className="mb-5">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">ARTICLE</div>
              <div className="text-xl font-bold text-slate-900">{data.item.code}</div>
              <div className="text-sm text-slate-600 leading-snug mt-0.5">{data.item.designation}</div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className={`p-4 rounded-xl border ${isEditing ? 'bg-white border-indigo-300' : 'bg-slate-50 border-slate-100'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-slate-400">Attendu</span>
                  {!isEditing && (
                    <button type="button" onClick={enterEditMode} className="text-slate-300 hover:text-indigo-600 transition-colors" title="Modifier">
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
                {isEditing ? (
                  <input
                    type="number"
                    min="0"
                    value={editExpected}
                    onChange={(e) => setEditExpected(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full text-2xl font-bold text-slate-800 bg-transparent border-none focus:outline-none focus:ring-0 p-0"
                    autoFocus
                  />
                ) : (
                  <div className="text-2xl font-bold text-slate-800">{expected}</div>
                )}
              </div>
              <div className={`p-4 rounded-xl border ${isEditing ? 'bg-white border-indigo-300' : 'bg-blue-50/50 border-blue-100'}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs text-indigo-600 font-semibold">Actuel Recu</span>
                  {!isEditing && (
                    <button type="button" onClick={enterEditMode} className="text-slate-300 hover:text-indigo-600 transition-colors" title="Modifier">
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
                {isEditing ? (
                  <input
                    type="number"
                    min="0"
                    value={editScanned}
                    onChange={(e) => setEditScanned(Math.max(0, parseInt(e.target.value) || 0))}
                    className="w-full text-2xl font-bold text-indigo-600 bg-transparent border-none focus:outline-none focus:ring-0 p-0"
                  />
                ) : (
                  <div className="text-2xl font-bold text-indigo-600">{currentScanned}</div>
                )}
              </div>
            </div>

            <div className="mb-4">
              <button
                type="button"
                onClick={() => setShowHistory(!showHistory)}
                className="w-full flex items-center gap-2 px-3 py-2 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
              >
                <History size={14} className="text-slate-500" />
                <span className="text-xs font-bold text-slate-600">Historique des modifications</span>
                <span className="text-[10px] font-semibold text-slate-400 bg-slate-200 px-1.5 py-0.5 rounded-full ml-auto">{data.details.length}</span>
                {showHistory ? <ChevronUp size={14} className="text-slate-400" /> : <ChevronDown size={14} className="text-slate-400" />}
              </button>
              {showHistory && (
                <div className="mt-2">
                  <ModificationHistory
                    articleCode={data.item.code}
                    articleDesignation={data.item.designation}
                    entries={data.details}
                  />
                </div>
              )}
            </div>

            <div className="mb-5">
              <label className="block text-sm font-bold text-slate-700 mb-2">
                Nouvelle Quantite Recue <span className="text-indigo-600">(A ajouter)</span>
              </label>
              <input
                type="number"
                min="0"
                value={isEditing ? '' : addQty}
                disabled={isEditing}
                onChange={(e) => {
                  const v = e.target.value;
                  setAddQty(v === '' ? '' : Math.max(0, parseInt(v) || 0));
                }}
                className={`block w-full px-4 py-3 border-2 rounded-xl text-2xl font-bold text-center focus:outline-none focus:ring-4 focus:ring-indigo-100 transition ${
                  isEditing
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    : 'bg-white border-indigo-500 text-indigo-700'
                }`}
                placeholder={isEditing ? '---' : '0'}
                autoFocus={!isEditing}
              />
              {!isEditing && (
                <p className="text-xs text-slate-500 mt-2 text-center">
                  Cela mettra a jour le recu total a <strong className="text-indigo-600">{newTotal}</strong> et l'ecart a <strong className={newDiff < 0 ? 'text-rose-600' : newDiff > 0 ? 'text-emerald-600' : 'text-slate-500'}>{newDiff > 0 ? `+${newDiff}` : newDiff}</strong>.
                </p>
              )}
            </div>

            {isEditing ? (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={cancelEdit}
                  className="flex-1 py-3 px-4 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors"
                >
                  <X size={18} />
                  <span>Annuler</span>
                </button>
                <button
                  type="submit"
                  className="flex-[2] py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold shadow-lg shadow-indigo-200 flex justify-center items-center gap-2 transition-all"
                >
                  <Save size={18} />
                  <span>Enregistrer les modifications</span>
                </button>
              </div>
            ) : (
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={handleSetToExpected}
                  disabled={currentScanned >= expected}
                  className="flex-1 py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-bold flex justify-center items-center gap-2 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw size={18} />
                  <span>Mettre a l'Attendu</span>
                </button>
                <button
                  type="submit"
                  disabled={addQty === '' || addQty <= 0}
                  className="flex-[2] py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-lg shadow-emerald-200 flex justify-center items-center gap-2 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Valider la reception
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
