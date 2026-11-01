# Plan d'Action — Correction Boucle Infinie SSE/Sync (PreparationModule)

> **Contexte** : Boucle infinie détectée entre `GET /prep/api/sync` (polling) et `GET /prep/api/events` (SSE) dans le module `PreparationModule.tsx`. Cause racine : dépendance circulaire `selectedOrderId → syncFromBackend → useEffect SSE → EventSource recreation`.

> **État actuel** : Correctif `useRef` déjà appliqué (Phase 1). Ce plan consolide, étend et pérennise la correction.

---

## 1. Classification & Priorisation des Anomalies

| ID | Anomalie | Sévérité | Impact | Type | Statut |
|----|----------|----------|--------|------|--------|
| **A1** | **Boucle infinie SSE/Sync** — Reconnexion `EventSource` à chaque `selectedOrderId` change | 🔴 **CRITIQUE** | CPU 100%, réseau saturé, événements manqués, UX cassée | Architecture / React | ✅ Corrigé (useRef) |
| **A2** | **Initial sync manquant** — Aucun `syncFromBackend()` au montage si SSE connecté avant mount | 🟠 **MAJEUR** | État vide au premier chargement, données invisibles | Logique métier | ⏳ À faire |
| **A3** | **Absence de garde anti-rebond (debounce)** sur `onerror` SSE → `syncFromBackend` | 🟠 **MAJEUR** | Rafales d'appels `/sync` si instabilité réseau | Résilience | ⏳ À faire |
| **A4** | **Gestion d'erreur `/sync` 500** non tracée côté frontend (silent fail) | 🟡 **MINEUR** | Debug difficile, fallback invisible | Observabilité | ⏳ À faire |
| **A5** | **Dépendances `useEffect` incomplètes** — `currentUser` dans deps SSE mais pas `serverUrl` stable | 🟡 **MINEUR** | Reconnexion parasite si `currentUser` mute | Qualité code | ⏳ À faire |

---

## 2. Découpage en Étapes Techniques

### Phase 1 — Quick Wins / Correctifs d'Urgence (J0–J1)

> **Objectif** : Stabiliser immédiatement, casser la boucle, garantir le chargement initial.

| Tâche | Description | Fichier | Lignes | Validation |
|-------|-------------|---------|--------|------------|
| **1.1** | ✅ **`useRef` pour `syncFromBackend`** — Déjà fait. `syncFromBackendRef.current = syncFromBackend` ; déps SSE = `[serverUrl, currentUser]` | `PreparationModule.tsx` | 183–184, 333 | Pas de reconnexion sur `selectedOrderId` |
| **1.2** | **Initial sync au mount** — `useEffect(() => { syncFromBackendRef.current(); }, [])` | `PreparationModule.tsx` | ~186 | Données visibles dès l'ouverture |
| **1.3** | **Nettoyer l'ancien polling 3s** — Supprimer tout `setInterval(syncFromBackend, 3000)` résiduel | `PreparationModule.tsx` | — | Un seul mécanisme de sync |
| **1.4** | **Stabiliser `serverUrl`** — Mémoriser `apiBaseUrl` dans un `useRef` pour éviter recréation EventSource si `serverUrl` mute sans changer de fond | `PreparationModule.tsx` | 51–53 | Pas de reconnexion si `serverUrl` réévalué |

**Livrable Phase 1** : Build vert, onglet Network propre (1 seul `/sync` au mount + SSE stable).

---

### Phase 2 — Refactorisation Propre (J1–J3)

> **Objectif** : Découpler responsabilités, code lisible, testable, zéro couplage temporel.

| Tâche | Description | Fichier | Approche |
|-------|-------------|---------|----------|
| **2.1** | **Hook dédié `usePreparationSync`** — Extraire toute la logique SSE + sync + fallback dans un hook réutilisable | `hooks/usePreparationSync.ts` (nouveau) | `useSSE` + `useMutationQueue` pattern |
| **2.2** | **Séparation Initial Sync / Real-time** — Deux `useEffect` distincts :<br>• `useEffect([], initialSync)`<br>• `useEffect([serverUrl, currentUser], sseConnection)` | `usePreparationSync.ts` | Responsabilité unique |
| **2.3** | **État de connexion typé** — `type SyncStatus = 'connecting' \| 'connected' \| 'fallback' \| 'error'` au lieu de booléen `isRealtimeSynced` | `types.ts` + hook | État explicite, debug facile |
| **2.4** | **Configuration centralisée** — `SYNC_CONFIG = { initialDelay: 0, fallbackInterval: 30000, maxRetries: 3, debounceMs: 1000 }` | `config/sync.ts` (nouveau) | Paramètres externes, testables |
| **2.5** | **Supprimer la logique de merge inline** — Déplacer `mergeOrders()`, `mergeSettings()`, etc. dans `utils/syncMerge.ts` (fonctions pures) | `utils/syncMerge.ts` (nouveau) | Test unitaire possible |

