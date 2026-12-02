/**
 * OFFLINE QUEUE UTILITY — DEPRECATED
 *
 * ⚠️  DEPRECATED: This module was replaced by the unified Dexie.js offline-sync
 *     architecture (services/syncEngine.ts + hooks/useOfflineSync.ts).
 *     All enqueue/persistence logic now flows through SyncEngine which provides:
 *       - IndexedDB-backed persistence across reloads
 *       - Idempotency-Key HTTP headers for server deduplication
 *       - Exponential-backoff retry (5 attempts max)
 *       - Multi-backend routing (FastAPI / Express)
 *
 * Kept as historical reference only. Do NOT import from this file.
 */

const QUEUE_KEY = 'optipick_offline_queue';
const MAX_QUEUE_SIZE = 50;
const RETRY_DELAY_MS = 3000;

export interface OfflineSaveEntry {
  id: string;
  orderId: string;
  orderSnapshot: any;
  previousOrderSnapshot: any;
  timestamp: number;
  attemptCount: number;
  maxAttempts: number;
}

export interface OfflineQueue {
  enqueue(orderId: string, orderSnapshot: any, previousOrderSnapshot: any): void;
  dequeue(): OfflineSaveEntry | null;
  process(
    processFn: (entry: OfflineSaveEntry) => Promise<boolean>
  ): Promise<{ success: string[]; failed: string[] }>;
  clearSuccess(orderId: string): void;
  clearAll(): void;
  getPending(): OfflineSaveEntry[];
  isEmpty(): boolean;
}

function loadQueue(): OfflineSaveEntry[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e: OfflineSaveEntry) => e && e.orderId && e.orderSnapshot);
  } catch {
    return [];
  }
}

function saveQueue(queue: OfflineSaveEntry[]): void {
  try {
    // Trim to max size (keep newest)
    const trimmed = queue.slice(-MAX_QUEUE_SIZE);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(trimmed));
  } catch (e) {
    console.warn('[OfflineQueue] localStorage write failed:', e);
  }
}

function makeEntry(orderId: string, orderSnapshot: any, previousOrderSnapshot: any): OfflineSaveEntry {
  return {
    id: `${orderId}-${Date.now()}`,
    orderId,
    orderSnapshot,
    previousOrderSnapshot,
    timestamp: Date.now(),
    attemptCount: 0,
    maxAttempts: 5,
  };
}

export function createOfflineQueue(): OfflineQueue {
  let queue: OfflineSaveEntry[] = loadQueue();

  function persist(): void {
    saveQueue(queue);
  }

  return {
    enqueue(orderId: string, orderSnapshot: any, previousOrderSnapshot: any): void {
      // Remove any existing entry for this orderId (dedup by orderId)
      queue = queue.filter(e => e.orderId !== orderId);
      const entry = makeEntry(orderId, orderSnapshot, previousOrderSnapshot);
      queue.push(entry);
      persist();
      console.log(`[OfflineQueue] Enqueued ${orderId} (${queue.length} pending)`);
    },

    dequeue(): OfflineSaveEntry | null {
      if (queue.length === 0) return null;
      // Return oldest entry (FIFO)
      const entry = queue.shift()!;
      persist();
      return entry;
    },

    async process(
      processFn: (entry: OfflineSaveEntry) => Promise<boolean>
    ): Promise<{ success: string[]; failed: string[] }> {
      const success: string[] = [];
      const failed: string[] = [];

      // Snapshot current queue; entries will be re-persisted based on outcome
      const entries = [...queue];
      queue = [];

      for (const entry of entries) {
        const ok = await processFn(entry);
        if (ok) {
          success.push(entry.orderId);
        } else {
          entry.attemptCount += 1;
          if (entry.attemptCount < entry.maxAttempts) {
            queue.push(entry);
            failed.push(entry.orderId);
          } else {
            console.error(`[OfflineQueue] Max retries exceeded for ${entry.orderId}`);
            failed.push(entry.orderId);
          }
        }
      }

      persist();
      return { success, failed };
    },

    clearSuccess(orderId: string): void {
      queue = queue.filter(e => e.orderId !== orderId);
      persist();
    },

    clearAll(): void {
      queue = [];
      persist();
    },

    getPending(): OfflineSaveEntry[] {
      return [...queue];
    },

    isEmpty(): boolean {
      return queue.length === 0;
    },
  };
}

/**
 * Registers window 'online' listeners so the passed processFn is called
 * automatically when connectivity returns.  Returns a cleanup function.
 *
 * @param delayMs  – initial pause before the first retry attempt (default 2 s)
 */
export function setupAutoRetry(
  queue: OfflineQueue,
  processFn: (entry: OfflineSaveEntry) => Promise<boolean>,
  delayMs = 2000
): () => void {
  let onlineTimer: ReturnType<typeof setTimeout> | null = null;
  let retryInterval: ReturnType<typeof setInterval> | null = null;

  const tryProcess = async () => {
    const result = await queue.process(processFn);
    if (result.success.length > 0) {
      console.log(`[OfflineQueue] Auto-retry succeeded for: ${result.success.join(', ')}`);
    }
    if (result.failed.length > 0 && !navigator.onLine) {
      console.warn('[OfflineQueue] Still offline, will retry later');
    }
  };

  const handleOnline = () => {
    if (onlineTimer) clearTimeout(onlineTimer);
    if (retryInterval) clearInterval(retryInterval);

    // First attempt after short delay to let the network settle
    onlineTimer = setTimeout(async () => {
      await tryProcess();
      // Keep polling every RETRY_DELAY_MS until queue drains
      retryInterval = setInterval(async () => {
        if (queue.isEmpty()) {
          if (retryInterval) clearInterval(retryInterval);
          return;
        }
        await tryProcess();
      }, RETRY_DELAY_MS);
    }, delayMs);
  };

  window.addEventListener('online', handleOnline);

  return () => {
    window.removeEventListener('online', handleOnline);
    if (onlineTimer) clearTimeout(onlineTimer);
    if (retryInterval) clearInterval(retryInterval);
  };
}
