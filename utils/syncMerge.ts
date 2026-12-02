// Pure merge functions extracted from SSE/polling sync logic
// Used by both usePreparationSync hook and the existing syncFromBackend callback

import type { ManufacturingOrder, User, GlobalSettings, IgnoredMaterial } from '../preparation/types';

const CONFLICT_MERGE_WINDOW_MS = 3_000;

/**
 * Returns true when a local order should be preserved over the backend version.
 * Criteria: order has an active timer belonging to currentUser, or was saved very recently.
 */
export function shouldPreserveLocal(
  localOrder: ManufacturingOrder,
  _newOrder: ManufacturingOrder,
  currentUser: User | null,
  lastSaveTs: number
): boolean {
  if (currentUser && localOrder.assignedToUserId === currentUser.id) {
    const status = localOrder.timer?.status;
    if (status === 'running' || status === 'paused') return true;
  }
  const now = Date.now();
  return (now - lastSaveTs) < CONFLICT_MERGE_WINDOW_MS;
}

/**
 * Merge backend orders into previous local orders, preserving active local work.
 * Returns a stable reference (prevOrders) when nothing significant changed.
 */
export function mergeOrders(
  backendOrders: ManufacturingOrder[],
  prevOrders: ManufacturingOrder[],
  currentUser: User | null,
  lastSaveTimestamps: Record<string, number>
): ManufacturingOrder[] {
  const backendIds = new Set(backendOrders.map(o => o.id));

  const merged = backendOrders.map(newOrder => {
    const localOrder = prevOrders.find(o => o.id === newOrder.id);
    if (!localOrder) return newOrder;

    const preserve = shouldPreserveLocal(localOrder, newOrder, currentUser, lastSaveTimestamps[newOrder.id] || 0);
    if (preserve) {
      return { ...newOrder, materials: localOrder.materials, timer: localOrder.timer };
    }

    // Check for significant changes to avoid unnecessary re-renders
    const hasSignificantChange =
      localOrder.status !== newOrder.status ||
      localOrder.assignedToUserId !== newOrder.assignedToUserId ||
      localOrder.isBlocked !== newOrder.isBlocked ||
      Math.abs((localOrder.timer?.seconds ?? 0) - (newOrder.timer?.seconds ?? 0)) > 1 ||
      localOrder.materials.length !== newOrder.materials.length ||
      (() => {
        const localById = new Map(localOrder.materials.map(m => [m.id, m]));
        const newById = new Map(newOrder.materials.map(m => [m.id, m]));
        if (localById.size !== newById.size) return true;
        for (const [id, newMat] of newById) {
          const localMat = localById.get(id);
          if (!localMat) return true;
          if (newMat.pickedQuantity !== localMat.pickedQuantity ||
              newMat.isValidated !== localMat.isValidated) {
            return true;
          }
        }
        return false;
      })();

    if (!hasSignificantChange) return localOrder;

    const isCurrentUserOperating =
      currentUser && localOrder.assignedToUserId === currentUser.id;
    const isLocallyActive =
      localOrder.timer && (localOrder.timer.status === 'running' || localOrder.timer.status === 'paused');

    if (isCurrentUserOperating && isLocallyActive) return { ...newOrder, timer: localOrder.timer };
    if (isCurrentUserOperating && localOrder.assignedToUserId !== newOrder.assignedToUserId) {
      return { ...newOrder, assignedToUserId: localOrder.assignedToUserId };
    }
    return newOrder;
  });

  // Keep local-only orders not yet persisted to backend
  const localPendingOrders = prevOrders.filter(o => !backendIds.has(o.id));
  return [...merged, ...localPendingOrders];
}

/**
 * Merge backend settings patch into current settings.
 */
export function mergeSettings(prev: GlobalSettings, data: Partial<GlobalSettings>): GlobalSettings {
  return { ...prev, ...data };
}

/**
 * Deep equality check for ignored-materials arrays by code + designation.
 */
export function deepEqualsIgnoredMaterials(a: IgnoredMaterial[], b: IgnoredMaterial[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i].code !== b[i].code || a[i].designation !== b[i].designation) return false;
  }
  return true;
}
