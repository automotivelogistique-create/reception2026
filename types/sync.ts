// Types pour le système de synchronisation SSE/fallback du module Préparation

export type SyncStatus = 'connecting' | 'connected' | 'fallback' | 'circuit_open' | 'error';

export interface SyncMetrics {
  reconnections: number;
  fallbacks: number;
  circuitBreakerTrips: number;
  lastSyncAt: number | null;
  lastErrorAt: number | null;
  lastEventAt: number | null;
}
