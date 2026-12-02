// Hook React léger pour le module Global Ops (lecture seule)
// Suit l'état réseau et les opérations en attente de synchronisation

import { useState, useEffect, useRef } from 'react';
import db from '../services/db';

interface OfflineSyncState {
  online: boolean;
  pendingCount: number;
  syncError: string | null;
  lastSyncAt: number | null;
}

export function useOfflineSync(): OfflineSyncState {
  const [state, setState] = useState<OfflineSyncState>(() => ({
    online: navigator.onLine,
    pendingCount: 0,
    syncError: null,
    lastSyncAt: null,
  }));

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = async () => {
    try {
      const [pending, syncRecord] = await Promise.all([
        db.cache.where('last_updated').below(Date.now() - 5 * 60 * 1000).count().catch(() => 0),
        db.cache.orderBy('last_updated').reverse().first().then(r => r?.last_updated ?? null).catch(() => null),
      ]);
      setState(s => ({ ...s, pendingCount: pending, lastSyncAt: syncRecord }));
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    const handleOnline = () => setState(s => ({ ...s, online: true }));
    const handleOffline = () => setState(s => ({ ...s, online: false }));

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Poll every 30s
    timerRef.current = setInterval(refresh, 30_000);
    void refresh();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  return state;
}
