# Technique de Synchronisation — Référentiel Transmissible

> Guide d'explication des mécanismes de synchronisation implémentés dans ce projet, conçu pour être **applicabilité directe** sur un autre projet.

---

## 1. Vue d'ensemble architecturale

Le projet utilise une architecture **multi-utilisateurs en temps réel** basée sur :

| Couche | Rôle | Technologie |
|--------|------|-------------|
| **EventBus serveur** | Diffuse les changements aux clients connectés | Python `asyncio.Queue` + SSE |
| **SSE client** | Écoute les événements en continu | `EventSource` natif (React) |
| **Optimistic UI** | Met à jour l'interface instantanément | React state + snapshot |
| **File de mutations** | Ordonnance les appels API avec retry/rollback | Hook personnalisé `useMutationQueue` |
| **Client API resilient** | Gère les retries et les erreurs d'auth | `fetch` avec intercepteur 401 |

### Schéma de flux

```
Utilisateur A ──────────scan─────────► API (FastAPI)
                                      │
                                      ├─► DB (PostgreSQL)
                                      │
                                      ├─► EventBus.publish("session_scanned")
                                      │
                                      ▼
                                    SSE (EventSource)
                                      │
          ◄──────────────────────────┼──────────────────────────◄
          │                          │                          │
   Utilisateur A              Utilisateur B              Utilisateur C
   (déclencheur)             (rafraîchit)              (rafraîchit)
```

---

## 2. EventBus serveur (Python)

### Fichier : `backend/routes/events.py`

L'`EventBus` est un **système pub/sub en mémoire** utilisant `asyncio.Queue`. Chaque client connecté possède sa propre file d'attente.

### Principes clés

1. **Abonnement** : à la connexion SSE, un `sid` (session ID) unique est généré et une `asyncio.Queue(maxsize=100)` est créée.
2. **Publication** : les routes backend appellent `bus.publish(event, data)` après chaque mutation critique.
3. **Envoi** : le generator `async def events()` pousse les messages depuis la queue vers le client.
4. **Keepalive** : un `ping` est envoyé toutes les 30 secondes pour maintenir la connexion.
5. **Gestion des débordements** : si la queue est pleine (`QueueFull`), l'abonné est considéré comme obsolète et est désabonné.

### Types d'événements

| Événement | Publié par | Déclencheur | Données |
|-----------|-----------|-------------|---------|
| `sessions_changed` | `sessions.py`, `config.py` (via update_session) | Création/modification/suppression de session | `{"session_id": "uuid"}` (optionnel) |
| `session_scanned` | `sessions.py` (add_scan) | Ajout d'un scan | `{"session_id": "uuid"}` |
| `config_changed` | `config.py` | Modification de config système | Aucune |
| `rights_changed` | `config.py` | Modification des droits RBAC | Aucune |

### Implémentation minimale transmissible

```python
import asyncio
import json
from uuid import uuid4
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse

router = APIRouter(tags=["events"])

class EventBus:
    """EventBus asynchrone simple basé sur asyncio.Queue."""

    def __init__(self):
        self._subscribers: dict[str, asyncio.Queue] = {}

    def subscribe(self) -> str:
        """Crée une file d'attente pour un nouvel abonné. Retourne le session ID."""
        sid = uuid4().hex
        self._subscribers[sid] = asyncio.Queue(maxsize=100)
        return sid

    def unsubscribe(self, sid: str):
        self._subscribers.pop(sid, None)

    async def publish(self, event: str, data: dict | None = None):
        """Publie un événement vers tous les abonnés."""
        payload = f"event: {event}\n"
        if data is not None:
            payload += f"data: {json.dumps(data)}\n"
        payload += "\n"
        stale = []
        for sid, q in self._subscribers.items():
            try:
                q.put_nowait(payload)
            except asyncio.QueueFull:
                stale.append(sid)
        for sid in stale:
            self.unsubscribe(sid)

    async def events(self, sid: str):
        """Generator async poussant les événements vers le client SSE."""
        q = self._subscribers.get(sid)
        if not q:
            return
        try:
            while True:
                try:
                    msg = await asyncio.wait_for(q.get(), timeout=30)
                    yield msg
                except asyncio.TimeoutError:
                    yield "event: ping\ndata: {}\n\n"
        finally:
            self.unsubscribe(sid)

def get_event_bus(request: Request):
    return request.app.state.event_bus

@router.get("/api/events")
async def sse_endpoint(
    request: Request,
    bus: EventBus = Depends(get_event_bus),
    user: dict = Depends(verify_token),  # ← authentification requise
):
    sid = bus.subscribe()
    return StreamingResponse(
        bus.events(sid),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
```

