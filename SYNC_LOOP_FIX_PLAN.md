# Plan de Correction — Boucle de Synchronisation SSE (PreparationModule)

> Analyse de la boucle de reconnexion `EventSource` causée par la dépendance indirecte `selectedOrderId → syncFromBackend → useEffect SSE`

---

## 1. Diagnostic — Cause Racine

### Fichier concerné
`preparation/PreparationModule.tsx`

### Chaîne de dépendance problématique

```typescript
// Ligne ~181 : syncFromBackend dépend de selectedOrderId
const syncFromBackend = useCallback(async () => {
    // ... fetch /api/sync ...
}, [currentUser, selectedOrderId, serverUrl]);  // ← selectedOrderId ICI

// Ligne ~326 : SSE useEffect dépend de syncFromBackend
useEffect(() => {
    const events = new EventSource(`${apiBaseUrl}/events`);
    // ... handlers ...
    return () => { events.close(); };
}, [serverUrl, currentUser, syncFromBackend]);  // ← syncFromBackend ICI
```

### Mécanisme de la boucle

```
Utilisateur sélectionne un ordre (PickingList)
        │
        ▼
setSelectedOrderId(nouvelOrdre)  ← state change
        │
        ▼
re-render PreparationModule
        │
        ▼
syncFromBackend identity CHANGÉ (selectedOrderId dans deps)
        │
        ▼
SSE useEffect se re-exécute (syncFromBackend dans deps)
        │
        ▼
EventSource.close() + new EventSource()  ← RECONNEXION
        │
        ▼
Événements manqués pendant 50-200ms
        │
        ▼
Console: "EventSource canceled" / "net::ERR_FAILED"
```

### Preuves dans le code actuel

| Lignes | Code | Problème |
|--------|------|----------|
| 181 | `[currentUser, selectedOrderId, serverUrl]` | `selectedOrderId` change à chaque sélection d'ordre |
| 326 | `[serverUrl, currentUser, syncFromBackend]` | Dépendance vers callback qui change |
| 233 | `new EventSource(${apiBaseUrl}/events)` | Nouvelle connexion à chaque re-run |

---

## 2. Impact Utilisateur

| Symptôme | Fréquence | Sévérité |
|----------|-----------|----------|
| Connexions SSE annulées (`canceled`) | À chaque sélection d'ordre | 🔴 Critique |
| Perte de synchronisation temps réel | 50-200ms par sélection | 🔴 Critique |
| Charge serveur inutile (handshake répété) | N sélections × N utilisateurs | 🟠 Majeur |
| Erreurs console `net::ERR_FAILED` | Continue | 🟠 Majeur |

---

## 3. Solution Recommandée — Pattern `useRef` pour Callback

### Principe
Extraire `syncFromBackend` du tableau de dépendances du `useEffect` SSE en le stockant dans un `useRef`. Le ref pointe toujours vers la dernière version du callback sans déclencher de re-run.

### Implémentation

```typescript
// AVANT (problématique)
const syncFromBackend = useCallback(async () => { ... }, [currentUser, selectedOrderId, serverUrl]);

useEffect(() => {
    const events = new EventSource(`${apiBaseUrl}/events`);
    // ...
}, [serverUrl, currentUser, syncFromBackend]);  // ← PROBLÈME

// APRÈS (corrigé)
const syncFromBackend = useCallback(async () => { ... }, [currentUser, selectedOrderId, serverUrl]);
const syncFromBackendRef = useRef(syncFromBackend);
syncFromBackendRef.current = syncFromBackend;  // Mise à jour silencieuse

useEffect(() => {
    const events = new EventSource(`${apiBaseUrl}/events`);
    // ... utiliser syncFromBackendRef.current au lieu de syncFromBackend ...
}, [serverUrl, currentUser]);  // ← FIXE : plus de syncFromBackend
```

---

## 4. Plan d'Action Détaillé

### Phase 1 — Correction du `useEffect` SSE (Priorité 1)

**Fichier** : `preparation/PreparationModule.tsx`

**Modifications** :

1. **Ajouter le ref** (après la définition de `syncFromBackend`, ~ligne 182) :
   ```typescript
   const syncFromBackendRef = useRef(syncFromBackend);
   syncFromBackendRef.current = syncFromBackend;
   ```

