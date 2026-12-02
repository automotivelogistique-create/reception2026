import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Header } from './components/Header';
import { ImportModal } from './components/ImportModal';
import { CreateOrderModal } from './components/CreateOrderModal';
import { ExclusionsView } from './components/ExclusionsView';
import { OrderList } from './components/OrderList';
import { PickingList } from './components/PickingList';
import { ShortageReport } from './components/ShortageReport';
import { Dashboard } from './components/Dashboard';
import { Settings } from './components/Settings';
import { Messaging } from './components/Messaging';
import { Login } from './components/Login';
import { ManufacturingOrder, PreparationLog, TimerState, ShortageStatus, Material, ReceptionData, UserRole, PermissionConfig, DEFAULT_PERMISSIONS, User, OrderPriority, UserPreferences, ReplenishmentLog, GlobalSettings, Message, IgnoredMaterial } from './types';
import { Boxes } from 'lucide-react';
import { OrderRequestQueue } from './utils/requestQueue';
import { db } from '../services/db';
import { useOfflineSync } from '../hooks/useOfflineSync';
import { SyncStatusBadge } from '../components/SyncStatusBadge';
import { generateId } from '../utils/idGenerator';
import type { ManufacturingOrderRecord } from '../types/offline';
import { ValidationLockProvider } from './contexts/ValidationLockContext';

const ROLE_MAP: Record<string, UserRole> = {
  Administrateur: 'admin',
  Superviseur: 'supervisor',
  Magasinier: 'warehouse',
  Portail: 'portal',
};

interface PreparationModuleProps {
  serverUrl?: string;
  platformUser?: string;
  platformRole?: string;
  onExit: () => void;
}

const generateUUID = () => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    try { return crypto.randomUUID(); } catch (e) { }
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
    const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

