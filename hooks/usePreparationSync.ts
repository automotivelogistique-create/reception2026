// usePreparationSync — encapsulates all SSE + fallback polling logic for PreparationModule
// Extracted from PreparationModule.tsx to eliminate the ~176-line inline SSE block

import { useEffect, useRef, useState, useCallback } from 'react';
import type { User, ManufacturingOrder, GlobalSettings, PermissionConfig, UserRole, Message, IgnoredMaterial } from '../preparation/types';
import { SYNC_CONFIG } from '../config/sync';
import { CircuitBreaker } from '../utils/circuitBreaker';
import { mergeOrders, mergeSettings, deepEqualsIgnoredMaterials } from '../utils/syncMerge';
import type { SyncStatus, SyncMetrics } from '../types/sync';

interface UsePreparationSyncOptions {
  apiBaseUrl: string;
  currentUser: User | null;
  lastLocalSaveTimestampRef: React.MutableRefObject<Record<string, number>>;
  pendingSavesRef: React.MutableRefObject<Set<string>>;
  onOrdersSynced: (orders: ManufacturingOrder[]) => void;
  onSettingsSynced: (settings: Partial<GlobalSettings>) => void;
  onUsersSynced: (users: User[]) => void;
  onPermissionsSynced: (perms: Record<UserRole, PermissionConfig>) => void;
  onMessagesSynced: (msgs: Message[]) => void;
  onIgnoredMaterialsSynced: (items: IgnoredMaterial[]) => void;
}

interface UsePreparationSyncReturn {
  syncStatus: SyncStatus;
  metrics: SyncMetrics;
  forceSync: () => Promise<void>;
}

