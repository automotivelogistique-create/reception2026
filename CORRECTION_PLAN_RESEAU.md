# Plan de Correction — Erreurs Réseau & Boucles (AuthContext + PreparationModule)

> **Contexte** : Erreurs console persistantes + boucles réseau + erreurs 500

---

## 🔴 Erreurs Critiques Identifiées

| Erreur | Source | Cause Racine |
|--------|--------|--------------|
| `Failed to fetch rights` | `AuthContext.tsx:99` | Réseau / CORS / Backend down |
| `Failed to fetch system config` | `AuthContext.tsx:118` | Même cause |
| `SSE connection lost` (PreparationModule) | `PreparationModule.tsx:354` | SSE instable / nginx proxy |
| `Sauvegarde OF échouée: 500` | `PreparationModule.tsx:391` | Erreur DB / contrainte |
| Boucle `ignored-materials` | `PreparationModule.tsx:241` | **Corrigé** (guard ajouté) |

---

## 🎯 Plan d'Action — 3 Phases

### Phase 1 — Stabilisation Backend & Réseau (J0 - 2h)

#### 1.1 Corriger l'erreur 500 sur sauvegarde OF (Preparation Backend)
**Fichier** : `preparation/backend/services/database.ts` + `server.ts`

**Problème** : Erreur 500 silencieuse sur `POST /api/orders` (upsertOrder)
- Cause probable : Colonne manquante, contrainte FK, ou type JSON invalide
- **Action** : Ajouter log détaillé + try/catch avec message d'erreur clair

```typescript
// server.ts ligne 183-200 : Améliorer la gestion d'erreur
app.post('/api/orders', async (req, res) => {
  try {
    // ... existing code ...
  } catch (err: any) {
    console.error('❌ Erreur upsertOrder:', err.message, err.stack); // AJOUTER
    res.status(500).json({ error: err.message, detail: err.detail }); // DÉTAILLER
  }
});
```

#### 1.2 Corriger SSE Instable (Preparation Backend + Nginx)
**Problème** : SSE connect/disconnect en boucle (logs: "connected" → "disconnected" immédiat)

**Causes possibles** :
- `sseBroadcast` appelle `syncAll()` à CHAQUE événement → requête DB lourde → timeout
- `proxy_read_timeout` nginx OK (1h) mais `proxy_buffering off` requis
- Client ferme la connexion si erreur JS console

**Actions** :
```typescript
// server.ts : Optimiser sseBroadcast
const sseBroadcast = async (event: string) => {
  // NE PAS faire syncAll() à chaque broadcast pour 'orders', 'messages', etc.
  // Utiliser des données légères ou cache
  if (['orders', 'messages', 'ignored-materials'].includes(event)) {
    // Broadcast léger : juste notifier le type d'événement
    // Le client fera /sync si nécessaire
  }
}
```

#### 1.3 Corriger "Failed to fetch" AuthContext (CORS / Réseau)
**Fichier** : `preparation/backend/server.ts` + `nginx.conf`

**Vérifications** :
- Headers CORS sur `/api/events` : `Access-Control-Allow-Origin: *` ✅
- Headers CORS sur `/api/config`, `/api/users` : **MANQUANT** sur nginx `/api/`
- Vérifier que le token JWT est valide et non expiré

---

### Phase 2 — Correction Frontend (J0 - 1h)

#### 2.1 AuthContext : Retry + Fallback LocalStorage
**Fichier** : `AuthContext.tsx`

```typescript
// Ajouter retry avec backoff + fallback localStorage
const fetchWithRetry = async (fn, retries = 3, delay = 1000) => {
  for (let i = 0; i < retries; i++) {
    try { return await fn(); }
    catch (e) { if (i === retries - 1) throw e; await new Promise(r => setTimeout(r, delay * (i+1))); }
  }
};

// Fallback : lire depuis localStorage si réseau échoue
const fetchUsers = async () => {
  try { const list = await fetchWithRetry(() => api.users.list()); setUsers(list); }
  catch { const cached = localStorage.getItem('cached_users'); if (cached) setUsers(JSON.parse(cached)); }
};
```

#### 2.2 PreparationModule : Gestion Erreur 500 + Retry
**Fichier** : `PreparationModule.tsx` (ligne 391)

```typescript
// Ajouter retry avec backoff exponentiel + message utilisateur clair
const saveOrder = async (order) => {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try { await api.prep.saveOrder(order); return; }
    catch (e) { 
      if (attempt === 3) throw e; 
      await new Promise(r => setTimeout(r, 1000 * attempt)); 
    }
  }
};
```

#### 2.3 PreparationModule SSE : Heartbeat + Reconnection Robuste
**Fichier** : `PreparationModule.tsx` (ligne 354)

```typescript
// Améliorer la gestion onerror
events.onerror = () => {
  if (!mountedRef.current) return;
  setIsRealtimeSynced(false);
  // Attendre avant fallback (évite boucle)
  if (sseErrorTimeoutRef.current) clearTimeout(sseErrorTimeoutRef.current);
  sseErrorTimeoutRef.current = setTimeout(() => {
    if (!mountedRef.current) return;
    console.warn('SSE lost → fallback 30s');
    // ...
  }, 15000); // 15s debounce avant fallback
};
```

---

### Phase 3 — Observabilité & Tests (J0 - 30min)

#### 3.1 Logs Structurés
- Préfixer tous les logs : `[AUTH]`, `[PREP]`, `[SSE]`, `[SYNC]`
- Ajouter `requestId` pour tracer les requêtes

#### 3.2 Tests de Validation
| Test | Critère |
|------|---------|
| Login → fetch users/rights/config | 0 erreur console, données affichées |
| Créer OF → sauvegarde | 200 OK, pas 500 |
| SSE prep stable 5min | 0 disconnect/reconnect |
| Multi-navigateur sync | < 2s propagation |

---

## 📋 Checklist d'Exécution

| Tâche | Fichier | Priorité | Temps |
|-------|---------|----------|-------|
| Log détaillé erreur 500 upsertOrder | `server.ts` | 🔴 | 15min |
| Optimiser sseBroadcast (cache) | `server.ts` | 🔴 | 30min |
| Headers CORS nginx `/api/` | `nginx.conf` | 🔴 | 10min |
| Retry + fallback AuthContext | `AuthContext.tsx` | 🟠 | 30min |
| Retry + message 500 PreparationModule | `PreparationModule.tsx` | 🟠 | 20min |
| SSE heartbeat + reconnection robuste | `PreparationModule.tsx` | 🟠 | 20min |
| Test multi-navigateur | Navigateur | 🟢 | 15min |

---

## 🚀 Ordre d'Exécution Recommandé

```
1. nginx.conf → Ajouter CORS headers sur /api/
2. server.ts → Log erreur 500 + optimiser sseBroadcast
3. database.ts → Debug upsertOrder (si needed)
4. AuthContext.tsx → Retry + fallback localStorage
6. PreparationModule.tsx → Retry 500 + SSE robuste
7. Rebuild Docker → Test complet
```

---

## 🔍 Debug Immédiat (Pour identifier la cause 500)

```bash
# 1. Voir l'erreur exacte dans les logs prep-backend
docker compose logs -f prep-backend

# 2. Tester l'endpoint directement
curl -X POST http://localhost:8080/prep/api/orders \
  -H "Content-Type: application/json" \
  -d '{"id":"test","workOrderNumber":"TEST-001",...}'

# 3. Vérifier la DB
docker compose exec postgres psql -U logistique -d logistique_db -c '\d "ManufacturingOrders"'
```

---

*Prêt pour exécution immédiate. Temps total estimé : ~2h.*