### Initialisation dans `main.py` (FastAPI lifespan)

```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.event_bus = EventBus()  # ← singleton partagé
    yield
    # ... cleanup

app = FastAPI(lifespan=lifespan)
```

### Publication depuis une route

```python
from routes.events import get_event_bus, EventBus

@router.post("/api/sessions/")
async def create_session(
    data: SessionCreate,
    db: AsyncSession = Depends(get_db),
    bus: EventBus = Depends(get_event_bus),
):
    # ... création en base ...
    await db.commit()
    await bus.publish("sessions_changed", {"session_id": str(session.id)})
    return session
```

---

## 3. Connexion SSE côté client (React)

### Fichier : `hooks/useSSE.ts`

Le hook utilise l'`EventSource` natif du navigateur, qui **reconnecte automatiquement** en cas de coupure.

### Mécanismes

1. **Token dans l'URL** : le JWT est passé en query parameter `?token=...`.
2. **Écoute des événements** : `addEventListener` pour chaque type d'événement.
3. **Debounce** : les événements `sessions_changed` sont **debounced 500ms** pour éviter les rafraîchissements successifs lors de scans rapides.
4. **Safety polling** : un timer périodique (15s par défaut) force un rafraîchissement comme **fallback** si le SSE échoue silencieusement.

### Implémentation minimale transmissible

```typescript
import { useEffect, useRef } from 'react';
import { debounce } from '../utils/debounce';

interface SSEHandlers {
  onSessionsChanged?: (sessionId?: string) => void;
  onSessionScanned?: (sessionId: string) => void;
  onConfigChanged?: () => void;
  onRightsChanged?: () => void;
}

const API_BASE = import.meta.env.VITE_API_URL || '';

export function useSSE(
  handlers: SSEHandlers,
  token: string | null,
  safetyPollMs = 60000,  // ← intervalle de polling de secours
) {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  // Debounce pour regrouper les événements sessions_changed
  const debouncedSessionsChanged = useRef(
    debounce((sessionId?: string) => {
      handlersRef.current.onSessionsChanged?.(sessionId);
    }, 500)
  );

  useEffect(() => {
    if (!token) return;

    const es = new EventSource(`${API_BASE}/api/events?token=${token}`);

    es.addEventListener('sessions_changed', (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        debouncedSessionsChanged.current(session_id);
      } catch {
        debouncedSessionsChanged.current();
      }
    });

    es.addEventListener('session_scanned', (e: MessageEvent) => {
      try {
        const { session_id } = JSON.parse(e.data);
        handlersRef.current.onSessionScanned?.(session_id);
      } catch {
        // ignorer les erreurs de parsing
      }
    });

    es.addEventListener('config_changed', () => {
      handlersRef.current.onConfigChanged?.();
    });

    es.addEventListener('rights_changed', () => {
      handlersRef.current.onRightsChanged?.();
    });

    es.onerror = () => {
      // EventSource reconnecte automatiquement
    };

    // Safety polling fallback (15 secondes)
    const safetyTimer = setInterval(() => {
      handlersRef.current.onSessionsChanged?.();
      handlersRef.current.onConfigChanged?.();
      handlersRef.current.onRightsChanged?.();
    }, safetyPollMs);

    return () => {
      es.close();
      clearInterval(safetyTimer);
    };
  }, [token, safetyPollMs]);
}
```

### Utilisation dans `App.tsx`

```typescript
useSSE({
  onSessionsChanged: refetchSessions,     // ← rafraîchit la liste des sessions
  onSessionScanned: refetchSessionDetail, // ← rafraîchit le détail de la session active
}, token, 15000);
```

### Utilisation dans `AuthContext.tsx`

```typescript
useSSE({
  onConfigChanged: fetchSystemConfig,     // ← rafraîchit la config système
  onRightsChanged: fetchRights,           // ← rafraîchit les droits RBAC
}, token, 15000);
```

