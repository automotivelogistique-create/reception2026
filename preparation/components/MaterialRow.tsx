import React, { memo, useState, useRef } from "react";
import {
  MapPin,
  History,
  AlertTriangle,
  CheckCircle2,
  Edit3,
  CheckCircle2 as CheckCircle,
  X,
  Radio,
} from "lucide-react";
import { Material, ManufacturingOrder } from "../types";
import { format3Decimals } from "../utils/format";

interface MaterialRowProps {
  material: Material;
  order: ManufacturingOrder;
  orderId: string;
  materialId: string;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isEditMode: boolean;
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
  onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<any>) => void;
  onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<any>) => void;
  onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<any>) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  orderId: string;
  materialId: string;
  format3Decimals: (val: number) => string;
  setHistoryMaterial: (material: any) => void;
  historyMaterial: any;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  orderId: string;
  materialId: string;
  format3Decimals: (val: number) => string;
  setHistoryMaterial: (material: any) => void;
  historyMaterial: any;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  orderId: string;
  materialId: string;
  format3Decimals: (val: number) => string;
  setHistoryMaterial: (material: any) => void;
  historyMaterial: any;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  orderId: string;
  materialId: string;
  format3Decimals: (val: number) => string;
  setHistoryMaterial: (material: any) => void;
  historyMaterial: any;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
}