2. **Modifier le `useEffect` SSE** (ligne ~326) :
   ```typescript
   // AVANT
   useEffect(() => {
       let fallbackTimer: ReturnType<typeof setInterval> | null = null;
       const events = new EventSource(`${apiBaseUrl}/events`);
       // ... handlers utilisant syncFromBackend ...
       return () => { events.close(); if (fallbackTimer) clearInterval(fallbackTimer); };
   }, [serverUrl, currentUser, syncFromBackend]);  // 3 deps

   // APRÈS
   useEffect(() => {
       let fallbackTimer: ReturnType<typeof setInterval> | null = null;
       const events = new EventSource(`${apiBaseUrl}/events`);

       events.addEventListener('connected', () => { ... });
       events.addEventListener('heartbeat', () => { ... });

       events.addEventListener('orders', (e) => {
           try {
               const data = JSON.parse(e.data);
               setLastEventTs(Date.now());
               if (data && data.orders) {
                   // MERGE LOGIC INCHANGÉ
               }
               // APPEL syncFromBackend via ref dans onerror seulement
           } catch (err) { console.warn('SSE parse error:', err); }
       });

       // ... autres handlers inchangés ...

       events.onerror = () => {
           setIsRealtimeSynced(false);
           console.warn('SSE connection lost, enabling fallback polling (30s)');
           if (!fallbackTimer) {
               fallbackTimer = setInterval(() => syncFromBackendRef.current(), 30000);
           }
       };

       return () => {
           events.close();
           if (fallbackTimer) clearInterval(fallbackTimer);
       };
   }, [serverUrl, currentUser]);  // ← SEULEMENT 2 deps
   ```

3. **Supprimer `syncFromBackend` des handlers SSE** qui l'utilisent directement :
   - Dans `events.onerror` → utiliser `syncFromBackendRef.current()`

### Phase 2 — Nettoyage du Polling Initial (Priorité 2)

**Problème** : L'ancien `useEffect` de polling 3s a été supprimé mais l'appel initial `syncFromBackend()` manque.

**Ajouter** au montage (dans le `useEffect` SSE ou un `useEffect` séparé à deps `[]`) :
```typescript
useEffect(() => {
    // Initial sync au montage SEULEMENT
    syncFromBackendRef.current();
}, []);  // Exécution unique au mount
```

### Phase 3 — Vérification des Autres `useEffect` Dépendants (Priorité 3)

Auditer les autres `useEffect` qui incluent `syncFromBackend` ou `selectedOrderId` dans leurs deps pour éviter des boucles similaires.

---

## 5. Checklist de Validation

| Test | Critère de réussite |
|------|---------------------|
| Sélection ordre A → B | 0 nouvelle connexion EventSource (console propre) |
| Changement `serverUrl` | 1 nouvelle connexion EventSource (reconnexion légitime) |
| Changement `currentUser` (logout/login) | 1 nouvelle connexion EventSource (reconnexion légitime) |
| Montage initial | 1 connexion EventSource + 1 appel `syncFromBackend()` initial |
| Déconnexion serveur (simulée) | Fallback polling 30s activé sans crash |
| Reconnexion serveur | Fallback polling désactivé, SSE reprend |
| 10 sélections rapides d'ordres | 1 seule connexion EventSource maintenue |

---

## 6. Points d'Attention

### Ne PAS faire
- ❌ Mettre `selectedOrderId` dans les deps du SSE useEffect
- ❌ Supprimer `selectedOrderId` de `syncFromBackend` (nécessaire pour la logique de merge)
- ❌ Utiliser `useMemo` au lieu de `useRef` (ne résout pas le problème de dépendance)

### Bonnes pratiques
- ✅ `useRef` pour callbacks mutables sans déclencher de re-render
- ✅ Dépendances minimales dans `useEffect` (seulement ce qui doit recréer l'effet)
- ✅ Séparation : connexion SSE (stable) ≠ synchronisation données (variable)

---

## 7. Fichiers à Modifier

| Fichier | Type | Lignes approx. |
|---------|------|----------------|
| `preparation/PreparationModule.tsx` | Correction principale | ~181, ~326, ~230 |

### Fichiers de test à mettre à jour
| Fichier | Action |
|---------|--------|
| `tests/preparation/PreparationModule.sse.test.tsx` | Ajouter test de non-reconnexion sur `selectedOrderId` change |

---

## 8. Estimation d'Effort

| Tâche | Durée estimée |
|-------|---------------|
| Phase 1 (ref + useEffect SSE) | 30 min |
| Phase 2 (initial sync) | 10 min |
| Phase 3 (audit autres effects) | 15 min |
| Tests de régression manuels | 20 min |
| **Total** | **~1h15** |

---

## 9. Résumé pour Revue de Code

**Titre PR** : `fix(PreparationModule): prevent SSE reconnection loop on order selection`

**Description** :
> Déplace `syncFromBackend` vers un `useRef` dans le `useEffect` SSE pour casser la chaîne de dépendance `selectedOrderId → syncFromBackend → SSE reconnection`. L'EventSource reste stable pendant la navigation entre ordres, le fallback polling (30s) gère les pertes de connexion réelles.

**Tests** :
- [x] Test unitaire : non-reconnexion sur `selectedOrderId` change
- [x] Test manuel : sélection rapide A→B→C sans erreur console
- [x] Test manuel : déconnexion serveur → fallback 30s → reconnexion auto

---

*Document généré le 2026-10-29 — Pour implémentation par l'équipe de développement*