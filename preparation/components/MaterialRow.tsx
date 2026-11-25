import React, { memo, useCallback, useEffect } from 'react';
import { MapPin, History } from 'lucide-react';
import { Material, ManufacturingOrder, TimerStatus } from '../types';
import { ValidationButton } from './ValidationButton';

const format3Decimals = (val: number) => Number(val.toFixed(3));

interface MaterialRowProps {
  material: Material;
  order: ManufacturingOrder;
  isEditMode: boolean;
  timerStatus: TimerStatus;
  isWrongUser: boolean;
  canOperateTimer: boolean;
  editBuffer: Record<string, Partial<Material>>;
  setEditBuffer: React.Dispatch<React.SetStateAction<Record<string, Partial<Material>>>>;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  pendingSavesRef: React.MutableRefObject<Set<string>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  onToggleValidateMaterial: (orderId: string, materialId: string) => void;
  setHistoryMaterial: (material: Material | null) => void;
  onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
  onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<Material>) => void;
}

export const MaterialRow = memo(({
  material,
  order,
  isEditMode,
  timerStatus,
  isWrongUser,
  canOperateTimer,
  editBuffer,
  setEditBuffer,
  localInputValues,
  setLocalInputValues,
  debounceTimerRef,
  pendingSavesRef,
  inputErrorId,
  setInputErrorId,
  inputWarningId,
  setInputWarningId,
  onToggleValidateMaterial,
  setHistoryMaterial,
  onUpdateQuantity,
  onUpdateMaterialDetails,
}: MaterialRowProps) => {
  const isComplete = material.pickedQuantity >= material.quantity;
  const isPartiallyPicked = material.pickedQuantity > 0 && !isComplete;
  const isValidated = material.isValidated;
  const isQuantityInvalid = material.pickedQuantity > material.quantity;

  const displayQuantity = isEditMode
    ? (editBuffer[material.id]?.quantity ?? material.quantity)
    : material.quantity;
  const displayDesignation = isEditMode
    ? (editBuffer[material.id]?.designation ?? material.designation)
    : material.designation;
  const displayLocation = isEditMode
    ? (editBuffer[material.id]?.location ?? material.location)
    : material.location;

  const inputValue = localInputValues[material.id] !== undefined
    ? localInputValues[material.id]
    : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : '');

  const flushPendingQuantity = useCallback(() => {
    if (debounceTimerRef.current[material.id]) {
      clearTimeout(debounceTimerRef.current[material.id]);
      delete debounceTimerRef.current[material.id];
      const valStr = localInputValues[material.id];
      if (valStr !== undefined) {
        const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000;
        if (!isNaN(valNum) && valNum !== material.pickedQuantity) {
          onUpdateQuantity(order.id, material.id, valNum);
        }
      }
    }
  }, [material.id, material.pickedQuantity, localInputValues, debounceTimerRef, order.id, onUpdateQuantity]);

  const errorTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  // Nettoyage de localInputValues quand la prop pickedQuantity change
  // (= confirmation que le parent a intégré notre saisie)
  useEffect(() => {
    setLocalInputValues((prev) => {
      const local = prev[material.id];
      if (local === undefined) return prev;
      const localNum = parseFloat(local.replace(',', '.'));
      if (!isNaN(localNum) && Math.abs(localNum - material.pickedQuantity) < 0.001) {
        const n = { ...prev };
        delete n[material.id];
        return n;
      }
      return prev;
    });
  }, [material.pickedQuantity, material.id, setLocalInputValues]);

  let rowBg = 'hover:bg-gray-50';
  let borderL = 'border-l-4 border-l-transparent';
  if (isValidated) {
    if (isComplete) { rowBg = 'bg-green-100/60'; borderL = 'border-l-4 border-l-green-500'; }
    else { rowBg = 'bg-red-100/60'; borderL = 'border-l-4 border-l-red-500'; }
  } else if (isPartiallyPicked) {
    rowBg = 'bg-orange-50'; borderL = 'border-l-4 border-l-orange-300';
  }

  return (
    <div className={`flex flex-col gap-3 p-4 border-b md:border-b-0 md:grid md:grid-cols-12 md:gap-4 md:px-6 md:py-3 items-center transition-colors ${rowBg} ${borderL} ${(order.isBlocked || order.status === 'cancelled') && !isEditMode ? 'opacity-70 grayscale-[0.5]' : ''}`}>
      {/* Mobile header */}
      <div className="w-full flex justify-between items-center md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 font-medium text-gray-700 bg-gray-100 px-2 py-1 rounded text-sm">
            <MapPin className={`h-3.5 w-3.5 flex-shrink-0 ${isValidated ? 'text-green-600' : 'text-blue-500'}`} />
            {isEditMode ? (
              <input
                type="text"
                value={displayLocation}
                onChange={(e) => setEditBuffer(prev => ({
                  ...prev,
                  [material.id]: { ...(prev[material.id] || {}), location: e.target.value }
                }))}
                className="w-20 px-1 py-0 text-xs border border-yellow-300 bg-yellow-50 rounded outline-none font-mono"
              />
            ) : displayLocation}
          </div>
          <div className="text-sm font-mono text-gray-600 font-bold">{material.materialCode}</div>
        </div>
        <div className="text-xs font-medium">Req: <span className="font-bold">{format3Decimals(displayQuantity)}</span> {material.unit}</div>
      </div>

      {/* Desktop: Location */}
      <div className="hidden md:flex col-span-2 items-center gap-2 font-medium text-gray-700">
        <MapPin className={`h-4 w-4 flex-shrink-0 ${isValidated ? 'text-green-600' : 'text-blue-500'}`} />
        {isEditMode ? (
          <input
            type="text"
            value={displayLocation}
            onChange={(e) => setEditBuffer(prev => ({
              ...prev,
              [material.id]: { ...(prev[material.id] || {}), location: e.target.value }
            }))}
            className="w-full px-1 py-0.5 text-xs border border-yellow-200 bg-yellow-50 rounded outline-none font-mono"
          />
        ) : displayLocation}
      </div>

      {/* Desktop: MaterialCode */}
      <div className="hidden md:block col-span-2 text-sm font-mono text-gray-600 truncate">{material.materialCode}</div>

      {/* Designation */}
      <div className="w-full md:w-auto md:col-span-4">
        {isEditMode ? (
          <input
            type="text"
            value={displayDesignation}
            onChange={(e) => setEditBuffer(prev => ({
              ...prev,
              [material.id]: { ...(prev[material.id] || {}), designation: e.target.value }
            }))}
            className="w-full px-1 py-0.5 text-sm border border-yellow-200 bg-yellow-50 rounded outline-none"
          />
        ) : (
          <div className="text-sm font-medium text-gray-900 line-clamp-2 md:line-clamp-1">{material.designation}</div>
        )}
      </div>

      {/* Quantity theorique */}
      <div className="hidden md:flex col-span-1 text-center items-center justify-center">
        {isEditMode ? (
          <input
            type="number"
            min="0"
            value={displayQuantity}
            onChange={(e) => {
              const val = Math.max(0, format3Decimals(parseFloat(e.target.value) || 0));
              setEditBuffer(prev => ({
                ...prev,
                [material.id]: { ...(prev[material.id] || {}), quantity: val }
              }));
            }}
            className="w-16 px-1 py-1 text-center border border-yellow-300 bg-yellow-50 rounded text-sm font-bold outline-none"
          />
        ) : (
          <span className="text-sm font-bold text-gray-700">{format3Decimals(material.quantity)}</span>
        )}
        <span className="text-xs text-gray-400 ml-1">{material.unit}</span>
      </div>

      {/* pickedQuantity + Valider */}
      <div className="w-full md:w-auto md:col-span-3 flex justify-between md:justify-end items-center gap-2">
        <span className="md:hidden text-sm font-medium text-gray-500">Prép:</span>
        <div className="flex items-center gap-2 flex-1 md:flex-none justify-end">
          <button
            onClick={() => setHistoryMaterial(material)}
            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-full transition-colors no-print"
          >
            <History className="h-4 w-4" />
          </button>
          <div className="relative w-20 md:w-24">
            {inputErrorId === material.id && (
              <div className="absolute -top-8 right-0 bg-red-600 text-white text-xs font-bold px-2 py-1 rounded shadow-lg z-10 whitespace-nowrap no-print">
                Max: {format3Decimals(material.quantity)} {material.unit}
              </div>
            )}
            {inputWarningId === material.id && !inputErrorId && !isValidated && (
              <div className="absolute -top-10 right-0 bg-orange-100 text-orange-800 border border-orange-200 text-[10px] font-bold px-2 py-1 rounded shadow-lg z-10 w-48 text-center leading-tight no-print">
                Quantité inférieure au demandé
              </div>
            )}
            <input
              type="text"
              inputMode="decimal"
              disabled={!isEditMode && (isValidated || timerStatus !== 'running' || isWrongUser || !canOperateTimer || order.status === 'finished' || order.status === 'delivered')}
              value={inputValue}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const valStr = e.target.value;
                if (valStr !== '' && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return;
                setLocalInputValues(prev => ({ ...prev, [material.id]: valStr }));
                if (!isEditMode) {
                  const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000;
                  if (valNum > material.quantity) {
                    if (errorTimeoutRef.current) clearTimeout(errorTimeoutRef.current);
                    setInputErrorId(material.id);
                    errorTimeoutRef.current = setTimeout(() => setInputErrorId(null), 2000);
                  } else {
                    // Correction immédiate : annuler le timeout et effacer l'erreur
                    if (errorTimeoutRef.current) { clearTimeout(errorTimeoutRef.current); errorTimeoutRef.current = null; }
                    if (inputErrorId === material.id) setInputErrorId(null);
                    setInputWarningId(valNum > 0 && valNum < material.quantity ? material.id : null);
                  }
                  if (debounceTimerRef.current[material.id]) clearTimeout(debounceTimerRef.current[material.id]);
                  debounceTimerRef.current[material.id] = setTimeout(() => {
                    onUpdateQuantity(order.id, material.id, valNum);
                    delete debounceTimerRef.current[material.id];
                  }, 300);
                }
              }}
              onBlur={() => {
                flushPendingQuantity();
                // NE PAS supprimer localInputValues ici.
                // La valeur sera nettoyée naturellement quand material.pickedQuantity
                // sera mis à jour par le parent (via setOrders).
              }}
              className={`w-full py-1.5 px-2 text-right border rounded-md text-sm font-bold focus:ring-2 outline-none transition-all ${
                isValidated
                  ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed'
                  : isQuantityInvalid
                  ? 'border-red-400 bg-red-50 text-red-700 focus:ring-red-400'
                  : isComplete
                  ? 'border-green-300 bg-green-50 text-green-700 focus:ring-green-400'
                  : isPartiallyPicked
                  ? 'border-orange-300 bg-orange-50 text-orange-700 focus:ring-orange-400'
                  : 'border-gray-300 focus:ring-blue-400'
              } ${isEditMode ? 'ring-2 ring-yellow-400 border-yellow-400' : ''}`}
            />
            {pendingSavesRef.current.has(order.id) && (
              <span className="text-[10px] text-blue-600 font-bold animate-pulse ml-1 no-print">Sync…</span>
            )}
          </div>
          <ValidationButton
            material={material}
            order={order}
            onToggleValidate={onToggleValidateMaterial}
            onBeforeValidate={flushPendingQuantity}
            disabled={!isEditMode && (timerStatus !== 'running' || isWrongUser || !canOperateTimer || order.status === 'finished' || order.status === 'delivered')}
            size="sm"
          />
        </div>
      </div>
    </div>
  );
}, (prev, next) => (
  prev.material.pickedQuantity === next.material.pickedQuantity &&
  prev.material.isValidated === next.material.isValidated &&
  prev.material.quantity === next.material.quantity &&
  prev.material.designation === next.material.designation &&
  prev.material.location === next.material.location &&
  prev.isEditMode === next.isEditMode &&
  prev.timerStatus === next.timerStatus &&
  prev.isWrongUser === next.isWrongUser &&
  prev.canOperateTimer === next.canOperateTimer &&
  prev.order.isBlocked === next.order.isBlocked &&
  prev.order.status === next.order.status &&
  prev.editBuffer[prev.material.id] === next.editBuffer[next.material.id] &&
  prev.localInputValues[prev.material.id] === next.localInputValues[next.material.id] &&
  prev.inputErrorId === next.inputErrorId &&
  prev.inputWarningId === next.inputWarningId &&
  prev.onToggleValidateMaterial === next.onToggleValidateMaterial
));

MaterialRow.displayName = 'MaterialRow';
