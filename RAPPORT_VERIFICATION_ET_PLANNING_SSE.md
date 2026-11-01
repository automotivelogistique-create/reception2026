# Rapport de Vérification & Planning de Résolution — Boucle SSE / Sync

## Contexte
Ce document fait suite à la vérification technique du rapport d'anomalie concernant les boucles de connexions **Server-Sent Events (SSE)** et d'appels répétés à `/prep/api/sync` lors du chargement du navigateur.
Il dresse un audit critique des constatations précédentes, expose les régressions identifiées dans les modifications récentes et fournit un planning d'action complet pour stabiliser l'application sans régression.

---

## 1. Synthèse de l'Audit Technique

### 1.1. Points confirmés et pertinents du rapport initial

| Élément audité | Statut | Analyse technique |
|---|---|---|
| **Dépendance `currentUser`** | ✅ Validé | L'inclusion d'objets d'état changeants dans les dépendances d'effets réseau créait un cycle de réabonnements SSE continus. |
| **Timer local de fallback** | ✅ Validé | Le timer local n'était pas nettoyé lors des réexécutions, causant une accumulation d'intervalles de polling en tâche de fond. |
| **Manque de debounce sur `onerror`** | ✅ Validé | Sans temporisation, chaque tentative de reconnexion native de l'EventSource déclenchait immédiatement un cycle de requêtes HTTP `/sync`. |
| **Dépendance `selectedOrderId`** | ✅ Validé | Variable d'affichage inutile dans la logique de synchronisation, provoquant l'instabilité des références de fonction. |
| **Absence d'`AbortController` dans `App.tsx`** | ✅ Validé | Provoquait des erreurs HTTP 499 (Client Closed Request) lors du remontage précoce du composant racine. |

---

### 1.2. Anomalies et régressions critiques découvertes (non signalées dans le rapport initial)

Lors de l'inspection approfondie du code source issu des premières modifications, plusieurs anomalies critiques ont été mises en évidence :