export const MaterialRow = React.memo((
{
  material,
  order,
  orderId,
  materialId,
  timerStatus,
  isEditMode,
  isWrongUser,
  canOperateTimer,
  canEdit,
  canBlock,
  canDelete,
  canDeliver,
  canResetPreparation,
  canChangePriority,
  canExport,
  users,
  currentUser,
  globalSettings,
  onUpdateQuantity,
  onUpdateMaterialDetails,
  onToggleBlock,
  onFinishOrder,
  onDeliverOrder,
  onRollbackStatus,
  onDeleteOrder,
  onUpdateOrder,
  onBack,
  localInputValues,
  setLocalInputValues,
  debounceTimerRef,
  inputErrorId,
  setInputErrorId,
  inputWarningId,
  setInputWarningId,
  isEditMode,
  timerStatus: timerStatusProp,
  isWrongUser,
  canOperateTimer,
  canEdit,
  canBlock,
  canDelete,
  canDeliver,
  canResetPreparation,
  canChangePriority,
  canExport,
  users,
  currentUser,
  globalSettings,
}: {
  material: any;
  order: any;
  orderId: string;
  materialId: string;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isEditMode: boolean;
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
  onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
  onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<any>) => void;
  onToggleBlock: (orderId: string) => void;
  onFinishOrder: (orderId: string) => void;
  onDeliverOrder: (orderId: string) => void;
  onRollbackStatus: (orderId: string) => void;
  onDeleteOrder?: (orderId: string) => void;
  onUpdateOrder?: (orderId: string, updates: any) => void;
  onBack: () => void;
  localInputValues: Record<string, string>;
  setLocalInputValues: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  debounceTimerRef: React.MutableRefObject<Record<string, NodeJS.Timeout>>;
  inputErrorId: string | null;
  setInputErrorId: (id: string | null) => void;
  inputWarningId: string | null;
  setInputWarningId: (id: string | null) => void;
  isEditMode: boolean;
  timerStatus: "idle" | "running" | "paused" | "finished";
  isWrongUser: boolean;
  canOperateTimer: boolean;
  canEdit: boolean;
  canBlock: boolean;
  canDelete: boolean;
  canDeliver: boolean;
  canResetPreparation: boolean;
  canChangePriority: boolean;
  canExport: boolean;
  users: any[];
  currentUser: any;
  globalSettings: any;
}) => {
  const isComplete = material.pickedQuantity >= material.quantity;
  const isPartiallyPicked = material.pickedQuantity > 0 && !isComplete;
  const isValidated = material.isValidated;
  const isQuantityInvalid = material.pickedQuantity > material.quantity;
  let rowBackgroundClass = "hover:bg-gray-50";
  let borderClass = "border-l-4 border-l-transparent";
  if (isValidated) {
    if (isComplete) { rowBackgroundClass = "bg-green-100/60"; borderClass = "border-l-4 border-l-green-500"; }
    else { rowBackgroundClass = "bg-red-100/60"; borderClass = "border-l-4 border-l-red-500"; }
  } else if (isPartiallyPicked) {
    rowBackgroundClass = "bg-orange-50"; borderClass = "border-l-4 border-l-orange-300";
  }

  const displayValue = material.pickedQuantity > 0 ? format3Decimals(material.pickedQuantity) : "";
  const inputValue = localInputValues[material.id] !== undefined
    ? localInputValues[material.id]
    : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : "");
  const isSurplus = material.pickedQuantity > material.quantity;

  const handleQuantityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const valStr = e.target.value;
    if (valStr !== "" && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return;
    setLocalInputValues(prev => ({ ...prev, [material.id]: valStr }));

    if (!isEditMode) {
      const valNum = valStr === "" ? 0 : parseFloat(valStr.replace(",", "."));
      if (valNum > material.quantity) {
        // setInputErrorId(material.id); // would need setter
        setTimeout(() => {}, 2000);
      }
    }

    if (debounceTimerRef.current[material.id]) {
      clearTimeout(debounceTimerRef.current[material.id]);
    }
    debounceTimerRef.current[material.id] = setTimeout(() => {
      const valNum = valStr === "" ? 0 : Math.round(parseFloat(valStr.replace(",", ".")) * 1000) / 1000;
      onUpdateQuantity(materialId, materialId, valNum);
      delete debounceTimerRef.current[material.id];
    }, 300);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current[material.id]) {
      clearTimeout(debounceTimerRef.current[material.id]);
      const valStr = localInputValues[material.id] || material.pickedQuantity.toString();
      const valNumRaw = parseFloat(valStr.replace(",", "."));
      const valNum = isNaN(valNumRaw) ? 0 : Math.round(valNumRaw * 1000) / 1000;
      onUpdateQuantity(materialId, materialId, valNum);
      delete debounceTimerRef.current[material.id];
    }
    setLocalInputValues(prev => {
      const next = { ...prev };
      delete next[material.id];
      return next;
    });
  };

  const isComplete = material.pickedQuantity >= material.quantity;
  const isPartiallyPicked = material.pickedQuantity > 0 && !isComplete;
  const isValidated = material.isValidated;
  const isQuantityInvalid = material.pickedQuantity > material.quantity;
  let rowBackgroundClass = "hover:bg-gray-50";
  let borderClass = "border-l-4 border-l-transparent";
  if (isValidated) {
    if (isComplete) { rowBackgroundClass = "bg-green-100/60"; borderClass = "border-l-4 border-l-green-500"; }
    else { rowBackgroundClass = "bg-red-100/60"; borderClass = "border-l-4 border-l-red-500"; }
  } else if (isPartiallyPicked) {
    rowBackgroundClass = "bg-orange-50"; borderClass = "border-l-4 border-l-orange-300";
  }

  const displayValue = material.pickedQuantity > 0 ? material.pickedQuantity.toFixed(3) : "";
  const inputValue = localInputValues[material.id] !== undefined
    ? localInputValues[material.id]
    : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : "");
  const isSurplus = material.pickedQuantity > material.quantity;

  return (
    <div key={material.id} className={`flex flex-col gap-3 p-4 border-b md:border-b-0 md:grid md:grid-cols-12 md:gap-4 md:px-6 md:py-3 items-center transition-colors`}>
      <div className="w-full flex justify-between items-center md:hidden">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 font-medium text-gray-700 bg-gray-100 px-2 py-1 rounded text-sm">
            <MapPin className={`h-3.5 w-3.5 flex-shrink-0`} />{material.location}
          </div>
          <div className="text-sm font-mono text-gray-600 font-bold">{material.materialCode}</div>
        </div>
        <div className="text-xs font-medium">Req: <span className="font-bold">{material.quantity.toFixed(3)}</span> {material.unit}</div>
      </div>
      <div className="hidden md:flex col-span-2 items-center gap-2 font-medium text-gray-700">
        <MapPin className="h-4 w-4 flex-shrink-0" />{material.location}
      </div>
      <div className="hidden md:block col-span-2 text-sm font-mono text-gray-600 truncate">{material.materialCode}</div>
      <div className="w-full md:w-auto md:col-span-4"><div className="text-sm font-medium text-gray-900 line-clamp-2 md:line-clamp-1">{material.designation}</div></div>
      <div className="hidden md:flex col-span-1 text-center items-center justify-center">{isEditMode ? (<input type="number" min="0" value={material.quantity} onChange={(e) => {}} className="w-16 px-1 py-1 text-center border border-yellow-300 bg-yellow-50 rounded text-sm font-bold outline-none" />) : (<span className="text-sm font-bold text-gray-700">{material.quantity.toFixed(3)}</span>)}<span className="text-xs text-gray-400 ml-1">{material.unit}</span></div>
      <div className="w-full md:w-auto md:col-span-3 flex justify-between md:justify-end items-center gap-2">
        <span className="md:hidden text-sm font-medium text-gray-500">Prép:</span>
        <div className="flex items-center gap-2 flex-1 md:flex-none justify-end">
          <div className="relative w-20 md:w-24">
            <input
              type="text"
              inputMode="decimal"
              value={localInputValues[material.id] !== undefined ? localInputValues[material.id] : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : "")}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const valStr = e.target.value;
                if (valStr !== "" && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return;
                // setLocalInputValues(prev => ({ ...prev, [material.id]: valStr }));
              }}
              onBlur={() => {}}
              className="w-full py-1.5 px-2 text-right border rounded-md text-sm font-bold focus:ring-2 outline-none transition-all"
            />
          </div>
          <button className="flex items-center justify-center gap-2 px-4 py-3 sm:gap-1 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs font-bold uppercase transition-all shadow-sm no-print min-w-[100px] sm:min-w-0">Valider</button>
        </div>
      </div>
    </div>
  );
});

MaterialRow.displayName = "MaterialRow";