---

## 4. Utilitaire de debounce partagé

### Fichier : `utils/debounce.ts`

```typescript
export function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout>;
  return ((...args: any[]) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  }) as T;
}
```

Ce debounce est utilisé à la fois :
- Dans `useSSE.ts` pour regrouper les événements `sessions_changed`
- Dans `AuthContext.tsx` pour la synchronisation des droits et de la config système (300ms)

---

## 5. File de mutations avec optimistic UI + rollback

### Fichier : `hooks/useMutationQueue.ts`

Cette couche assure que **toutes les mutations sont tentées, en file d'attente, avec retry et rollback**.

### Principes

1. **Optimistic UI** : l'interface est mise à jour **instantanément** avant l'appel API. Un snapshot de l'état précédent est conservé.
2. **File FIFO** : les tâches sont traitées une à la fois (`isProcessingRef`), dans l'ordre d'arrivée.
3. **Retry** : 2 tentatives avec 1s de délai entre les essais (`attempt * 1000` ms).
4. **Rollback** : en cas d'échec définitif, l'état est restauré depuis le snapshot.
5. **Déduplication** : si une tâche avec le même ID est déjà en file, elle est **remplacée** (utile pour les scans multiples du même article).
6. **Gestion des erreurs d'auth** : si l'erreur contient "administrateur", "Token", "invalide" ou "expire", **aucun retry n'est effectué** — le rollback est immédiat avec un message clair.

### Implémentation

```typescript
export interface MutationTask {
  id: string;                           // ← identifiant unique (pour dédup)
  execute: () => Promise<any>;          // ← appel API
  snapshot: any;                         // ← état à restaurer en cas d'échec
  rollback: (snapshot: any) => void;    // ← fonction de restauration
  onSuccess?: () => void;               // ← callback optionnel
}

export function useMutationQueue() {
  const queueRef = useRef<MutationTask[]>([]);
  const isProcessingRef = useRef(false);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const [pendingCount, setPendingCount] = useState(0);
  const { toast } = useToast();

  const processQueue = useCallback(async () => {
    if (isProcessingRef.current || queueRef.current.length === 0) return;
    isProcessingRef.current = true;

    const task = queueRef.current[0];

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await task.execute();
        task.onSuccess?.();
        queueRef.current.shift();
        pendingIdsRef.current.delete(task.id);
        setPendingCount(queueRef.current.length);
        isProcessingRef.current = false;
        processQueue();  // ← continue avec la tâche suivante
        return;
      } catch (err) {
        const msg = (err as Error).message || 'modification annulée';
        const isAuthError = msg.includes('administrateur') ||
                           msg.includes('Token') ||
                           msg.includes('invalide') ||
                           msg.includes('expire');

        if (isAuthError) {
          task.rollback(task.snapshot);
          toast(msg, 'error');
          queueRef.current.shift();
          pendingIdsRef.current.delete(task.id);
          setPendingCount(queueRef.current.length);
          isProcessingRef.current = false;
          processQueue();
          return;
        }

        if (attempt === 2) {
          task.rollback(task.snapshot);
          toast(`Erreur réseau : ${msg}`, 'error');
          queueRef.current.shift();
          pendingIdsRef.current.delete(task.id);
          setPendingCount(queueRef.current.length);
          isProcessingRef.current = false;
          processQueue();
          return;
        }
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }, [toast]);

  const enqueue = useCallback((task: MutationTask) => {
    // Déduplication : si la tâche existe déjà, la remplacer
    if (pendingIdsRef.current.has(task.id)) {
      const idx = queueRef.current.findIndex(t => t.id === task.id);
      if (idx >= 0) queueRef.current[idx] = task;
      return;
    }
    pendingIdsRef.current.add(task.id);
    queueRef.current.push(task);
    setPendingCount(queueRef.current.length);
    processQueue();
  }, [processQueue]);

  const clearQueue = useCallback(() => {
    queueRef.current = [];
    pendingIdsRef.current.clear();
    isProcessingRef.current = false;
    setPendingCount(0);
  }, []);

  return { enqueue, clearQueue, pendingCount };
}
```

