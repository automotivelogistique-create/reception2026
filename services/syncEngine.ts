// Moteur de synchronisation unifié pour tous les modules
// Gère l'envoi des mutations en attente, le batch processing, la résolution des conflits et le polling périodique

import { db } from './db';
import { MutationRecord, SyncRoute } from '../types/offline';
import { generateId } from '../utils/idGenerator';

export class SyncEngine {
  private processing = false;
  private readonly POLL_INTERVAL_MS = 30_000;
  private readonly INITIAL_BACKOFF_MS = 1_000;
  private readonly MAX_BACKOFF_MS = 30_000;
  private readonly MAX_RETRIES = 5;
  private readonly CONFLICT_MERGE_WINDOW_MS = 3_000;
  private timer: ReturnType<typeof setInterval> | null = null;
  private backgroundSyncSupported: boolean;

  constructor() {
    this.backgroundSyncSupported = 'serviceWorker' in navigator && 'SyncManager' in window;
  }

  // Démarre le moteur - écoute les événements réseau et le polling périodique
  start(): () => void {
    const cleanupNetwork = this.setupNetworkListeners();
    const cleanupVisibility = this.setupVisibilityListeners();
    this.timer = setInterval(() => this.processBatch(), this.POLL_INTERVAL_MS);

    return () => {
      cleanupNetwork();
      cleanupVisibility();
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
    };
  }

  // Enregistre une mutation dans la file d'attente Dexie
  async enqueue(mutation: Omit<MutationRecord, 'id' | 'status' | 'attempts' | 'created_at' | 'updated_at'>): Promise<string> {
    const id = generateId();
    const now = Date.now();
    const record: MutationRecord = {
      id,
      ...mutation,
      status: 'pending',
      attempts: 0,
      max_attempts: this.MAX_RETRIES,
      created_at: now,
      updated_at: now,
    };
    await db.mutationsQueue.add(record);
    // Déclenche le traitement immédiat si possible
    if (!this.processing && navigator.onLine) {
      this.processBatch();
    }
    return id;
  }

  // Traite un batch de mutations en attente (appelée automatiquement ou manuellement)
  async processBatch(): Promise<{ success: number; failed: number }> {
    if (this.processing) return { success: 0, failed: 0 };
    this.processing = true;
    let success = 0;
    let failed = 0;
    try {
      const mutations = await db.mutationsQueue
        .where('status').equals('pending')
        .sortBy('created_at');

      for (const mutation of mutations) {
        try {
          await this.sendMutation(mutation);
          // Mise à jour optimiste de l'entrée
          await db.mutationsQueue.update(mutation.id, { status: 'processing' });
        } catch (error) {
          // Incrémentation des tentatives
          const attempts = Math.min(mutation.attempts + 1, mutation.max_attempts);
          await db.mutationsQueue.update(mutation.id, {
            attempts,
            error_message: error instanceof Error ? error.message : String(error),
            updated_at: Date.now(),
          });
          failed++;
          if (attempts >= this.MAX_RETRIES) {
            await db.mutationsQueue.update(mutation.id, { status: 'failed' });
          }
        }
      }
    } finally {
      this.processing = false;
    }
    return { success, failed };
  }

  // Force un drain immédiat (utilisable via l'UI)
  async forceDrain(): Promise<void> {
    await this.processBatch();
  }

  // Envoie une mutation au backend approprié
  private async sendMutation(mutation: MutationRecord): Promise<any> {
    const { http_method, endpoint, route, payload } = mutation;
    const baseUrl = route === 'fastapi'
      ? `${window.location.origin}/api`
      : `${window.location.origin}/prep/api`;
    const url = `${baseUrl}${endpoint}`;

    const headers = new Headers();
    headers.set('Content-Type', 'application/json');
    headers.set('Accept', 'application/json');
    if (mutation.id) {
      headers.set('Idempotency-Key', mutation.id);
    }
    if (this.backgroundSyncSupported) {
      // Prépare pour Background Sync API
      headers.set('Background-Sync', 'true');
    }

    const options: RequestInit = {
      method: http_method,
      headers,
      body: JSON.stringify(payload),
      credentials: 'same-origin',
    };

    const response = await fetch(url, options);
    if (!response.ok) {
      // Laisse la mutation dans la queue pour nouvelle tentative
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    // Supprime l'entrée de la queue après ACK succès
    await db.mutationsQueue.delete(mutation.id);
    return response.json();
  }

  // Écouteurs réseau
  private setupNetworkListeners(): () => void {
    const handleOnline = () => {
      if (!this.processing) this.processBatch();
    };
    const handleOffline = () => {
      // Continue le polling en mode offline pour maintenir l'état
      this.processBatch();
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }

  // Écouteurs visibilité
  private setupVisibilityListeners(): () => void {
    const handleVisibility = () => {
      if (!document.hidden && !this.processing && navigator.onLine) {
        this.processBatch();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }

  // Résolution des conflits entre état local et serveur
  resolveConflicts(entityType: string, serverSnapshot: any, localSnapshot: any): any {
    // Détermine si le snapshot local est suffisamment récent pour être conservé
    const localUpdated = localSnapshot?.updated_at || 0;
    const serverUpdated = serverSnapshot?.updated_at || 0;
    const diff = Math.abs(localUpdated - serverUpdated);

    if (diff <= this.CONFLICT_MERGE_WINDOW_MS) {
      // Fusion : conserve les modifications les plus récentes et applique les autres
      return { ...serverSnapshot, ...localSnapshot, updated_at: Math.max(localUpdated, serverUpdated) };
    } else {
      // Server-wins : le serveur a le dernier mot
      return serverSnapshot;
    }
  }
}
