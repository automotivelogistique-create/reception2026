# Rapport d'anomalie — Boucle SSE / Sync au chargement du navigateur

## Contexte
Lors de l'ouverture du navigateur (nouvel onglet ou rafraîchissement), une boucle rapide de connexions Server-Sent Events (SSE) et d'appels `/prep/api/sync` se déclenche, consommant les ressources du navigateur (ERR_INSUFFICIENT_RESOURCES) et du backend prépa.

---

## Symptômes observés

| Symptôme | Preuve |
|----------|--------|
| Connexions SSE rapides (connect/disconnect toutes les 1-2s) | `prep-backend` logs : `SSE client X connected (1 total)` / `SSE client X disconnected (0 total)` avec IDs séquentiels |
| Appels `/prep/api/sync` 3-4 fois par seconde | `nginx access.log` : requêtes répétées sur `/prep/api/sync` |
| ERR_INSUFFICIENT_RESOURCES | Navigateur submergé par les connexions EventSource |
| 499 Client Closed Request sur /api/articles, /api/suppliers, /api/clients | Composant App.tsx se remontant et annulant les fetch en cours |

---

## Causes racines identifiées

### Cause 1 : Dépendance `currentUser` dans le useEffect SSE (PreparationModule)
Le `useEffect` créant l'EventSource avait `currentUser` dans son tableau de dépendances. Chaque mise à jour de l'utilisateur (via sync → setCurrentUser → adoption effect → setCurrentUser) recréait l'EventSource, déclenchant une nouvelle connexion SSE.

**Fichier :** `preparation/PreparationModule.tsx`
**Correction :** Remplacer les dépendances par `[apiBaseUrlRef.current]` uniquement, et ajouter `currentUserRef` avec garde dans l'effet d'adoption.

### Cause 2 : Timer de fallback polling en variable locale (PreparationModule)
Le timer `fallbackTimer` (setInterval 30s) était une variable locale au useEffect. À chaque ré-exécution de l'effet, un nouveau timer était créé sans détruire l'ancien correctement.

**Correction :** Transformer en `useRef` (`fallbackTimerRef`) pour persister entre exécutions.

### Cause 3 : Pas de debounce sur l'erreur SSE (PreparationModule)
`events.onerror` activait le fallback polling immédiatement sans délai, provoquant des réarmements en rafale lors d'erreurs successives.

**Correction :** Ajouter un debounce de 2s via `sseErrorTimeoutRef` avant d'activer le fallback.

### Cause 4 : `selectedOrderId` dans les dépendances de `syncFromBackend` (PreparationModule)
`selectedOrderId` faisait recréer le callback `syncFromBackend` à chaque changement d'ordre sélectionné, instabilisant le `syncFromBackendRef.current`.

**Correction :** Retirer `selectedOrderId` des dépendances (affichage uniquement, non utilisé dans la logique de sync).

### Cause 5 : Absence de garde de montage / AbortController (App.tsx)
Le `useEffect` `loadInitialData` dans `App.tsx` ne possédait pas de garde contre le démontage ni d'`AbortController`. Les requêtes fetch parallèles étaient annulées (499) lorsque le composant se remontait.

**Fichier :** `App.tsx`
**Correction :**
- Ajout de `mountedRef` (useRef) pour bloquer les setState après unmount
- Ajout de `initialDataLoadedRef` (useRef) pour n'exécuter le chargement initial qu'une fois
- Ajout de `AbortController` avec `abort()` dans le cleanup de l'effet
- Vérification `abortController.signal.aborted` avant chaque setState

### Cause 6 : Cache navigateur "immutable" (nginx.conf)
Les fichiers JS étaient servis avec `Cache-Control: "public, immutable"` et `expires 1y`. Le navigateur utilisait l'ancienne version sans les corrections, même après redéploiement.

**Fichier :** `nginx.conf`
**Correction :** Remplacer `"public, immutable"` par `"public"` pour permettre la revalidation.

### Cause 7 : Hash Vite inchangé pour le bundle d'entrée (Dockerfile)
Le fichier `index-fpOfu0oJ.js` (entry point) avait le même hash entre les builds malgré des changements de contenu dans ses dépendances. Le navigateur ne rechargeait pas le nouveau JS.

**Fichier :** `Dockerfile`
**Correction :**
- Ajout de `ARG CACHEBUST=1` et `rm -rf .vite dist` avant `npm run build`
- Ajout d'une balise `?v=TIMESTAMP` sur les balises `<script>` dans `index.html` via `sed`

---

## Fichiers modifiés

| Fichier | Nature du changement |
|---------|---------------------|
| `preparation/PreparationModule.tsx` | 4 corrections : useRef fallbackTimer, debounce onerror, retirer selectedOrderId deps, guards mountedRef + syncInProgressRef |
| `preparation/components/Header.tsx` | Ajout imports `ManufacturingOrder, Message, User` depuis `../types` |
| `App.tsx` | AbortController, mountedRef, initialDataLoadedRef sur loadInitialData |
| `nginx.conf` | Cache-Control "public" au lieu de "public, immutable" ; logs SSE activés |
| `Dockerfile` | ARG CACHEBUST, rm -rf .vite dist avant build, sed cache-buster HTML |

---

## Validation effectuée

| Vérification | Résultat |
|-------------|----------|
| Boucle SSE (prep-backend logs) | ✅ Arrêté — zéro connect/disconnect rapide |
| Requêtes `/prep/api/sync` en rafale | ✅ Arrêté — aucun appel répété dans les logs nginx |
| TypeScript `preparation/*` | ✅ 0 erreur (`tsc --noEmit`) |
| ESLint | ⚠️ Config manquante (pré-existant, non lié aux changements) |
| Nginx access.log — 499 | En cours de validation après hard refresh navigateur |

---

## Instructions pour l'agent suivant

### 1. Valider le déploiement
```bash
# Vérifier que le nouveau build est actif
docker exec logistique-nginx sh -c "grep 'script.*src' /usr/share/nginx/html/index.html"
# Doit afficher : src="/assets/index-DM2cbn4q.js?v=TIMESTAMP"

# Vérifier qu'aucune boucle SSE n'apparaît
docker-compose logs prep-backend
# Doit être propre : aucun "SSE client X connected/disconnected"

# Vérifier qu'aucun 499 n'apparaît sur les API principales
docker logs logistique-nginx --tail=50
# Doit afficher des 200, pas de 499 répétés
```

### 2. Action utilisateur requise
Le navigateur doit effectuer un **hard refresh** (Ctrl+F5 sur desktop, fermer/rouvrir l'onglet sur mobile) pour charger le nouveau JavaScript avec le cache-buster `?v=TIMESTAMP`.

### 3. Si le problème persiste
- Vérifier que le cache navigateur a bien été vidé (hard refresh)
- Vérifier qu'aucun autre onglet n'est ouvert avec l'ancienne version
- Consulter la console navigateur pour d'éventuelles erreurs JavaScript

---

## État actuel
- Nginx rebuildé et redéployé avec toutes les corrections
- Prep-backend en mode PostgreSQL, sans boucle SSE
- App.tsx corrigé (AbortController + guards)
- En attente de validation utilisateur via hard refresh navigateur

---

**Date du rapport :** 30/10/2026  
**Auteur :** Agent de correction (opencode)  
**Statut :** Corrections déployées, validation en attente