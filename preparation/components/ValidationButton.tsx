import React, { memo, useCallback } from 'react';
import { CheckCircle2, Edit3, AlertTriangle } from 'lucide-react';
import { Material, ManufacturingOrder } from '../types';
import { useValidationLock } from '../contexts/ValidationLockContext';

interface ValidationButtonProps {
  material: Material;
  order: ManufacturingOrder;
  onToggleValidate: (orderId: string, materialId: string) => void;
  onBeforeValidate?: () => void;
  disabled?: boolean;
  size?: 'sm' | 'lg';
}

export const ValidationButton = memo(({
  material, order, onToggleValidate, onBeforeValidate, disabled, size = 'sm'
}: ValidationButtonProps) => {
  const { acquireLock, isLocked } = useValidationLock();
  const isValidated = material.isValidated;
  const isQuantityInvalid = material.pickedQuantity > material.quantity;
  const materialLocked = isLocked(order.id, material.id);

  const handleClick = useCallback(() => {
    if (isQuantityInvalid) return;
    if (!acquireLock(order.id, material.id)) return;
    onBeforeValidate?.();
    onToggleValidate(order.id, material.id);
  }, [order.id, material.id, isQuantityInvalid, acquireLock, onBeforeValidate, onToggleValidate]);

  const isDisabled = disabled || isQuantityInvalid || materialLocked;

  const sizeClasses = size === 'lg'
    ? 'flex-1 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm'
    : 'px-4 py-3 sm:gap-1 sm:px-3 sm:py-1.5 rounded-lg text-sm sm:text-xs min-w-[100px] sm:min-w-0';

  return (
    <button
      onClick={handleClick}
      disabled={isDisabled}
      className={`flex items-center justify-center gap-2 font-bold uppercase transition-all shadow-sm no-print ${sizeClasses} ${
        isValidated
          ? 'bg-orange-100 text-orange-700 border border-orange-200 hover:bg-orange-200'
          : isQuantityInvalid
          ? 'bg-red-600 text-white border border-red-700 cursor-not-allowed'
          : 'bg-green-600 text-white hover:bg-green-700'
      } disabled:opacity-40 disabled:cursor-not-allowed`}
    >
      {isValidated ? (
        <><Edit3 className={size === 'lg' ? 'h-4 w-4' : 'h-5 w-5 sm:h-3 sm:w-3'} /><span>Corriger</span></>
      ) : isQuantityInvalid ? (
        <><AlertTriangle className={size === 'lg' ? 'h-4 w-4' : 'h-5 w-5 sm:h-3 sm:w-3'} /><span>Surplus</span></>
      ) : (
        <><CheckCircle2 className={size === 'lg' ? 'h-4 w-4' : 'h-5 w-5 sm:h-3 sm:w-3'} /><span>Valider</span></>
      )}
    </button>
  );
});

ValidationButton.displayName = 'ValidationButton';