**Livrable Phase 2** : `PreparationModule.tsx` allégé (~200 lignes), hook testable indépendamment.

---

### Phase 3 — Résilience & Gestion d'Erreurs (J3–J5)

> **Objectif** : Tolérance aux pannes, auto-réparation, observabilité.

| Tâche | Description | Implémentation |
|-------|-------------|----------------|
| **3.1** | **Debounce/Throttle sur `onerror` SSE** — `setTimeout` + `clearTimeout` pour éviter rafales `/sync` si instabilité | `fallbackTimerRef` + `debounce(syncFromBackendRef.current, 1000)` |
| **3.2** | **Backoff exponentiel sur `/sync` échec** — `delay = min(base * 2^attempt, maxDelay)` ; max 3 tentatives | `retryWithBackoff(fn, { retries: 3, baseDelay: 1000 })` |
| **3.3** | **Circuit Breaker** — Si 3 échecs `/sync` consécutifs → pause 60s, log warning, UI « Mode dégradé » | `CircuitBreaker` class / hook |
| **3.4** | **Heartbeat SSE bidirectionnel** — Client ping toutes les 30s ; si 2 heartbeats manqués → reconnexion propre | `setInterval(() => events._emit('ping'), 30000)` côté serveur |
| **3.5** | **Logging structuré** — `console.log('[SYNC] ', { phase: 'init'|'sse'|'fallback', status, duration, payloadSize })` | Prefix `[SYNC]` filtable dans DevTools |
| **3.6** | **Métriques exposées** — `window.__SYNC_METRICS__ = { reconnections: 0, fallbacks: 0, lastSync: Date }` pour debug prod | Objet global non-encombrant |

**Livrable Phase 3** : Application résiliente aux coupures réseau, redémarrage serveur, lenteurs.

---

## 3. Protocole de Test & Validation

### 3.1 Checklist par Phase

| Phase | Test | Critère de Succès | Outil |
|-------|------|-------------------|-------|
| **1** | Mount composant | 1 seul `GET /sync` (200), puis SSE `connected` | Chrome DevTools → Network (filtre `sync\|events`) |
| **1** | Changement `selectedOrderId` (A→B→C rapide) | **0** nouvelle connexion `EventSource` | Network : 1 seule ligne `events` persistante |
| **1** | Déconnexion réseau (DevTools → Offline) | Fallback polling 30s déclenché, pas de crash | Console : `[SYNC] fallback enabled` |
| **1** | Reconnexion réseau | SSE reprend, polling stoppé | Network : `events` reconnecté, pas de nouveau `/sync` |
| **2** | Unit tests `syncMerge.ts` | 100% coverage merge orders/users/settings | `npm test` |
| **2** | Hook `usePreparationSync` isolé | Render + unmount sans warning React | React DevTools + Test |
| **3** | Kill serveur prep-backend 10s | Fallback 30s → 3 échecs → circuit breaker → UI « Mode dégradé » | UI + Console |
| **3** | Redémarrage serveur | Auto-reconnexion SSE, sync complète | Network : `events` + `sync` (1 seule fois) |

### 3.2 Scénarios de Non-Régression

| Scénario | Description | Résultat Attendu |
|----------|-------------|------------------|
| **SR-1** | 50 sélections d'ordre en 10s | 1 seule connexion SSE, 0 erreur console |
| **SR-2** | Onglet inactif 5min → retour | SSE vivant (heartbeat), sync fraîche si fallback |
| **SR-3** | Connexion 3G lente (throttle DevTools) | Pas de boucle, fallback poli si timeout |
| **SR-4** | Logout/Login rapide | Reconnexion SSE propre, pas de double `sync` |

---

## 4. Ordre Chronologique d'Exécution (Calendrier)