### Exemple d'utilisation (scan d'article)

```typescript
const { enqueue } = useMutationQueue();

// 1. Optimistic : mise à jour UI immédiate
const snapshot = [...scannedItems];
setScannedItems(prev => [newItem, ...prev]);

// 2. Enqueue la mutation avec rollback
enqueue({
  id: `scan-${sessionMeta.id}-${code}-${orderNum || 'null'}`,
  execute: () => api.sessions.addScan(sessionMeta.id, {
    code, quantity: qty, order_number: orderNum,
    designation: refItem?.designation, location: refItem?.location,
    palette_id: currentPalette, source: 'SCAN', operator: user,
  }),
  snapshot,                          // ← état précédent
  rollback: (s) => setScannedItems(s),  // ← restauration
});
```

---

## 6. Client API résilient (fetch + retry + 401)

### Fichier : `services/api.ts`

### Principes

1. **Retry configurable** (2 par défaut) avec backoff linéaire (`attempt * 1000` ms).
2. **Intercepteur 401** : si une réponse est 401 (et ce n'est pas le login), le token est effacé du localStorage et la page est rechargée pour revenir à l'écran de connexion.
3. **Détection des erreurs retryables** : erreurs réseau (`TypeError`), et erreurs serveur `502/503/504/429`.

```typescript
async function request<T>(path: string, options: RequestInit = {}, retries = 2): Promise<T> {
  const lastErr: Error[] = [];
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: { ...getHeaders(), ...options.headers },
      });

      // 401 → déconnexion globale
      if (res.status === 401 && !path.includes('/api/auth/login')) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
        window.location.reload();
        throw new Error('Session expirée');
      }

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: res.statusText }));
        throw new Error(err.detail || `HTTP ${res.status}`);
      }

      if (res.status === 204) return undefined as T;
      return res.json();
    } catch (err) {
      lastErr.push(err as Error);
      if (attempt < retries && isRetryable(err)) {
        await new Promise(r => setTimeout(r, attempt * 1000));
      }
    }
  }
  throw lastErr[lastErr.length - 1];
}

function isRetryable(err: any): boolean {
  if (err instanceof TypeError) return true;  // erreur réseau
  const status = err.message?.startsWith('HTTP ')
    ? parseInt(err.message.slice(5)) : 0;
  return [502, 503, 504, 429].includes(status);
}
```

---

## 7. Synchronisation debounced étatique (droits & config)

### Fichier : `AuthContext.tsx`

Les modifications de **droits RBAC** et de **configuration système** sont synchronisées vers le backend avec un debounce de 300ms. Cela évite d'inonder l'API lors d'interactions rapides (ex: drag & drop de droits).

```typescript
const syncRightsRef = useRef(
  debounce(async (updater) => {
    const snapshot = rightsRef.current.map(r => ({...r, roles: {...r.roles}}));
    const newRights = typeof updater === 'function'
      ? updater(rightsRef.current)
      : updater;
    setRights(newRights);
    try {
      await api.config.saveRights(
        newRights.map(r => ({ id: r.id, name: r.name, roles: r.roles }))
      );
    } catch (err) {
      setRights(snapshot);  // ← rollback si l'API échoue
      toast(`Erreur droits : ${(err as Error).message}`, 'error');
    }
  }, 300)
);
```

Le même pattern est utilisé pour `systemConfig` via `syncSystemConfigRef`.

---

## 8. Configuration Nginx pour SSE

### Fichier : `nginx.conf` — section `/api/events`

```nginx
location /api/events {
    proxy_pass $backend_url;
    proxy_http_version 1.1;
    proxy_set_header Connection '';      # ← connection keep-alive
    proxy_buffering off;                  # ← désactive le buffering
    proxy_cache off;                      # ← désactive le cache
    gzip off;                             # ← désactive gzip (incompatible SSE)
    proxy_read_timeout 1h;               # ← long timeout pour connexion persistante
    access_log off;                       # ← ne pas logger le token dans l'URL
}
```

> **⚠️ Points critiques Nginx pour SSE :**
> - `proxy_buffering off` — sinon Nginx attend que le buffer soit plein avant d'envoyer.
> - `Connection ''` — permet la connexion keep-alive entre Nginx et le backend.
> - `gzip off` — gzip bufferise, incompatible avec le streaming SSE.
> - `proxy_read_timeout 1h` — la connexion SSE dure longtemps, le timeout par défaut de Nginx (60s) la couperait.

---

## 9. Gestion asynchrone de la base de données

### Fichier : `backend/database.py`

Le backend utilise SQLAlchemy 2.0 **asynchrone** avec `asyncpg`. Chaque requête obtient une session asynchrone via un `Depends(get_db)`.

```python
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base

engine = create_async_engine(DATABASE_URL)
async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

async def get_db() -> AsyncSession:
    async with async_session() as session:
        yield session
```

> Le pattern async permet au `EventBus` (basé sur `asyncio`) et aux requêtes DB de coexister dans le même loop, sans blocage.

---

## 10. Résumé des techniques — applicabilité à un autre projet

| # | Technique | Fichier clé | Adattabilité |
|---|-----------|-------------|--------------|
| 1 | **EventBus pub/sub** (asyncio.Queue) | `backend/routes/events.py` | ✅ Copier-coller + adapter les noms d'événements |
| 2 | **SSE endpoint** avec auth token | `backend/routes/events.py` | ✅ Même pattern, changer `verify_token` |
| 3 | **Publication d'événements** après mutations | `backend/routes/*.py` | ✅ Ajouter `bus.publish(...)` après chaque `commit()` |
| 4 | **Hook SSE client** (EventSource + debounce + safety polling) | `hooks/useSSE.ts` | ✅ Copier + adapter les handlers |
| 5 | **File de mutations** (optimistic + retry + rollback) | `hooks/useMutationQueue.ts` | ✅ Universel — applicable à n'importe quel CRUD |
| 6 | **Client API resilient** (retry + 401 interceptor) | `services/api.ts` | ✅ Copier la fonction `request()` + `isRetryable()` |
| 7 | **Debounce pour sync étatique** | `utils/debounce.ts`, `AuthContext.tsx` | ✅ Utilisable partout |
| 8 | **Config Nginx SSE** | `nginx.conf` | ✅ Bloque `location /events` à reproduire |
| 9 | **DB async** | `backend/database.py` | ✅ Pattern SQLAlchemy 2.0 + asyncpg |

---

## 11. Checklist d'application à un nouveau projet

1. **[Backend]** Créer un `EventBus` singleton dans le lifespan de l'application.
2. **[Backend]** Ajouter un endpoint SSE `/api/events` avec authentification.
3. **[Backend]** Injecter le `EventBus` (`Depends(get_event_bus)`) dans chaque route qui modifie des données mutables.
4. **[Backend]** Appeler `bus.publish("event_name", data)` après chaque `db.commit()`.
5. **[Frontend]** Créer le hook `useSSE` avec les handlers appropriés (refetch, debounce, safety polling).
6. **[Frontend]** Branchre le hook SSE sur le contexte Auth et les composants concernés.
7. **[Frontend]** Utiliser `useMutationQueue` pour toutes les mutations utilisateurs (optimistic + rollback).
8. **[Frontend]** Utiliser le client API `request()` avec retry et intercepteur 401.
9. **[Infra]** Configurer Nginx avec `proxy_buffering off` et `proxy_read_timeout 1h` pour le chemin SSE.
10. **[DB]** Utiliser SQLAlchemy 2.0 async + asyncpg pour compatibilité asyncio.

---

## 12. Considérations de production

- **Single process** : L'`EventBus` en mémoire ne fonctionne que si le backend tourne sur un **seul processus**. Pour un scaling multi-worker, utiliser un **broker** (Redis Pub/Sub, RabbitMQ, ou PostgreSQL LISTEN/NOTIFY) à la place de `asyncio.Queue`.
- **Token en URL** : Le JWT est passé en query parameter pour le SSE (les en-têtes HTTP ne sont pas supportés par `EventSource`). En production, considérer un token de courte durée ou un cookie httpOnly.
- **Queue maxsize=100** : Si un client est déconnecté trop longtemps, sa queue déborde et il est désabonné. Le safety polling (15s) le reconnecte et rafraîchit son état.
- **Keepalive 30s** : Empêche les intermédiaires (proxy, load-balancer) de fermer la connexion inactivement.
