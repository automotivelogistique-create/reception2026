// Base de données Dexie unifiée pour OptiPick
// Contient les 7 tables nécessaires pour les trois modules

import Dexie from 'dexie';
import type {
  SessionRecord,
  ScannedItemRecord,
  ManufacturingOrderRecord,
  OrderMutationRecord,
  BacklogCacheRecord,
  MutationRecord,
  SyncStatusRecord,
} from '../types/offline';

export const db = new Dexie('OptiPickUnifiedOfflineDB') as Dexie & {
  // === Module Réception ===
  sessions: Dexie.Table<SessionRecord, string>;
  scannedItems: Dexie.Table<ScannedItemRecord, string>;

  // === Module Préparation OF ===
  manufacturingOrders: Dexie.Table<ManufacturingOrderRecord, string>;
  orderMutations: Dexie.Table<OrderMutationRecord, string>;

  // === Module Global Ops ===
  backlogCache: Dexie.Table<BacklogCacheRecord, string>;

  // === Moteur de Sync (transversal) ===
  mutationsQueue: Dexie.Table<MutationRecord, string>;
  syncStatus: Dexie.Table<SyncStatusRecord, string>;
};

// Schéma versionné - version 1
db.version(1).stores({
  sessions:            'id, reference, thirdParty, status, type, created_at, updated_at',
  scannedItems:        'id, session_id, code, timestamp, action',
  manufacturingOrders: 'id, workOrderNumber, status, assignedToUserId, updated_at',
  orderMutations:      'id, orderId, field, oldValue, newValue, timestamp, synced',
  backlogCache:        '&key, entity_type, entity_id',
  mutationsQueue:      '&id, type, entity_type, entity_id, status, attempts, created_at',
  syncStatus:          '&key, last_sync_at, online_count',
});

// Export des types pour TypeScript
db.on('populate', () => {
  // Initialisation si nécessaire
});

// Nettoyage périodique des entrées synchronisées via Dexie hook
(db.mutationsQueue.hook as any)('deleting', (_keys: any, obj: any, trans: any) => {
  // Supprimer les entrées qui ont été synchronisées et acknées
  if (obj && obj.status === 'acknowledged') {
    // Nettoyage optionnel
  }
});