export const PreparationModule: React.FC<PreparationModuleProps> = ({ serverUrl: defaultServerUrl, platformUser, platformRole, onExit }) => {
  // Priorité : prop explicite > build-time env (Docker same-origin /prep/api) >
  // localStorage (URL APK mobile) > localhost fallback.
  // => évite qu'une URL localStorage obsolète (ex: http://localhost:3025) casse le
  //    SSE en cross-origin dans l'environnement Docker.
  const [serverUrl, setServerUrl] = useState(() => {
    const envDefault = (import.meta.env.VITE_PREP_API_URL as string | undefined) && (import.meta.env.VITE_PREP_API_URL as string).trim();
    const stored = typeof window !== 'undefined' ? localStorage.getItem('optipick_server_url') : null;
    return defaultServerUrl || envDefault || stored || 'http://localhost:3025';
  });
  // apiBaseUrl ajoute automatiquement /api pour les URLs personnalis�es (APK mobile)
  // useMemo + useRef pour stabiliser l'URL SSE et �viter les reconnexions parasites
  const apiBaseUrl = useMemo(() =>
    serverUrl.startsWith('http') ? `${serverUrl.replace(/\/+$/, '')}/api` : serverUrl
  , [serverUrl]);
  const apiBaseUrlRef = useRef(apiBaseUrl);
  apiBaseUrlRef.current = apiBaseUrl;

  const [isAuthenticated, setIsAuthenticated] = useState(!!platformUser);
  const [currentUser, setCurrentUser] = useState<User | null>(() => platformUser ? {
    id: `platform-${platformUser}`,
    username: platformUser,
    password: '',
    role: ROLE_MAP[platformRole || ''] || 'warehouse',
    fullName: platformUser,
    preferences: {}
  } : null);
  const [users, setUsers] = useState<User[]>([]);
  const [orders, setOrders] = useState<ManufacturingOrder[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [currentView, setCurrentView] = useState<'picking' | 'shortages' | 'dashboard' | 'settings' | 'messaging' | 'exclusions'>(platformRole === 'Magasinier' ? 'picking' : 'dashboard');
  const [isKioskMode, setIsKioskMode] = useState(false);
  const [isRealtimeSynced, setIsRealtimeSynced] = useState(false);
  const [lastEventTs, setLastEventTs] = useState(0);

  const [permissions, setPermissions] = useState<Record<UserRole, PermissionConfig>>(DEFAULT_PERMISSIONS);
  const [ignoredMaterials, setIgnoredMaterials] = useState<IgnoredMaterial[]>([]);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings>({
    timePerLine: 2,
    enableLaunchDate: false,
    launchDateLabel: 'Date Lancement',
    enableUap: false,
    uapLabel: 'UAP',
    uapList: [],
    showScoreGlobal: false,
    showRapidity: false,
    showPrecision: false,
    showAttendance: false,
    showCadence: false
  });

  const hasPushedInitialSettings = React.useRef(false);
  const saveIgnoredRef = React.useRef(false);
  const isSavingIgnoredRef = React.useRef(false);
  const saveGenerationRef = React.useRef(0);
  const lastLocalSaveTimestamp = React.useRef<Record<string, number>>({});
  const currentUserRef = React.useRef(currentUser);
  currentUserRef.current = currentUser;
  const fallbackTimerRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const sseErrorTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = React.useRef(true);
  const syncInProgressRef = React.useRef(false);
  const pendingSavesRef = React.useRef<Set<string>>(new Set());
  const orderVersionsRef = React.useRef<Record<string, string>>({});
  const requestQueueRef = React.useRef(new OrderRequestQueue());
  const [syncState, syncActions] = useOfflineSync();

  // Adopte l'utilisateur OptiPick existant (si son username correspond à celui
  // de la plateforme) dès que la liste des utilisateurs est chargée.
  useEffect(() => {
    if (platformUser && users.length > 0) {
      const match = users.find(u => u.username.toLowerCase() === platformUser.toLowerCase());
      if (match && currentUserRef.current?.id !== match.id) {
        setCurrentUser(match);
        localStorage.setItem('optipick_session', JSON.stringify(match));
      }
    }
  }, [users, platformUser]);

  const syncFromBackend = useCallback(async () => {
    try {
      const response = await fetch(`${apiBaseUrl}/sync`, { cache: 'no-store' });
      if (response.ok) {
        const data = await response.json();

        // 1. Sync Orders - Merge with local state to preserve pending saves (e.g. during Excel import)
        setOrders(prevOrders => {
          // Map backend orders with local overrides
          const backendIds = new Set(data.orders.map((o: ManufacturingOrder) => o.id));
          const backendOrders = data.orders.map((newOrder: ManufacturingOrder) => {
            const localOrder = prevOrders.find(o => o.id === newOrder.id);
            if (!localOrder) return newOrder;
            // PRÉSERVER l'état local pour les changements récents (< 3s) pour éviter
            // que le polling 3s écrase une validation/quantité avant la synchro backend
            const now = Date.now();
            const lastSave = lastLocalSaveTimestamp.current[newOrder.id] || 0;
            const isRecentLocalChange = (now - lastSave) < 3000;
            if (isRecentLocalChange) {
              return { ...newOrder, ...localOrder, timer: newOrder.timer };
            }
            // Preserve local timer ONLY if this user is the one operating this order
            const isCurrentUserOperating = currentUserRef.current && localOrder.assignedToUserId === currentUserRef.current.id;
            const isLocallyActive = localOrder.timer.status === 'running' || localOrder.timer.status === 'paused';
            if (isCurrentUserOperating && isLocallyActive) {
              return { ...newOrder, timer: localOrder.timer };
            }
            // Preserve assignedToUserId ONLY if this user owns the timer (active work in progress)
            // to prevent the 3s polling from reverting a recent self-assignment
            if (isCurrentUserOperating && localOrder.assignedToUserId !== newOrder.assignedToUserId) {
              return { ...newOrder, assignedToUserId: localOrder.assignedToUserId };
            }
            return newOrder;
          });

          // Keep local-only orders that haven't been saved to backend yet (import in progress)
          const localPendingOrders = prevOrders.filter(o => !backendIds.has(o.id));

          return [...backendOrders, ...localPendingOrders];
        });
        if (data.settings && Object.keys(data.settings).length > 0) {
          setGlobalSettings(prev => ({ ...prev, ...data.settings }));
        } else if (currentUserRef.current?.role === 'admin' && !hasPushedInitialSettings.current) {
          // Si le serveur est vide (première install ou reset) et que je suis admin avec des settings locaux, je les pousse.
          // Avoid infinite loops by checking ref
          console.log("Auto-pushing local settings to server...");
          hasPushedInitialSettings.current = true;
          // On utilise la valeur courante de globalSettings (qui vient du localStorage au mount)
          fetch(`${apiBaseUrl}/settings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(globalSettings)
          }).catch(e => console.error("Auto-push settings failed", e));
        }

        // 3. Sync Permissions
        if (data.permissions && Object.keys(data.permissions).length > 0) {
          setPermissions(prev => ({ ...prev, ...data.permissions }));
        }

        setUsers(data.users);
        // 4. Sync current user preferences from server
        if (currentUserRef.current && data.users) {
          const serverUser = data.users.find((u: any) => u.id === currentUserRef.current.id);
          if (serverUser && serverUser.preferences) {
            const merged = { ...currentUserRef.current, preferences: { ...serverUser.preferences } };
            setCurrentUser(merged);
            localStorage.setItem('optipick_session', JSON.stringify(merged));
          }
        }
        setMessages(data.messages);
      }
    } catch (e) {
      console.warn("Backend local injoignable, passage en mode lecture seule.");
    }
  }, [serverUrl]); // Removed currentUser (use currentUserRef), selectedOrderId (display-only)

  const syncFromBackendRef = React.useRef(syncFromBackend);
  syncFromBackendRef.current = syncFromBackend;

  useEffect(() => {
    if (!mountedRef.current || syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    syncFromBackendRef.current().finally(() => { syncInProgressRef.current = false; }).catch(e => 
      console.error('[SYNC] init failed', { error: e.message, stack: e.stack })
    );
  }, []);

  // Initial Load of Session
  useEffect(() => {
    const savedSettings = localStorage.getItem('optipick_global_settings');
    if (savedSettings) try { setGlobalSettings(prev => ({ ...prev, ...JSON.parse(savedSettings) })); } catch (e) { }

    if (!platformUser) {
      const sessionUser = localStorage.getItem('optipick_session');
      if (sessionUser) {
        if (!currentUser) { // Only set if not already set (rehydratation)
          const userObj = JSON.parse(sessionUser);
          setCurrentUser(userObj);
          setIsAuthenticated(true);
          setCurrentView(userObj.role === 'warehouse' ? 'picking' : 'dashboard');
        }
      }
    }
  }, []); // Run ONCE on mount

  // Fetch ignored materials from backend on mount
  useEffect(() => {
    fetch(`${apiBaseUrl}/ignored-materials`, { cache: 'no-store' })
      .then(res => res.ok ? res.json() : [])
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          setIgnoredMaterials(data);
        }
      })
      .catch(() => {});
  }, []);

  // Save ignored materials to backend whenever they change
  useEffect(() => {
    if (!saveIgnoredRef.current) {
      saveIgnoredRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      isSavingIgnoredRef.current = true;
      fetch(`${apiBaseUrlRef.current}/ignored-materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ignoredMaterials)
      }).finally(() => {
        setTimeout(() => { isSavingIgnoredRef.current = false; }, 3000);
      }).catch(e => console.error("Erreur sauvegarde exclusions", e));
    }, 3000);
    return () => clearTimeout(timer);
  }, [ignoredMaterials]);

  // === SSE (Server-Sent Events) for real-time sync ===
  useEffect(() => {
    mountedRef.current = true;

    const sseUrl = currentUser?.role === 'warehouse' && currentUser?.id
      ? `${apiBaseUrlRef.current}/events?scope=mine&userId=${encodeURIComponent(currentUser.id)}`
      : `${apiBaseUrlRef.current}/events`;
    const events = new EventSource(sseUrl);

    events.addEventListener('connected', () => {
      if (!mountedRef.current) return;
      setIsRealtimeSynced(true);
      if (fallbackTimerRef.current) { clearInterval(fallbackTimerRef.current); fallbackTimerRef.current = null; }
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
    });

    events.addEventListener('heartbeat', () => {
      if (!mountedRef.current) return;
      setIsRealtimeSynced(true);
      if (fallbackTimerRef.current) { clearInterval(fallbackTimerRef.current); fallbackTimerRef.current = null; }
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
    });

    events.addEventListener('orders', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.orders) {
          setOrders(prevOrders => {
            const backendIds = new Set(data.orders.map((o: ManufacturingOrder) => o.id));
            const backendOrders = data.orders.map((newOrder: ManufacturingOrder) => {
              const localOrder = prevOrders.find(o => o.id === newOrder.id);
              if (!localOrder) return newOrder;

              // ── PROTECTION: Ne pas écraser un ordre avec save en vol ou récent ──
              const isPending = pendingSavesRef.current.has(newOrder.id);
              const now = Date.now();
              const lastSave = lastLocalSaveTimestamp.current[newOrder.id] || 0;
              const isRecentLocal = (now - lastSave) < 3000;
              if (isPending || isRecentLocal) {
                return {
                  ...newOrder,
                  materials: localOrder.materials,
                  timer: localOrder.timer
                };
              }

              // SMART MERGE: Pr�server r�f�rence si pas de changement significatif
              const hasSignificantChange =
                localOrder.status !== newOrder.status ||
                localOrder.assignedToUserId !== newOrder.assignedToUserId ||
                localOrder.isBlocked !== newOrder.isBlocked ||
                // Timer : seulement si changement significatif (>1s)
                Math.abs((localOrder.timer?.seconds || 0) - (newOrder.timer?.seconds || 0)) > 1 ||
                // Materials : comparer pickedQuantity et isValidated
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

              if (!hasSignificantChange) return localOrder; // Pr�server r�f�rence !

              // Merge intelligent existant pour timer...
              const cu = currentUserRef.current;
              const isCurrentUserOperating = cu && localOrder.assignedToUserId === cu.id;
              const isLocallyActive = localOrder.timer && (localOrder.timer.status === 'running' || localOrder.timer.status === 'paused');
              if (isCurrentUserOperating && isLocallyActive) return { ...newOrder, timer: localOrder.timer };
              if (isCurrentUserOperating && localOrder.assignedToUserId !== newOrder.assignedToUserId) {
                return { ...newOrder, assignedToUserId: localOrder.assignedToUserId };
              }
              return newOrder;
            });
            const localPendingOrders = prevOrders.filter(o => !backendIds.has(o.id));
            return [...backendOrders, ...localPendingOrders];
          });
        }
        if (data && data.settings) setGlobalSettings(prev => ({ ...prev, ...data.settings }));
        if (data && data.users) setUsers(data.users);
        if (data && data.messages) setMessages(data.messages);
      } catch (err) { console.warn('SSE parse error:', err); }
    });

    events.addEventListener('users', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.users) setUsers(data.users);
      } catch (err) { console.warn('SSE users error:', err); }
    });

    events.addEventListener('messages', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.messages) setMessages(data.messages);
      } catch (err) { console.warn('SSE messages error:', err); }
    });

    events.addEventListener('settings', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.settings) setGlobalSettings(prev => ({ ...prev, ...data.settings }));
      } catch (err) { console.warn('SSE settings error:', err); }
    });

    events.addEventListener('ignored-materials', (e) => {
      if (!mountedRef.current) return;
      if (isSavingIgnoredRef.current) return; // Skip if we're currently saving (prevents loop)
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        const ignored = (data as any).ignored_materials || data.ignoredMaterials || [];
        if (Array.isArray(ignored)) {
          // Deep comparison to prevent unnecessary updates
          const current = ignoredMaterials;
          const changed = current.length !== ignored.length ||
            ignored.some((item, i) => item.code !== current[i]?.code ||
              item.designation !== current[i]?.designation);
          if (changed) setIgnoredMaterials(ignored);
        }
      } catch (err) { console.warn('SSE ignored-materials error:', err); }
    });

    events.addEventListener('permissions', (e) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.permissions) setPermissions(data.permissions);
      } catch (err) { console.warn('SSE permissions error:', err); }
    });

    events.onerror = () => {
      if (!mountedRef.current) return;
      setIsRealtimeSynced(false);
      if (sseErrorTimeoutRef.current) { clearTimeout(sseErrorTimeoutRef.current); sseErrorTimeoutRef.current = null; }
      sseErrorTimeoutRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        console.warn('SSE connection lost, enabling fallback polling (30s)');
        if (!fallbackTimerRef.current) {
          fallbackTimerRef.current = setInterval(() => {
            if (!mountedRef.current || syncInProgressRef.current) return;
            syncInProgressRef.current = true;
            syncFromBackendRef.current().finally(() => { syncInProgressRef.current = false; }).catch(e => 
              console.error('[SYNC] fallback failed', { error: e.message })
            );
          }, 30000);
        }
      }, 15000); // 15s debounce before enabling fallback polling
    };

    return () => {
      mountedRef.current = false;
      events.close();
      if (fallbackTimerRef.current) clearInterval(fallbackTimerRef.current);
      if (sseErrorTimeoutRef.current) clearTimeout(sseErrorTimeoutRef.current);
      fallbackTimerRef.current = null;
      sseErrorTimeoutRef.current = null;
    };
  }, [apiBaseUrl]);

  // === Dexie offline recovery: rehydrate manufacturingOrders from IndexedDB on mount ===
  useEffect(() => {
    if (!navigator.onLine) return; // No point recovering while offline — let server handle it
    void db.manufacturingOrders.toArray().then(localOrders => {
      if (localOrders.length > 0 && mountedRef.current) {
        console.log(`[OfflineRecovery] Restored ${localOrders.length} local OF snapshots`);
        setOrders(prev => {
          const backendIds = new Set(prev.map(o => o.id));
          const merged = localOrders
            .filter(lo => !backendIds.has(lo.id)) // skip orders already from server
            .map(lo => ({
              ...lo,
              id: lo.id,
              workOrderNumber: lo.workOrderNumber || '',
              status: (lo.status as any) || 'pending',
              assignedToUserId: lo.assignedToUserId || '',
              materials: lo.materials || [],
              timer: lo.timer || { seconds: 0, status: 'paused' },
              updated_at: lo.updated_at,
            }));
          return [...prev, ...merged];
        });
      }
    }).catch(e => console.error('[OfflineRecovery] Failed', e));

    // Auto-drain queued mutations when online
    const drainOnOnline = () => {
      if (navigator.onLine && syncActions) {
        void syncActions.forceSync().catch(e => console.error('[OfflineDrain] Error', e));
      }
    };
    window.addEventListener('online', drainOnOnline);
    // Initial drain attempt
    if (navigator.onLine) drainOnOnline();
    return () => window.removeEventListener('online', drainOnOnline);
  }, []);

  const saveOrderToBackend = async (order: ManufacturingOrder, retries = 3) => {
    // Enregistrer le timestamp AVANT la tentative de sauvegarde pour protéger
    // l'état local contre le polling syncFromBackend pendant la sauvegarde asynchrone
    if (order?.id) {
      lastLocalSaveTimestamp.current[order.id] = Date.now();
    }
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const res = await fetch(`${apiBaseUrl}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(order)
        });
        if (res.ok) return;
        console.error(`Sauvegarde OF échouée (tentative ${attempt + 1}/${retries}):`, res.status);
      } catch (e) {
        console.error(`Erreur réseau sauvegarde OF (tentative ${attempt + 1}/${retries}):`, e);
      }
      if (attempt < retries - 1) await new Promise(r => setTimeout(r, 2000));
    }
    console.error("Échec sauvegarde OF après toutes les tentatives");
  };

  const saveOrderWithSnapshot = async (
    updatedOrder: ManufacturingOrder,
    previousOrder: ManufacturingOrder
  ) => {
    const orderId = updatedOrder.id;

    // 1. Marquer comme "en vol"
    pendingSavesRef.current.add(orderId);
    lastLocalSaveTimestamp.current[orderId] = Date.now();

    try {
      const result = await requestQueueRef.current.enqueue(orderId, () =>
        fetch(`${apiBaseUrlRef.current}/orders`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedOrder)
        })
      );

      if (result && result.ok) {
        // Succès: enregistrer la version serveur et écrire snapshot local dans Dexie
        orderVersionsRef.current[orderId] = result.updatedAt;
        lastLocalSaveTimestamp.current[orderId] = Date.now();
        void db.manufacturingOrders.put({
          id: orderId,
          workOrderNumber: updatedOrder.workOrderNumber || '',
          status: updatedOrder.status as any || 'pending',
          assignedToUserId: updatedOrder.assignedToUserId || '',
          updated_at: Date.now(),
          materials: updatedOrder.materials,
          timer: updatedOrder.timer,
        });
      } else {
        // Échec: rollback + persister mutation dans Dexie pour retry via SyncEngine
        console.error(`[SAVE] Échec sauvegarde OF ${orderId}, rollback`);
        setOrders((prev) => prev.map((o) => (o.id === orderId ? previousOrder : o)));
        void syncActions.enqueueMutation({
          type: 'order_save',
          entity_type: 'manufacturing_order',
          entity_id: orderId,
          http_method: 'POST',
          endpoint: '/orders',
          route: 'express',
          payload: JSON.parse(JSON.stringify(updatedOrder)),
        });
        // also persist snapshot for local recovery
        void db.manufacturingOrders.add({
          id: orderId,
          workOrderNumber: updatedOrder.workOrderNumber || '',
          status: updatedOrder.status as any || 'pending',
          assignedToUserId: updatedOrder.assignedToUserId || '',
          updated_at: Date.now(),
          materials: updatedOrder.materials,
          timer: updatedOrder.timer,
        }).catch(() => {}); // ignore duplicate key — will update below
        void db.manufacturingOrders.put({
          id: orderId,
          workOrderNumber: updatedOrder.workOrderNumber || '',
          status: updatedOrder.status as any || 'pending',
          assignedToUserId: updatedOrder.assignedToUserId || '',
          updated_at: Date.now(),
          materials: updatedOrder.materials,
          timer: updatedOrder.timer,
        });
      }
    } catch (e) {
      console.error(`[SAVE] Erreur réseau OF ${orderId}:`, e);
      setOrders((prev) => prev.map((o) => (o.id === orderId ? previousOrder : o)));
      // Persister mutation dans Dexie pour retry ultérieur via SyncEngine
      void syncActions.enqueueMutation({
        type: 'order_save',
        entity_type: 'manufacturing_order',
        entity_id: orderId,
        http_method: 'POST',
        endpoint: '/orders',
        route: 'express',
        payload: JSON.parse(JSON.stringify(updatedOrder)),
      });
      void db.manufacturingOrders.put({
        id: orderId,
        workOrderNumber: updatedOrder.workOrderNumber || '',
        status: updatedOrder.status as any || 'pending',
        assignedToUserId: updatedOrder.assignedToUserId || '',
        updated_at: Date.now(),
        materials: updatedOrder.materials,
        timer: updatedOrder.timer,
      });
    } finally {
      pendingSavesRef.current.delete(orderId);
    }
  };

  const deleteOrderFromBackend = async (id: string, retries = 3) => {
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        const res = await fetch(`${apiBaseUrl}/orders/${id}`, { method: 'DELETE' });
        if (res.ok) return;
        console.error(`Suppression OF échouée (tentative ${attempt + 1}/${retries}):`, res.status);
      } catch (e) {
        console.error(`Erreur réseau suppression OF (tentative ${attempt + 1}/${retries}):`, e);
      }
      if (attempt < retries - 1) await new Promise(r => setTimeout(r, 2000));
    }
    console.error("Échec suppression OF après toutes les tentatives");
  };

  const handleDeleteOrders = (ids: string[]) => {
    setOrders(prev => prev.filter(o => !ids.includes(o.id)));
    ids.forEach(id => deleteOrderFromBackend(id));
  };

  const handleUpdateOrder = (orderId: string, updates: Partial<ManufacturingOrder>) => {
    setOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const updated = {
          ...o,
          ...updates,
          updatedAt: new Date().toISOString(),
          updatedBy: currentUser?.username || currentUser?.fullName || ''
        };
        saveOrderToBackend(updated);
        return updated;
      }
      return o;
    }));
  };

  // Added handleSavePreferences to manage user-specific UI preferences
  const handleSavePreferences = (prefs: UserPreferences) => {
    if (!currentUser) return;
    const updatedUser = { ...currentUser, preferences: prefs };
    setCurrentUser(updatedUser);
    localStorage.setItem('optipick_session', JSON.stringify(updatedUser));
    // Persist user preferences to backend (SQL Server or JSON)
    fetch(`${apiBaseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updatedUser)
    }).catch(e => console.error("Erreur sauvegarde préférences", e));
  };



  const handleSendMessage = async (receiverId: string, content: string, type: 'text' | 'image' = 'text') => {
    if (!currentUser) return;
    const newMessage: Message = {
      id: generateUUID(),
      senderId: currentUser.id,
      receiverId,
      content,
      type,
      timestamp: new Date().toISOString(),
      isRead: false
    };
    try {
      await fetch(`${apiBaseUrl}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newMessage)
      });
      syncFromBackend();
    } catch (e) { console.error("Erreur message", e); }
  };

  const handleMarkAsRead = async (senderId: string) => {
    if (!currentUser) return;
    // Mark all messages from senderId to currentUser as read
    const updatedMessages = messages.map(msg => {
      if (msg.senderId === senderId && msg.receiverId === currentUser.id && !msg.isRead) {
        return { ...msg, isRead: true };
      }
      return msg;
    });

    // Update local state immediately for better UX
    setMessages(updatedMessages);

    // Persist to backend
    try {
      await fetch(`${apiBaseUrl}/messages/mark-read`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ senderId, receiverId: currentUser.id })
      });
    } catch (e) { console.error("Erreur marquage lu", e); }
  };

  // ... Reste de la logique Timer et Permissions identique ...

  // REMOVED LOCAL TICK INTERVAL - Now handled by visual components using lastStartTime
  /* 
  useEffect(() => { ... }, [currentUser]); 
  */

  // Pause automatique si on quitte la fiche de préparation (Magasinier)
  // Fonction explicite pour pauser les ordres courants (remplace le useEffect)
  const pauseMyRunningOrders = () => {
    if (currentUser?.role === 'warehouse') {
      setOrders(prev => {
        let updated = false;
        const next = prev.map(o => {
          if (o.assignedToUserId && currentUser && o.assignedToUserId.toLowerCase() === currentUser.id.toLowerCase() && o.timer.status === 'running') {
            updated = true;
            // Calculate elapsed time before pausing
            let additionalSeconds = 0;
            if (o.timer.lastStartTime) {
              const start = new Date(o.timer.lastStartTime).getTime();
              const now = Date.now();
              additionalSeconds = Math.floor((now - start) / 1000);
            }
            const newSeconds = o.timer.seconds + additionalSeconds;

            const pausedOrder = {
              ...o,
              timer: {
                ...o.timer,
                status: 'paused' as any,
                seconds: newSeconds,
                lastStartTime: undefined
              }
            };
            saveOrderToBackend(pausedOrder);
            return pausedOrder;
          }
          return o;
        });
        return updated ? next : prev;
      });
    }
  };

  /* REMOVED OLD USEEFFECT to avoid race conditions and side-effects.
 Logic is now in handleBackToOrderList and handleViewChange.
*/

  // Centralized handler for order selection to enforce pause on switch
  const handleSelectOrder = (newId: string | null) => {
    // If we are already working on an order (running) and switch, we must pause
    if (currentUser?.role === 'warehouse') {
      pauseMyRunningOrders();
    }
    setSelectedOrderId(newId);
  };

  // Best-effort pause on window close/reload
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (currentUser?.role === 'warehouse') {
        // We cannot perform async fetch here reliably, but we can try navigator.sendBeacon
        // Or at least trust that syncFromBackend might catch the 'idle' state eventually if we had a heartbeat
        // For now, simpler approach: just call the pause logic synchronously, though fetch might be cancelled.
        pauseMyRunningOrders();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [currentUser]);

  const handleImport = async (newOrders: ManufacturingOrder[]) => {
    setOrders(prev => [...prev, ...newOrders]);
    for (const order of newOrders) {
      await saveOrderToBackend(order);
    }
  };

  const handleImportReceptions = async (receptions: ReceptionData[]) => {
    setOrders(prev => {
      const updated = prev.map(order => {
        let hasChanges = false;
        const updatedMaterials = order.materials.map(mat => {
          const matching = receptions.find(r => r.materialCode.toLowerCase() === mat.materialCode.toLowerCase());
          if (matching) {
            hasChanges = true;
            return {
              ...mat,
              receivedQuantity: (mat.receivedQuantity || 0) + matching.receivedQty,
              importPackageNum: matching.packageNum
            };
          }
          return mat;
        });

        if (hasChanges) {
          const updatedOrder = { ...order, materials: updatedMaterials };
          saveOrderToBackend(updatedOrder);
          return updatedOrder;
        }
        return order;
      });
      return updated;
    });
  };

  const handleCreateOrder = async (order: ManufacturingOrder) => {
    setOrders(prev => [...prev, order]);
    await saveOrderToBackend(order);
  };

  const handleAddUser = async (u: Omit<User, 'id'>) => {
    const newUser: User = { ...u, id: generateUUID() };
    await fetch(`${apiBaseUrl}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newUser)
    });
    syncFromBackend();
  };

  const handleDeleteUser = async (id: string) => {
    await fetch(`${apiBaseUrl}/users/${id}`, { method: 'DELETE' });
    syncFromBackend();
  };

  const handleResetPassword = async (id: string, newPass: string) => {
    const user = users.find(u => u.id === id);
    if (user) {
      const updatedUser = { ...user, password: newPass };
      await fetch(`${apiBaseUrl}/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedUser)
      });
      syncFromBackend();
    }
  };

  const handleRollbackStatus = (id: string) => {
    const o = orders.find(x => x.id === id);
    if (!o) return;

    if (o.status === 'delivered') {
      // De Livré à Terminé
      handleUpdateOrder(id, { status: 'finished' });
    } else if (o.status === 'finished' || o.timer?.status === 'finished') {
      // De Terminé à En cours (Pause)
      handleUpdateOrder(id, {
        status: 'pending',
        timer: { ...o.timer, status: 'paused', lastStartTime: undefined } // Reset start time on rollback
      });
    }
  };

  const handleUpdateGlobalSettings = async (newSettings: GlobalSettings) => {
    setGlobalSettings(newSettings);
    try {
      await fetch(`${apiBaseUrl}/settings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings)
      });
    } catch (e) { console.error("Erreur sauvegarde settings", e); }
  };

  const handleUpdatePermissions = async (role: UserRole, key: keyof PermissionConfig, value: boolean) => {
    setPermissions(prev => {
      const updated = { ...prev, [role]: { ...prev[role], [key]: value } };
      // Save async
      fetch(`${apiBaseUrl}/permissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updated)
      }).catch(e => console.error("Erreur sauvegarde permissions", e));

      return updated;
    });
  };

  const handleUpdateServerUrl = (url: string) => {
    localStorage.setItem('optipick_server_url', url);
    setServerUrl(url);
  };

  const myPermissions = currentUser ? permissions[currentUser.role] : DEFAULT_PERMISSIONS['warehouse'];
  const visibleOrders = useMemo(() => currentUser?.role === 'warehouse' ? orders.filter(o => o.assignedToUserId === currentUser.id && o.status !== 'cancelled') : orders, [orders, currentUser]);


  if (!isAuthenticated || !currentUser) return <Login onLogin={async (u, p) => {
    // Try backend users first
    let user = users.find(usr => usr.username.toLowerCase() === u.toLowerCase() && usr.password === p);
    if (!user) {
      // Fallback local users (mode APK/hors-ligne)
      const fallbackUsers: User[] = [
        { id: 'fallback-admin', username: 'admin', password: '147852', role: 'admin', fullName: 'Administrateur' },
        { id: 'fallback-magasinier', username: 'Magasinier', password: '1234', role: 'warehouse', fullName: 'Magasinier' }
      ];
      user = fallbackUsers.find(usr => usr.username.toLowerCase() === u.toLowerCase() && usr.password === p);
    }
    if (user) { setCurrentUser(user); setIsAuthenticated(true); localStorage.setItem('optipick_session', JSON.stringify(user)); setCurrentView(user.role === 'warehouse' ? 'picking' : 'dashboard'); return true; }
    return false;
  }} onAdminRecovery={async (k) => { if (k === "21122245") { return true; } return false; }} />;

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard': return <div className="h-full overflow-y-auto custom-scrollbar p-6"><Dashboard orders={orders} userPreferences={currentUser.preferences} onSavePreferences={handleSavePreferences} globalSettings={globalSettings} users={users} /></div>;
      case 'settings': return <div className="h-full overflow-y-auto custom-scrollbar p-6"><Settings currentRole={currentUser.role} currentUser={currentUser} permissions={permissions} onUpdatePermissions={handleUpdatePermissions} onResetDefaults={() => { /* TODO: impl reset */ }} users={users} onAddUser={handleAddUser} onDeleteUser={handleDeleteUser} onResetPassword={handleResetPassword} globalSettings={globalSettings} onUpdateGlobalSettings={handleUpdateGlobalSettings} serverUrl={serverUrl} onUpdateServerUrl={handleUpdateServerUrl} /></div>;
      case 'messaging': return <div className="h-full overflow-y-auto custom-scrollbar p-6"><Messaging currentUser={currentUser} users={users} messages={messages} onSendMessage={handleSendMessage} onMarkAsRead={handleMarkAsRead} /></div>;
      case 'exclusions': return <div className="h-full overflow-y-auto custom-scrollbar p-6"><ExclusionsView ignoredMaterials={ignoredMaterials} onUpdateIgnoredMaterials={setIgnoredMaterials} /></div>;
      case 'shortages': return (
        <div className="h-full overflow-hidden p-6">
          <ShortageReport
            orders={orders}
            onUpdateQuantity={(oId, mId, q) => {
              setOrders(prev => prev.map(order => {
                if (order.id !== oId) return order;
                const updated = {
                  ...order,
                  materials: order.materials.map(m => m.id === mId ? { ...m, pickedQuantity: q } : m)
                };
                saveOrderToBackend(updated);
                return updated;
              }));
            }}
            onUpdateShortage={(oId, mId, updates) => {
              setOrders(prev => prev.map(order => {
                if (order.id !== oId) return order;
                const mat = order.materials.find(m => m.id === mId);
                if (!mat) return order;
                let matUpdated = { ...mat, ...updates };
                // If replenishing, add the delta to the main prepared quantity
                if (typeof updates.replenishedQuantity === 'number') {
                  const oldRep = mat.replenishedQuantity || 0;
                  const delta = updates.replenishedQuantity - oldRep;
                  const oldPrepared = mat.pickedQuantity || 0;
                  let history = matUpdated.history || [];
                  if (Math.abs(delta) > 0.001) {
                    const log: PreparationLog = {
                      id: generateUUID(),
                      timestamp: new Date().toISOString(),
                      previousQuantity: oldPrepared,
                      newQuantity: (oldPrepared + delta),
                      userId: currentUser.id,
                      username: currentUser.username
                    };
                    history = [...history, log];
                  }
                  matUpdated = { ...matUpdated, pickedQuantity: (mat.pickedQuantity || 0) + delta, history };
                }
                const updated = { ...order, materials: order.materials.map(m => m.id === mId ? matUpdated : m) };
                saveOrderToBackend(updated);
                return updated;
              }));
            }}
            onBulkUpdateShortage={u => { }}
            onAddMaterial={(oId, m) => { }}
            onResetReceptions={undefined}
            canExport={myPermissions.canExportData}
            canManage={myPermissions.canManageShortages}
            currentUser={currentUser}
          />
        </div>
      );
      case 'picking':
      default: return (
        <div className={`grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8 h-full overflow-hidden ${isKioskMode ? 'p-0' : 'p-6'}`}>
          <div className={`lg:col-span-3 h-full flex flex-col overflow-hidden ${isKioskMode && selectedOrderId ? 'hidden' : (selectedOrderId ? 'hidden lg:flex' : 'flex')}`}>
            {/* Added missing userPreferences and onSavePreferences props to OrderList */}
            <OrderList
              orders={visibleOrders}
              selectedOrderId={selectedOrderId}
              onSelectOrder={handleSelectOrder}
              onDeleteOrder={undefined}
              onDeleteOrders={handleDeleteOrders}
              users={users}
              onAssignOrder={(oId, uId) => handleUpdateOrder(oId, { assignedToUserId: uId })}
              onUpdateOrder={handleUpdateOrder}
              canAssign={currentUser.role === 'admin' || currentUser.role === 'supervisor'}
              globalSettings={globalSettings}
              userPreferences={currentUser.preferences}
              onSavePreferences={handleSavePreferences}
            />
          </div>
          <div className={`${isKioskMode && selectedOrderId ? 'lg:col-span-12 h-full' : 'lg:col-span-9 h-full'} ${selectedOrderId ? 'block' : 'hidden lg:block'} overflow-hidden`}>
            {visibleOrders.find(o => o.id === selectedOrderId) ? (
              <PickingList
                order={visibleOrders.find(o => o.id === selectedOrderId)!}
                onUpdateQuantity={(oId, mId, q) => {
                  setOrders(prev => prev.map(order => {
                    if (order.id !== oId) return order;
                    const previousOrder = order;
                    const mat = order.materials.find(m => m.id === mId);
                    if (!mat || !currentUser) return order;
                    const oldQty = mat.pickedQuantity || 0;
                    const diff = q - oldQty;
                    const newMats = order.materials.map(m => {
                      if (m.id !== mId) return m;
                      let history = m.history || [];
                      if (Math.abs(diff) > 0.001) {
                        const log: PreparationLog = {
                          id: generateUUID(),
                          timestamp: new Date().toISOString(),
                          previousQuantity: oldQty,
                          newQuantity: q,
                          userId: currentUser.id,
                          username: currentUser.username
                        };
                        history = [...history, log];
                      }
                      return { ...m, pickedQuantity: q, history };
                    });
                    const updated = { ...order, materials: newMats };
                    saveOrderWithSnapshot(updated, previousOrder);
                    return updated;
                  }));
                }}
                onToggleValidateMaterial={(oId, mId) => {
                  setOrders(prev => prev.map(order => {
                    if (order.id !== oId) return order;
                    const previousOrder = order;
                    const newMats = order.materials.map(m =>
                      m.id === mId ? { ...m, isValidated: !m.isValidated } : m
                    );
                    const updated = { ...order, materials: newMats };
                    saveOrderWithSnapshot(updated, previousOrder);
                    return updated;
                  }));
                }}
                onUpdateMaterialDetails={(oId, mId, u) => {
                  setOrders(prev => prev.map(order => {
                    if (order.id !== oId) return order;
                    const mat = order.materials.find(m => m.id === mId);
                    if (!mat) return order;
                    const previousOrder = order;

                    const isQuantityChange = u.quantity !== undefined && u.quantity !== mat.quantity;

                    const updatedMat = { ...mat, ...u };

                    if (isQuantityChange) {
                      // Reset shortage-related flags for this material
                      updatedMat.isShortageResolved = false;
                      updatedMat.shortageStatus = 'pending';
                      updatedMat.abandonedQuantity = 0;
                      updatedMat.abandonmentHistory = [];

                      const updatedOrder = {
                        ...order,
                        materials: order.materials.map(m => m.id === mId ? updatedMat : m),
                        status: 'pending' as const,
                        timer: {
                          ...order.timer,
                          status: 'paused' as const,
                          lastStartTime: undefined
                        }
                      };
                      saveOrderWithSnapshot(updatedOrder, previousOrder);
                      return updatedOrder;
                    } else {
                      // SAFEGUARD: Ensure no materials are lost during update
                      const originalMaterialsCount = order.materials?.length ?? 0;

                      const updated = {
                        ...order,
                        materials: order.materials.map(m => m.id === mId ? updatedMat : m)
                      };

                      // SAFEGUARD: Verify materials count preserved
                      if (updated.materials.length < originalMaterialsCount) {
                        console.error("[SAFEGUARD] Material loss detected in validation toggle:", {
                          orderId: order.id,
                          originalCount: originalMaterialsCount,
                          newCount: updated.materials.length
                        });
                      }
                      saveOrderWithSnapshot(updated, previousOrder);
                      return updated;
                    }
                  }));
                }}
                onUpdateTimer={(oId, t) => handleUpdateOrder(oId, { timer: t })}
                onAddMaterial={(oId, m) => {
                  setOrders(prev => prev.map(o => {
                    if (o.id === oId) {
                      const updated = { ...o, materials: [...o.materials, m] };
                      saveOrderToBackend(updated);
                      return updated;
                    }
                    return o;
                  }));
                }}
                onDeleteMaterial={(oId, mId) => {
                  setOrders(prev => prev.map(o => {
                    if (o.id === oId) {
                      const updated = { ...o, materials: o.materials.filter(m => m.id !== mId) };
                      saveOrderToBackend(updated);
                      return updated;
                    }
                    return o;
                  }));
                }}
                onToggleBlock={id => {
                  const o = orders.find(x => x.id === id);
                  if (o) handleUpdateOrder(id, { isBlocked: !o.isBlocked });
                }}
                onFinishOrder={id => handleUpdateOrder(id, { status: 'finished' })}
                onDeliverOrder={id => handleUpdateOrder(id, { status: 'delivered' })}
                onRollbackStatus={handleRollbackStatus}
                onBack={() => {
                  pauseMyRunningOrders();
                  setSelectedOrderId(null);
                }}
                onUpdateOrder={handleUpdateOrder}
                canEdit={myPermissions.canEditOrderDetails}
                canDelete={myPermissions.canDeleteOrder}
                canBlock={myPermissions.canBlockOrder}
                canDeliver={myPermissions.canDeliverOrder}
                canResetPreparation={myPermissions.canResetPreparation}
                canChangePriority={currentUser.role === 'admin' || currentUser.role === 'supervisor'}
                canExport={myPermissions.canExportData}
                users={users}
                currentUser={currentUser}
                globalSettings={globalSettings}
                pendingSavesRef={pendingSavesRef}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center bg-white rounded-3xl border border-slate-100 shadow-sm p-12 text-center">
                <div className="bg-indigo-50 p-8 rounded-full mb-8"><Boxes className="h-20 w-20 text-indigo-500" /></div>
                <h2 className="text-3xl font-black text-slate-900 mb-4 tracking-tight">Prêt pour la préparation ?</h2>
                <p className="text-slate-500 max-w-md mb-10 text-lg">Sélectionnez une commande pour commencer le picking haute précision.</p>
              </div>
            )}
          </div>
        </div>
      );
    }
  };

  return (
    <ValidationLockProvider>
      <div className="h-screen flex flex-col bg-slate-50 font-sans text-slate-900 overflow-hidden">
      <Header onOpenImport={() => setIsImportModalOpen(true)} onOpenCreate={() => setIsCreateModalOpen(true)} currentView={currentView} onViewChange={(view) => { pauseMyRunningOrders(); if (view === 'picking') setSelectedOrderId(null); setCurrentView(view); }} orders={orders} messages={messages} currentUser={currentUser!} onLogout={onExit} canAccessSettings={myPermissions.canAccessSettings} canImport={myPermissions.canImport} onlyMobileNav={false} isRealtimeSynced={isRealtimeSynced} lastEventTs={lastEventTs} />
      <div className="flex items-center px-4 py-1 bg-slate-100 border-b border-slate-200">
        <SyncStatusBadge />
        {syncState.pendingCount > 0 && (
          <button
            onClick={() => syncActions.forceSync()}
            className="ml-2 px-3 py-1 bg-blue-500 text-white text-xs rounded-full hover:bg-blue-600 transition-colors flex items-center gap-1"
            title="Synchroniser les opérations en attente"
          >
            <span>↻</span> Sync({syncState.pendingCount})
          </button>
        )}
      </div>
      <main className="flex-1 overflow-hidden pb-16 md:pb-0">{renderContent()}</main>

      {/* MODALS */}
      <ImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={handleImport}
        onImportReceptions={handleImportReceptions}
        ignoredMaterials={ignoredMaterials}
        onManageIgnored={() => { setCurrentView('exclusions'); }}
        globalSettings={globalSettings}
      />

      <CreateOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onCreate={handleCreateOrder}
        globalSettings={globalSettings}
      />

    </div>
    </ValidationLockProvider>
  );
};

export default PreparationModule;
































