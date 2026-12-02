// Types pour la base de données Dexie unifiée OptiPick
// Définition des interfaces pour tous les records stockés dans IndexedDB

export interface SessionRecord {
  id: string;
  reference: string;
  thirdParty?: string;
  status: 'pending' | 'active' | 'completed' | 'cancelled';
  type: 'reception' | 'delivery';
  created_at: number;
  updated_at: number;
}

export interface ScannedItemRecord {
  id: string;
  session_id: string;
  code: string;
  timestamp: number;
  action: 'scan' | 'correct' | 'qc';
  // All additional fields from ScannedItem schema are captured here via [key: string]: any
  [key: string]: any;
}

export interface ManufacturingOrderRecord {
  id: string;
  workOrderNumber: string;
  status: 'pending' | 'in_progress' | 'finished' | 'delivered' | 'cancelled';
  assignedToUserId?: string;
  updated_at: number;
  // Copie locale pour affichage offline
  [key: string]: any;
}

export interface OrderMutationRecord {
  id: string;
  orderId: string;
  field: string;
  oldValue: any;
  newValue: any;
  timestamp: number;
  synced: boolean;
}

export interface BacklogCacheRecord {
  key: string;
  entity_type: 'article' | 'order' | 'backlog_item';
  entity_id: string;
  data: any;
  last_updated: number;
}

export interface MutationRecord {
  id: string;
  type: 'scan' | 'qc_update' | 'quantity_change' | 'session_create' | 'order_save';
  entity_type: 'session' | 'scan_item' | 'manufacturing_order';
  entity_id: string;
  http_method: 'POST' | 'PUT' | 'DELETE';
  endpoint: string;
  route: 'fastapi' | 'express';
  payload: Record<string, any>;
  status: 'pending' | 'processing' | 'acknowledged' | 'failed';
  attempts: number;
  max_attempts: number;
  error_message?: string;
  created_at: number;
  updated_at: number;
}

export interface SyncStatusRecord {
  key: string;
  last_sync_at: number;
  online_count: number;
}

// Types pour le routeur multi-backend
export type SyncRoute = 'fastapi' | 'express';

// En-têtes pour idempotence
export interface IdempotencyHeaders {
  'Idempotency-Key'?: string;
}

// Configuration pour le moteur de synchronisation
export const SYNC_ENGINE_CONFIG = {
  POLL_INTERVAL_MS: 30_000,
  INITIAL_BACKOFF_MS: 1_000,
  MAX_BACKOFF_MS: 30_000,
  MAX_RETRIES: 5,
  CONFLICT_MERGE_WINDOW_MS: 3_000,
} as const;