export function usePreparationSync({
  apiBaseUrl,
  currentUser,
  lastLocalSaveTimestampRef,
  pendingSavesRef,
  onOrdersSynced,
  onSettingsSynced,
  onUsersSynced,
  onPermissionsSynced,
  onMessagesSynced,
  onIgnoredMaterialsSynced,
}: UsePreparationSyncOptions): UsePreparationSyncReturn {

  // ── Stabilizer refs ────────────────────────────────────────────────────────
  const handlersRef = useRef({
    onOrdersSynced, onSettingsSynced, onUsersSynced,
    onPermissionsSynced, onMessagesSynced, onIgnoredMaterialsSynced,
  });
  handlersRef.current = { onOrdersSynced, onSettingsSynced, onUsersSynced,
    onPermissionsSynced, onMessagesSynced, onIgnoredMaterialsSynced };

  const apiBaseUrlRef = useRef(apiBaseUrl);
  apiBaseUrlRef.current = apiBaseUrl;

  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;

  const mountedRef = useRef(true);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fallbackIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sseErrorTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInProgressRef = useRef(false);
  const attemptRef = useRef(0);

  const circuitBreakerRef = useRef(new CircuitBreaker(
    SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD,
    SYNC_CONFIG.CIRCUIT_BREAKER_RESET_MS
  ));
  circuitBreakerRef.current.onStateChange = (state) => {
    if (state === 'open') {
      setMetrics(m => ({ ...m, circuitBreakerTrips: m.circuitBreakerTrips + 1 }));
    }
  };

  // ── State ──────────────────────────────────────────────────────────────────
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [metrics, setMetrics] = useState<SyncMetrics>({
    reconnections: 0,
    fallbacks: 0,
    circuitBreakerTrips: 0,
    lastSyncAt: null,
    lastErrorAt: null,
    lastEventAt: null,
  });

  // Expose metrics on window.__SYNC_METRICS__ for debugging
  useEffect(() => {
    try { (window as any).__SYNC_METRICS__ = metrics; } catch {}
  }, [metrics]);

  // ── syncFromBackend (used by both initial mount and fallback polling) ──────
  const syncFromBackend = useCallback(async (): Promise<void> => {
    return circuitBreakerRef.current.execute(async () => {
      const res = await fetch(`${apiBaseUrlRef.current}/sync`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Sync failed with status ${res.status}`);
      const data = await res.json();

      if (data.orders) {
        const merged = mergeOrders(
          data.orders,
          [], // previous orders loaded externally via onOrdersSynced; we rely on component state
          currentUserRef.current,
          lastLocalSaveTimestampRef.current,
        );
        // The component merges into its own state; we just pass backend data through
        handlersRef.current.onOrdersSynced(merged);
      }
      if (data.settings && Object.keys(data.settings).length > 0) {
        handlersRef.current.onSettingsSynced(data.settings);
      }
      if (data.users) handlersRef.current.onUsersSynced(data.users);
      if (data.permissions) handlersRef.current.onPermissionsSynced(data.permissions);
      if (data.messages) handlersRef.current.onMessagesSynced(data.messages);

      setMetrics(m => ({ ...m, lastSyncAt: Date.now(), lastErrorAt: null }));
    });
  }, [lastLocalSaveTimestampRef]);

  // ── Initial sync on mount ──────────────────────────────────────────────────
  useEffect(() => {
    if (!mountedRef.current || syncInProgressRef.current) return;
    console.log('[SYNC] init started');
    syncInProgressRef.current = true;
    syncFromBackend().then(() => {
      console.log('[SYNC] init success');
    }).catch(e => {
      console.error('[SYNC] init failed', { error: e.message });
    }).finally(() => {
      syncInProgressRef.current = false;
    });
  }, []); // Run once on mount

  // ── SSE connection ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (!currentUser) {
      setSyncStatus('connecting');
      return;
    }

    mountedRef.current = true;
    const es = new EventSource(
      currentUser.role === 'warehouse' && currentUser.id
        ? `${apiBaseUrlRef.current}/events?scope=mine&userId=${encodeURIComponent(currentUser.id)}`
        : `${apiBaseUrlRef.current}/events`
    );

    // connected / heartbeat → clear fallback, restore status
    const restoreConnected = () => {
      if (!mountedRef.current) return;
      setSyncStatus('connected');
      if (fallbackIntervalRef.current) { clearInterval(fallbackIntervalRef.current); fallbackIntervalRef.current = null; }
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
      attemptRef.current = 0;
      setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
    };

    es.addEventListener('connected', restoreConnected);
    es.addEventListener('heartbeat', restoreConnected);

    // orders
    es.addEventListener('orders', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        if (data && data.orders) {
          handlersRef.current.onOrdersSynced(data.orders);
        }
        if (data && data.settings) handlersRef.current.onSettingsSynced(data.settings);
        if (data && data.users) handlersRef.current.onUsersSynced(data.users);
        if (data && data.messages) handlersRef.current.onMessagesSynced(data.messages);
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE orders parse error:', err); }
    });

    // users
    es.addEventListener('users', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        if (data?.users) handlersRef.current.onUsersSynced(data.users);
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE users parse error:', err); }
    });

    // messages
    es.addEventListener('messages', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        if (data?.messages) handlersRef.current.onMessagesSynced(data.messages);
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE messages parse error:', err); }
    });

    // settings
    es.addEventListener('settings', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        if (data?.settings) handlersRef.current.onSettingsSynced(data.settings);
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE settings parse error:', err); }
    });

    // ignored-materials
    es.addEventListener('ignored-materials', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data) as any;
        const ignored: IgnoredMaterial[] = (data.ignored_materials ?? data.ignoredMaterials) || [];
        if (Array.isArray(ignored)) {
          handlersRef.current.onIgnoredMaterialsSynced(ignored);
        }
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE ignored-materials parse error:', err); }
    });

    // permissions
    es.addEventListener('permissions', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        if (data?.permissions) handlersRef.current.onPermissionsSynced(data.permissions);
        setMetrics(m => ({ ...m, lastEventAt: Date.now() }));
      } catch (err) { console.warn('[SYNC] SSE permissions parse error:', err); }
    });

    // error handler: debounce 15s → activate fallback polling
    es.onerror = () => {
      if (!mountedRef.current) return;
      setSyncStatus('error');
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
      sseErrorTimeoutRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        console.warn('[SYNC] SSE connection lost, enabling fallback polling (30s)');
        setSyncStatus('fallback');
        if (!fallbackIntervalRef.current) {
          setMetrics(m => ({ ...m, fallbacks: m.fallbacks + 1 }));
          fallbackIntervalRef.current = setInterval(() => {
            if (!mountedRef.current || syncInProgressRef.current) return;
            syncInProgressRef.current = true;
            syncFromBackend()
              .catch(e => console.error('[SYNC] fallback failed', { error: e.message }))
              .finally(() => { syncInProgressRef.current = false; });
          }, SYNC_CONFIG.FALLBACK_POLL_INTERVAL_MS);
        }
      }, SYNC_CONFIG.SSE_ERROR_DEBOUNCE_MS);
    };

    return () => {
      mountedRef.current = false;
      es.close();
      if (reconnectTimeoutRef.current) { clearTimeout(reconnectTimeoutRef.current); reconnectTimeoutRef.current = null; }
      if (fallbackIntervalRef.current) { clearInterval(fallbackIntervalRef.current); fallbackIntervalRef.current = null; }
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBaseUrl, currentUser]); // stable deps only

  // ── Heartbeat monitoring ───────────────────────────────────────────────────
  useEffect(() => {
    if (syncStatus !== 'connected') return;
    const interval = setInterval(() => {
      if (Date.now() - (metrics.lastEventAt ?? 0) > SYNC_CONFIG.HEARTBEAT_TIMEOUT_MS) {
        console.warn('[SYNC] Heartbeat timeout — closing EventSource');
        // Force a reconnect by triggering the effect below manually via status change
        setSyncStatus('error');
      }
    }, 10_000);
    return () => clearInterval(interval);
  }, [syncStatus, metrics.lastEventAt]);

  // ── forceSync public API ───────────────────────────────────────────────────
  const forceSync = useCallback(async () => {
    try {
      await syncFromBackend();
    } catch (e) {
      console.error('[SYNC] forceSync failed', e);
    }
  }, [syncFromBackend]);

  return { syncStatus, metrics, forceSync };
}
