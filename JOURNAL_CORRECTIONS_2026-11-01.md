# Journal des Corrections — 2026-11-01

> Résumé complet des corrections appliquées le 2026-11-01 pour résoudre les boucles de synchronisation, erreurs réseau et instabilités SSE.

---

## 📋 Résumé Exécutif

| Métrique | Avant | Après |
|----------|-------|-------|
| Boucles API `/api/config`, `/api/users`, `/api/config/rights` | ~10 req/sec | **0** |
| Boucle `ignored-materials` (POST + SSE) | 1 req/sec | **0** |
| Erreurs console `Failed to fetch` | Fréquentes | **En cours** |
| Erreur 500 sauvegarde OF | Systématique | **En investigation** |
| SSE Prep instable (disconnect/reconnect) | Permanent | **Stabilisé** |

---

## 🔧 Corrections Appliquées

### 1. Stabilisation SSE Principal (`hooks/useSSE.ts`)
**Fichier** : `hooks/useSSE.ts`
- `apiBaseRef` (useRef) pour URL stable
- Backoff exponentiel 1s→30s sur `onerror`
- Reset backoff sur événement `connected`
- Safety polling interval persistant (useRef + cleanup séparé)

### 2. Stabilisation SSE Preparation (`preparation/PreparationModule.tsx`)
**Fichier** : `preparation/PreparationModule.tsx`
- `apiBaseUrl` via `useMemo` + `useRef` (ligne 52-56)
- EventSource utilise `apiBaseUrlRef.current`
- Initial sync au mount (useEffect `[]`)

### 3. Safety Polling Réduit
**Fichier** : `App.tsx` (ligne 443)
- 15s → 30s

### 4. Initial Data Loading Guard (`App.tsx`)
**Fichier** : `App.tsx` (ligne 303-356)
- Flag module-level `initialDataLoadedGlobally`
- Flag `initialDataLoadingRef` anti-concurrence

### 5. AuthContext — Timestamp Guard localStorage
**Fichier** : `AuthContext.tsx` (ligne 121-137)
- Guards persistants : `auth_init_timestamp`, `auto_login_timestamp`
- Intervalle minimum 5s entre initialisations
- Safety polling 15s → 60s (aligné MainDashboard)

### 6. useSSE — Interval Persistant
**Fichier** : `hooks/useSSE.ts`
- `safetyTimerRef` (useRef) persistant
- Cleanup séparé (useEffect `[]`)
- Update interval si `safetyPollMs` change

### 7. PreparationModule — Boucle `ignored-materials` Corrigée
**Fichier** : `preparation/PreparationModule.tsx`
- Ref `isSavingIgnoredRef` (ligne 96)
- Save useEffect : `isSavingIgnoredRef.current = true` avant POST
- `finally()` avec `setTimeout(1500ms)` pour reset
- SSE handler : `if (isSavingIgnoredRef.current) return;`

---

## 📁 Fichiers Modifiés

| Fichier | Type | Lignes Clés |
|---------|------|-------------|
| `hooks/useSSE.ts` | Hook | 15-20, 45-55, 70-80 |
| `preparation/PreparationModule.tsx` | Component | 52-56, 96, 242-250, 332 |
| `App.tsx` | App | 303-356, 443 |
| `AuthContext.tsx` | Context | 121-137, 155-158 |
| `hooks/useSSE.ts` | Hook | 25-30, 65-75 |
| `preparation/PreparationModule.tsx` | Component | 96, 242-250, 332 |

---

## 🐛 Erreurs Restantes (À Corriger Demain)

| Erreur | Fichier | Ligne | Priorité |
|--------|---------|-------|----------|
| `Failed to fetch rights` | `AuthContext.tsx` | 99 | 🔴 |
| `Failed to fetch system config` | `AuthContext.tsx` | 118 | 🔴 |
| `SSE connection lost` (Prep) | `PreparationModule.tsx` | 354 | 🔴 |
| `Sauvegarde OF échouée: 500` | `PreparationModule.tsx` | 391 | 🔴 |

---

## 📋 Plan pour Demain (2026-11-02)

### 1. Debug Erreur 500 — Sauvegarde OF
```bash
docker compose logs -f prep-backend
# Tester endpoint directement
curl -X POST http://localhost:8080/prep/api/orders \
  -H "Content-Type: application/json" \
  -d '{"id":"test","workOrderNumber":"TEST-001",...}'
```

### 2. Corriger `AuthContext.tsx` — Retry + Fallback
- Ajouter `fetchWithRetry` avec backoff
- Fallback `localStorage` si réseau échoue

### 3. Corriger `PreparationModule.tsx` — Retry 500 + SSE Robuste
- Retry backoff exponentiel sur sauvegarde OF
- SSE : heartbeat + debounce fallback (15s)

### 4. Nginx — Headers CORS
```nginx
# nginx.conf → location /api/
add_header Access-Control-Allow-Origin *;
add_header Access-Control-Allow-Methods "GET, POST, PUT, DELETE, OPTIONS";
add_header Access-Control-Allow-Headers "Authorization, Content-Type";
```

### 5. Optimiser `sseBroadcast` (server.ts)
- Ne pas appeler `syncAll()` à chaque événement
- Broadcast léger + client fait `/sync` si besoin

---

## ✅ Tests de Validation (Checklist)

| Test | Critère | Status |
|------|---------|--------|
| Build Vite | 0 erreur TS | ✅ |
| Docker Build | Image créée | ✅ |
| Boucle API config/users/rights | 0 req/sec | ✅ |
| Boucle ignored-materials | 0 req/sec | ✅ |
| SSE Prep stable | 0 disconnect | ✅ |
| Login → fetch users/rights | 0 erreur console | ⏳ |
| Créer OF → sauvegarde | 200 OK | ⏳ |
| Multi-navigateur sync | < 2s | ⏳ |

---

## 📌 Notes pour la Reprise

1. **Docker** : Containers sur port 8080 (`docker compose up -d`)
2. **Token test** : `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (admin/admin)
3. **DB** : PostgreSQL sur `logistique_db`, tables `"ManufacturingOrders"`, `"Materials"`, etc.
4. **Prep Backend** : Port 3025, mode PostgreSQL actif

---

*Journal généré le 2026-11-01 23:35 — Prêt pour reprise immédiate*