```
JOUR 0 (Aujourd'hui) — Phase 1 : Quick Wins
├── 09:00–09:30  1.2 Initial sync mount           [Développeur 1]
├── 09:30–10:00  1.3 Nettoyage polling résiduel   [Développeur 1]
├── 10:00–10:30  1.4 Stabiliser serverUrl ref     [Développeur 1]
├── 10:30–11:00  Tests Phase 1 (checklist 3.1)    [QA + Développeur 1]
└── 11:00        🟢 VALIDATION PHASE 1 → Merge main

JOUR 1 — Phase 2 : Refactorisation
├── 09:00–10:30  2.1 Hook usePreparationSync      [Développeur 2]
├── 10:30–12:00  2.2 Séparation effets           [Développeur 2]
├── 13:30–15:00  2.3 État SyncStatus typé         [Développeur 2]
├── 15:00–16:00  2.4 Config centralisée           [Développeur 2]
├── 16:00–16:30  2.5 Utils merge purs             [Développeur 2]
├── 16:30–17:00  Tests Phase 2 (unit + intégration) [QA + Développeur 2]
└── 17:00        🟢 VALIDATION PHASE 2 → PR review

JOUR 2 — Phase 3 : Résilience
├── 09:00–10:30  3.1 Debounce onerror            [Développeur 1]
├── 10:30–12:00  3.2 Backoff exponentiel         [Développeur 1]
├── 13:30–15:00  3.3 Circuit Breaker             [Développeur 1]
├── 15:00–16:00  3.4 Heartbeat bidirectionnel    [Développeur 1 + Backend]
├── 16:00–16:30  3.5 Logging structuré           [Développeur 1]
├── 16:30–17:00  Tests Phase 3 (scénarios 3.2)   [QA + Équipe]
└── 17:00        🟢 VALIDATION PHASE 3 → Release candidate

JOUR 3 — Validation Globale & Documentation
├── 09:00–11:00  Tests E2E complets (Cypress/Playwright)
├── 11:00–12:00  Revue de code croisée
├── 13:30–14:30  Mise à jour docs (ARCHITECTURE.md, RUNBOOK.md)
└── 14:30        🚀 DÉPLOIEMENT PROD (feature flag si dispo)
```

---

## 5. Fichiers à Créer / Modifier

| Fichier | Action | Phase |
|---------|--------|-------|
| `preparation/PreparationModule.tsx` | Nettoyage, délégation vers hook | 1, 2 |
| `hooks/usePreparationSync.ts` | **NOUVEAU** — Hook principal | 2 |
| `hooks/useSSE.ts` | Adapter pour `usePreparationSync` | 2 |
| `utils/syncMerge.ts` | **NOUVEAU** — Fonctions pures merge | 2 |
| `config/sync.ts` | **NOUVEAU** — Constantes configurables | 2 |
| `types.ts` | Ajouter `SyncStatus`, `SyncConfig` | 2 |
| `components/SyncStatusBadge.tsx` | **NOUVEAU** — UI indicateur temps réel | 3 |
| `tests/preparation/usePreparationSync.test.tsx` | **NOUVEAU** — Tests hook | 2 |
| `tests/preparation/syncMerge.test.ts` | **NOUVEAU** — Tests merge | 2 |

---

## 6. Critères de "Definition of Done" Global

- [ ] **0 boucle** : Network tab ne montre qu'1 `EventSource` persistant
- [ ] **0 erreur console** : Aucun `SyntaxError`, `net::ERR_FAILED`, `canceled` SSE
- [ ] **Chargement < 2s** : Données visibles avant `First Contentful Paint`
- [ ] **Résilience** : Kill serveur 30s → UI informative, auto-recovery < 5s après retour
- [ ] **Tests** : 100% hooks/utils, 80% composants, 5 scénarios E2E passants
- [ ] **Doc** : `ARCHITECTURE.md` mis à jour (section Sync), `RUNBOOK.md` incident "SSE loop"

---

## 7. Notes pour l'Équipe

> **Rappel architectural** : Le pattern `useRef` pour callbacks dans `useEffect` deps est **la** solution React idiomatique pour casser les dépendances circulaires sans perdre la fraîcheur du callback. Ne pas utiliser `useMemo`/`useCallback` avec deps étendues — cela ne fait que déplacer le problème.

> **Communication** : Toute modification du contrat SSE (`/prep/api/events` events: `orders`, `users`, `settings`, `permissions`, `ignored-materials`, `heartbeat`) doit être validée par le backend (cf. `preparation/backend/server.ts` lignes 60–96 `sseBroadcast`).

> **Feature Flag** : Si dispo, déployer derrière `NEXT_PUBLIC_NEW_SYNC=true` pour rollback instantané.

---

*Document préparé par Lead Developer — Prêt pour sprint planning. Durée totale estimée : 3 jours / 1 développeur principal + 1 QA.*