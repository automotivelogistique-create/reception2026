// Configuration centralisée pour le système de synchronisation SSE/fallback du module Préparation
export const SYNC_CONFIG = {
  FALLBACK_POLL_INTERVAL_MS: 30_000,
  SSE_ERROR_DEBOUNCE_MS: 15_000,
  MAX_SYNC_RETRIES: 3,
  BACKOFF_BASE_MS: 1_000,
  BACKOFF_MAX_MS: 30_000,
  CIRCUIT_BREAKER_THRESHOLD: 3,
  CIRCUIT_BREAKER_RESET_MS: 60_000,
  HEARTBEAT_TIMEOUT_MS: 60_000,
} as const;