#### A. 🔴 Bug Bloquant : Court-circuit du chargement initial (`PreparationModule.tsx:198-204`)
* **Localisation :** [PreparationModule.tsx](file:///c:/Users/soufien/Downloads/reception2026-main/reception2026-main/preparation/PreparationModule.tsx#L103-L255)
* **Description :**
  - La variable `mountedRef` est initialisée à `false` (L103).
  - L'effet de synchronisation initiale au montage (L198-L204) commence par :
    ```typescript
    if (!mountedRef.current || syncInProgressRef.current) return;
    ```
  - La variable `mountedRef.current` n'est mise à `true` que dans l'effet SSE suivant (L254).
* **Conséquence :** Les effets React s'exécutant dans l'ordre de leur déclaration, `mountedRef.current` vaut toujours `false` lors de l'exécution de la synchronisation initiale. **L'appel `syncFromBackend` au démarrage est purement et simplement abandonné silencieusement.**

#### B. 🟠 Anti-pattern React : Référence dans le tableau de dépendances (`PreparationModule.tsx:375`)
* **Localisation :** [PreparationModule.tsx](file:///c:/Users/soufien/Downloads/reception2026-main/reception2026-main/preparation/PreparationModule.tsx#L375)
* **Description :**
  ```typescript
  useEffect(() => {
    ...
  }, [apiBaseUrlRef.current]);
  ```
* **Conséquence :** En React, la mutation d'une propriété `.current` d'une `useRef` ne déclenche aucun re-rendu. Si l'URL de l'API change (par exemple lors de la modification de l'adresse IP dans les réglages mobiles/APK), la connexion SSE n'est jamais relancée vers la nouvelle destination.

#### C. 🟠 Boucle de dépendance potentielle résiduelle (`PreparationModule.tsx:184-193`)
* **Localisation :** [PreparationModule.tsx](file:///c:/Users/soufien/Downloads/reception2026-main/reception2026-main/preparation/PreparationModule.tsx#L184-L193)
* **Description :**
  `syncFromBackend` conserve `currentUser` dans son tableau de dépendances (L193). Or, à l'intérieur de cette même fonction (L184), elle invoque `setCurrentUser(merged)`.
* **Conséquence :** Bien que l'effet SSE ne dépende plus directement de `currentUser`, toute référence appelant `syncFromBackend` subit une instabilité référenceelle à chaque mise à jour utilisateur.

#### D. 🟡 Politique de cache Nginx / Vite fragile (`Dockerfile:19` et `nginx.conf`)
* **Localisation :** [Dockerfile](file:///c:/Users/soufien/Downloads/reception2026-main/reception2026-main/Dockerfile#L19), [nginx.conf](file:///c:/Users/soufien/Downloads/reception2026-main/reception2026-main/nginx.conf#L18-L22)
* **Description :**
  - L'ajout d'une variable `?v=TIMESTAMP` via `sed` sur le fichier HTML au build est un contournement fragile.
  - Le fichier `index.html` est servi par Nginx sans en-tête d'invalidation explicite (`Cache-Control: no-cache, no-store, must-revalidate`).
* **Conséquence :** Les navigateurs et webviews mobiles conservent `index.html` en cache local et nécessitent un rechargement forcé (« Hard Refresh »), inapplicable sur les douchettes et tablettes industrielles de préparation.

---

## 2. Planning d'Action pour la Résolution Définitive

Ce planning se déroule en **5 phases distinctes** pour assurer une stabilisation complète et durable.

```
+-----------------------------------------------------------------------------------+
| PHASE 1 : Assainissement du cycle de vie React (PreparationModule.tsx)             |
|   - Corriger mountedRef pour restaurer le chargement initial                      |
|   - Découpler syncFromBackend de currentUser via des refs                         |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
| PHASE 2 : Normalisation de la connexion SSE                                       |
|   - Corriger les dépendances de l'effet SSE ([apiBaseUrl] au lieu de ref)         |
|   - Harmoniser la gestion d'erreurs et de reconnexion avec hooks/useSSE.ts        |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
| PHASE 3 : Stratégie de mise en cache HTTP & Build                                 |
|   - Configurer Nginx : no-cache sur index.html, immutable sur assets/             |
|   - Nettoyer le Dockerfile (suppression du sed TIMESTAMP)                         |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
| PHASE 4 : Campagne de validation et tests d'endurance                             |
|   - Test de rafraîchissement rapide (F5 x 10)                                      |
|   - Test de résilience aux pannes backend (coupure / rétablissement du réseau)   |
|   - Validation multi-supports (desktop, tablettes, terminaux mobiles)             |
+-----------------------------------------------------------------------------------+
                                          |
                                          v
+-----------------------------------------------------------------------------------+
| PHASE 5 : Déploiement et revue de conformité                                      |
|   - Audit des logs Nginx (aucun code 499)                                         |
|   - Audit des connexions actives sur prep-backend (1 client = 1 socket SSE)       |
+-----------------------------------------------------------------------------------+
```

---

### Phase 1 : Assainissement du cycle de vie React
* **Objectif :** Rétablir sans faille le chargement initial des données et garantir la stabilité des hooks.
* **Actions prévues :**
  1. **Correction du montage :**
     - Initialiser `mountedRef.current = true` dès l'instanciation ou utiliser un effet dédié s'exécutant au montage pour armer la référence.
     - Permettre à l'effet de synchronisation initiale `syncFromBackend` d'aboutir sans être bloqué par un flag prématuré.
  2. **Découplage de `syncFromBackend` :**
     - Remplacer l'usage direct de `currentUser` dans le corps de `syncFromBackend` par `currentUserRef.current`.
     - Retirer `currentUser` du tableau de dépendances de `useCallback` afin que `syncFromBackend` conserve une référence stable.

---

### Phase 2 : Normalisation de la connexion SSE
* **Objectif :** Rendre la connexion temps réel résiliente aux modifications d'URL et aux instabilités réseau.
* **Actions prévues :**
  1. **Correction du tableau de dépendances de l'effet SSE :**
     - Remplacer `[apiBaseUrlRef.current]` par la valeur primitive réactive `[apiBaseUrl]`.
  2. **Harmonisation de la reconnexion :**
     - Aligner le comportement du module préparation avec celui existant dans `hooks/useSSE.ts` (module réception).
     - Laisser le navigateur gérer les micro-coupures de connexion via le mécanisme natif d'EventSource.
     - Ne basculer sur le polling de secours (fallback) qu'après un délai d'échec prolongé confirmé (> 15 secondes) et couper immédiatement ce polling dès la réception d'un événement `connected` ou `heartbeat`.

---

### Phase 3 : Stratégie de mise en cache HTTP & Build
* **Objectif :** Rendre les mises à jour transparentes pour les utilisateurs sans nécessiter de « Ctrl+F5 ».
* **Actions prévues :**
  1. **Configuration Nginx (`nginx.conf`) :**
     - Ajouter un bloc dédié pour `index.html` :
       ```nginx
       location = /index.html {
           add_header Cache-Control "no-cache, no-store, must-revalidate";
           expires 0;
       }
       ```
     - Conserver le cache long terme (`Cache-Control: public, max-age=31536000, immutable`) exclusivement pour les fichiers statiques hashés situés dans `/assets/`.
  2. **Nettoyage du `Dockerfile` :**
     - Retirer l'instruction `sed` qui altère le HTML généré. Laisser Vite gérer nativement les hashes d'empreinte numérique sur les bundles JavaScript et CSS.

---

### Phase 4 : Validation et tests d'endurance
* **Objectif :** Valider formellement la fin des boucles SSE et la stabilité des ressources.
* **Protocoles de test :**
  1. **Test de rafraîchissement compulsif :**
     - Rafraîchir la page 5 fois en moins de 10 secondes.
     - *Critère de succès :* Les logs de `prep-backend` ne doivent afficher qu'une seule déconnexion et reconnexion nette par onglet actif, sans multiplication d'IDs de sessions SSE.
  2. **Test de coupure / rétablissement backend :**
     - Stopper le conteneur `prep-backend` pendant 20 secondes, puis le redémarrer.
     - *Critère de succès :* Absence de saturation réseau (pas de tempête de requêtes). Le badge UI passe en état déconnecté, puis revient automatiquement en « En direct » dès la réouverture du service.
  3. **Test d'absence d'erreurs 499 :**
     - Vérifier dans `docker logs logistique-nginx --tail=100` que toutes les requêtes d'initialisation (`/api/articles`, `/api/suppliers`, `/api/clients`, `/prep/api/sync`) retournent un code HTTP `200` et aucun code `499`.

---

### Phase 5 : Déploiement et Clôture
* **Objectif :** Mise en production contrôlée.
* **Actions prévues :**
  1. Build de l'image Docker avec la nouvelle configuration de cache.
  2. Redémarrage propre des conteneurs via `docker-compose up -d --build`.
  3. Contrôle final des métriques de connexions et archivage du dossier d'incident.

---

**Document créé le :** 30/10/2026  
**Type de document :** Rapport de vérification et feuille de route technique  
**Statut :** Plan d'action prêt pour implémentation
