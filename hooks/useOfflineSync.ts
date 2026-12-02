// Hook React unifié pour la gestion offline-first
// Fournit l'état de connexion, le compteur d'opérations en attente et les méthodes pour forcer la synchronisation

import { useState, useEffect, useCallback, useRef } from 'react';
import { db } from '../services/db';
import { SyncEngine } from '../services/syncEngine';
import { MutationRecord } from '../types/offline';

interface OfflineSyncState {
  online: boolean;
  pendingCount: number;
  syncError: string | null;
  lastSyncAt: number | null;
}

interface OfflineSyncActions {
  forceSync: () => Promise<void>;
  enqueueMutation: (mutation: Omit<MutationRecord, 'id' | 'status' | 'attempts' | 'max_attempts' | 'created_at' | 'updated_at'>) => Promise<string>;
}

export function useOfflineSync(): [OfflineSyncState, OfflineSyncActions] {
  const [state, setState] = useState<OfflineSyncState>(() => ({
    online: navigator.onLine,
    pendingCount: 0,
    syncError: null,
    lastSyncAt: null,
  }));

  const syncEngineRef = useRef<SyncEngine | null>(null);

  // Initialisation du moteur de synchronisation
  useEffect(() => {
    syncEngineRef.current = new SyncEngine();
    const cleanup = syncEngineRef.current.start();

    // Mise à jour du compteur d'opérations en attente périodiquement
    const updatePending = async () => {
      const count = await db.mutationsQueue.where('status').equals('pending').count();
      setState(prev => ({ ...prev, pendingCount: count }));
    };

    const interval = setInterval(updatePending, 5000);

    return () => {
      cleanup();
      clearInterval(interval);
    };
  }, []);

  // Écouteurs réseau
  useEffect(() => {
    const updateOnline = () => {
      setState(prev => ({ ...prev, online: navigator.onLine }));
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
    };
  }, []);

  // Calcul du dernier sync via syncStatus
  useEffect(() => {
    const loadLastSync = async () => {
      const status = await db.syncStatus.get('global');
      setState(prev => ({ ...prev, lastSyncAt: status?.last_sync_at || null }));
    };
    loadLastSync();
    // Recharge le dernier timestamp de sync à chaque écriture dans la table syncStatus
    const unsubscribe = (db.syncStatus.hook as any)('updating', () => void loadLastSync());
    return unsubscribe;
  }, []);

  const forceSync = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, syncError: null }));
      if (syncEngineRef.current) {
        await syncEngineRef.current.forceDrain();
        // Mise à jour du compteur après drain
        const count = await db.mutationsQueue.where('status').equals('pending').count();
        setState(prev => ({ ...prev, pendingCount: count }));
        }
    } catch (error) {
      setState(prev => ({ ...prev, syncError: error instanceof Error ? error.message : String(error) }));
    }
  }, []);

  const enqueueMutation = useCallback(async (mutation: Omit<MutationRecord, 'id' | 'status' | 'attempts' | 'max_attempts' | 'created_at' | 'updated_at'>) => {
    try {
      if (syncEngineRef.current) {
        const id = await syncEngineRef.current.enqueue(mutation);
        // Mise à jour immédiate du compteur
        const count = await db.mutationsQueue.where('status').equals('pending').count();
        setState(prev => ({ ...prev, pendingCount: count }));
        return id;
      }
      throw new Error('Sync engine not initialized');
    } catch (error) {
      setState(prev => ({ ...prev, syncError: error instanceof Error ? error.message : String(error) }));
      throw error;
    }
  }, []);

  return [state, { forceSync, enqueueMutation }];
}
