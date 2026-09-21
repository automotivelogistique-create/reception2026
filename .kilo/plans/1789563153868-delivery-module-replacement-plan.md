# Plan : Remplacement du Module Livraison par le Module Livraison Complet

## Contexte du Projet

**Réception2026** — Application full-stack logistique (React 19 + TypeScript + Vite / FastAPI + PostgreSQL).
Déploiement : Docker Compose + Capacitor (Android). Code source : `reception2026-main/`.

## Analyse de l'État Actuel du Module Livraison

Le module Livraison existe **actuellement comme un mode parallèle** de la réception, pas comme un module séparé :

| Artefact | Emplacement | Fonction |
|---|---|---|
| `types.ts:92` | `AppMode = 'RECEPTION' \| 'DELIVERY' \| 'PREPARATION'` | Mode Livraison dans les types |
| `models.py:18-20` | `AppModeEnum.RECEPTION, DELIVERY` | Enum backend |
| `App.tsx:87-103` | `uiConfig` avec thème sky (Livraison) vs indigo (Réception) | UI dynamique par mode |
| `App.tsx:475-487` | `DELIVERY` → tierce partie type `client` | Logique création session |
| `CreateReceptionModal.tsx:23-60` | `generateDeliveryReference` + préfixe BL | Génération référence BL |
| `AuthContext.tsx:194-208` | `generateDeliveryReference()` | Compteur livraison |
| `ConfigurationScreen.tsx:530-541` | Préfixe/compteur BL config | Config système |
| `services/api.ts` | `api.sessions.*`, `api.clients.*` | Client API (pas d'expéditeurs) |
| `components/PackingList.tsx` | Packing list existant (imprimeur par palette) | Presque équivalent à ColisagePrintModal |
| `components/BarcodeScanner.tsx` | Scan par saisie clavier focusée | Pas d'écouteur buffer global HID |
| `vite.config.ts` | Pas de `base: './'` | — |
| `capacitor.config.ts` | `cleartext: true` seulement | Pas `androidScheme`, pas `allowMixedContent` |
| `backend/models.py` | `articles.weight` ✓ existe | `expediteurs` ✗ absent, `colis_data` ✗ absent |
| `backend/alembic/versions/001` | Schéma initial | Pas de migration pour colis_data/expediteurs |
| `index.html:6` | `<title>Pointage Pro - Livraison</title>` | — |

**État :** Le mode Livraison existe mais est **basique** — il réutilise l'infrastructure de scan/réconciliation de la Réception sans gestion de colisage, d'expéditeurs, ni d'optimisation pour les douchettes Android.

## Correspondance Plan d'Implémentation ↔ Codebase

| # | Élément du plan | Emplacement cible | État |
|---|---|---|---|
| 1 | `capacitor.config.ts` (androidScheme, allowMixedContent, cleartext) | `capacitor.config.ts:3-10` | À modifier |
| 2 | `vite.config.ts` (`base: './'`) | `vite.config.ts:7` | À modifier |
| 3 | BarcodeScanner écouteur buffer clavier HID | `components/BarcodeScanner.tsx` ou `hooks/useKeyboardBuffer.ts` | À créer/modifier |
| 4 | SSE EventBus + endpoints sessions livraison | `backend/routes/sessions.py` + `backend/routes/events.py` | Existant pour scans ; à étendre |
| 5 | `useSSE` debounce 500ms + `useMutationQueue` | `hooks/useSSE.ts` + `hooks/useMutationQueue.ts` | Existant ; à adapter pour colis |
| 6 | `ColisagePrintModal.tsx` | `components/ColisagePrintModal.tsx` | À créer |
| 7 | Table `expediteurs` | `backend/models.py` + migration | À créer |
| 8 | `colis_data` JSONB sur sessions | `backend/models.py:86` (classe Session) | À créer |
| 9 | `backend/routes/expediteurs.py` | CRUD expéditeurs | À créer |
| 10 | `build_apk.ps1` | Racine projet | À créer |
| 11 | `articles.weight` | `backend/models.py:82` | ✓ Déjà fait |
| 12 | SSE existant (`sessions_changed`, `session_scanned`) | `backend/routes/sessions.py`, `hooks/useSSE.ts` | ✓ Déjà fait |
| 13 | `useMutationQueue` existant | `hooks/useMutationQueue.ts` | ✓ Déjà fait |

## Décisions de Conception

1. **`expediteurs`** : Table séparée de `clients`. Un expéditeur = l'entité qui envoie les marchandises (ex: "GD Tunisie"), le destinataire client est déjà géré via `clients`. Modèle 1:1 avec `Client` (id, name, address, phone, email, created_at). CRUD identique à `clients.py`.

2. **`colis_data`** : JSONB sur `sessions` structuré comme suit :
   ```json
   {
     "palettes": {
       "PAL-001": {
         "prepared_by": "operator",
         "items": [
           {"code": "ABC-001", "designation": "...", "qty_total": 10, "qty_per_colis": 2, "nb_colis": 5, "order_number": "CMD-1", "weight": 2.5}
         ]
       }
     }
   }
   ```
   Chaque ligne a une clé `row_key` composée de `"{palette}|{code}|{order_number}"` pour le DELETE.

3. **ScanPage.tsx mentionné dans le plan** : ne existe pas dans le codebase. Correspond à la logique de scan existante répartie dans `BarcodeScanner.tsx`, `UnifiedSearchScan.tsx`, `DesktopReceptionView.tsx`, `MobileReceptionView.tsx`. L'écouteur HID sera un hook partagé (`useKeyboardBuffer`) consommé par `UnifiedSearchScan` (mobile/desktop unifié).

4. **Migration DB** : Le projet utilise `Base.metadata.create_all` (lifespan `main.py:72`) + Alembic. La nouvelle migration Alembic (`003_add_expediteurs_and_colis_data`) doit être créée. Le `create_all` auto-créera les nouvelles tables/colonnes à froid ; les environnements existants auront besoin de la migration Alembic.

5. **`expediteur_id` sur sessions** : FK nullable vers `expediteurs.id`. Pour compatibilité ascendante, les sessions existantes auront `expediteur_id = NULL` (défaut "GD Tunisie" via `senderInfo` dans PackingList).

## Flux de Données

```
DOUCHETTE ANDROID (scanner laser HID)
  │
  │ [1] Buffer clavier global → useKeyboardBuffer hook
  │     Parse: "Code;Order;Qty" | "Code;Qty" | "Code"
  │
  │ [2] UnifiedSearchScan.onBarcodeDetect → App.handleScan(code, qty, orderNum)
  │
  │ [3] App.tsx → useMutationQueue.enqueue → api.sessions.addScan(...)
  │     POST /api/sessions/{id}/scans
  │
  │ [4] Backend sessions.py:add_scan → db.commit
  │     bus.publish("session_scanned", {"session_id": id})
  │
  └─[SSE] EventBus → /api/events → useSSE (debounce 500ms)
  │      → refetchSessionDetail → UI mise à jour temps réel
  │
  ── COLISAGE ──
  PUT /api/sessions/{id}/colis { colis_data } → bus.publish("sessions_changed")
  DELETE /api/sessions/{id}/colis/{row_key} → bus.publish("sessions_changed")
  POST /api/sessions/{id}/assign-palette { palette_id } → bus.publish("sessions_changed")
  ColisagePrintModal.tsx → window.print() / Capacitor Print API
```

## Éléments à Risque / Limitations

- **`scan_source_enum`** : La migration `2f6539ef46ca` a ajouté `QC_MANUAL` à la main via `ALTER TYPE`. Le modèle `models.py` (`ScanSourceEnum`) inclut `QC_MANUAL` mais la migration `001` initiale n'a pas `QC_MANUAL`. Vérifier la cohérence entre modèle et migration existante.
- **`app_mode_enum` dans 001** : `AppModeEnum` au backend inclut `RECEPTION`, `DELIVERY` mais pas `PREPARATION`. La migration `001` définit `('RECEPTION', 'DELIVERY')`. OK.
- **PackingList.tsx vs ColisagePrintModal.tsx** : PackingList existe déjà et est très similaire. Le plan crée ColisagePrintModal comme version améliorée. Décider à l'implémentation si PackingList est remplacé ou si ColisagePrintModal est distinct.
- **`.gitignore:27`** : `android/` est gitignoré. Le dossier android existe localement mais ne sera pas versionné. Le build_apk.ps1 doit gérer le sync Capacitor.
- **SSE `config_changed`** : Le hook `useSSE.ts` écoute `config_changed` mais le backend `config.py` publie via `bus.publish("config_changed")` sans données JSON. Vérifier compatibilité.

## Plan d'Implémentation Ordonencé

### Phase A — Configuration Android & Build (priorité infrastructure)

**A1. `[MODIFY]` `capacitor.config.ts`**
- Ajouter `android: { allowMixedContent: true, webContentsDebuggingEnabled: true }`
- Changer `server: { cleartext: true, androidScheme: 'http' }`

**A2. `[MODIFY]` `vite.config.ts`**
- Ajouter `base: './'` au build config (au niveau racine du retour `defineConfig`)

**A3. `[NEW]` `build_apk.ps1`** (racine projet)
- Étapes : `npm run build` → `npx cap sync android` → `cd android && ./gradlew assembleDebug` → copier `app-debug.apk` vers racine (`optipick-logistique-debug.apk`)
- Paramètre `-Mode Release` optionnel pour `assembleRelease`
- Logging + vérification d'existence du fichier APK

### Phase B — Optimisation Scanner Douchette HID (Android)

**B1. `[NEW]` `hooks/useKeyboardBuffer.ts`**
- Écouteur global `document.addEventListener('keydown')`
- Bufferisation des frappes dans un timeout (30-50ms) — regroupe les scans laser
- Délégue `Enter` (ou fin de buffer) comme déclencheur
- Parse les formats : `Code;Order;Qty`, `Code;Qty`, `Code`
- Callback `onBarcode(code, qty, orderNum)`
- Refocus auto du champ texte après scan

**B2. `[MODIFY]` `components/UnifiedSearchScan.tsx`** (ou `BarcodeScanner.tsx`)
- Consommer `useKeyboardBuffer` pour la capture HID
- Garder le mode recherche textuelle existant
- Appeler `onBarcodeDetect` depuis le hook au lieu de la détection `;` dans `onChange`

**B3. `[MODIFY]` `backend/routes/events.py`** (optionnel)
- Vérifier que `session_scanned` est bien publié (déjà fait en sessions.py:232)

### Phase C — Schéma de Base de Données & Modèles

**C1. `[MODIFY]` `backend/models.py`**
- Ajouter `Expediteur(Base)` — table `expediteurs` (id, name, address, phone, email, created_at)
- Ajouter `colis_data = Column(JSONB, default=dict)` sur la classe `Session`
- Ajouter `expediteur_id = Column(UUID(as_uuid=True), ForeignKey("expediteurs.id"), nullable=True)` sur `Session`
- Ajouter `relationship("Expediteur", ...)` back-populates (optionnel, car FK nullable)

**C2. `[NEW]` `backend/alembic/versions/003_add_expediteurs_and_colis_data.py`**
- `CREATE TABLE expediteurs (...)` (UUID PK, name, address, phone, email, created_at)
- `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS colis_data JSONB DEFAULT '{}'`
- `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS expediteur_id UUID REFERENCES expediteurs(id)`

**C3. `[NEW]` `backend/routes/expediteurs.py`**
- CRUD complet (list, create, update, delete) — s'inspirer de `clients.py`
- Routes sous `/api/expediteurs/`
- RBAC : `manage_expediteurs` (nouveau droit) — réutiliser `require_right`

**C4. `[MODIFY]` `backend/schemas.py`**
- Ajouter `ExpediteurCreate`, `ExpediteurOut`
- Ajouter `colis_data` et `expediteur_id` dans `SessionCreate`/`SessionUpdate` (optionnel)

**C5. `[MODIFY]` `backend/main.py`**
- Enregistrer `app.include_router(expediteurs.router)` (ligne 198)
- Ajouter `alter table` pour `colis_data` dans le lifespan si nécessaire (compatibilité)

**C6. `[MODIFY]` `types.ts` + `services/api.ts`**
- Ajouter interface `Expediteur` et types `colis_data`
- Ajouter `api.expediteurs = { list, create, update, delete }`
- Ajouter `api.sessions.updateColis()`, `api.sessions.deleteColisLine()`, `api.sessions.assignPalette()`

### Phase D — Endpoints Sessions Livraison (colisage + palette)

**D1. `[MODIFY]` `backend/routes/sessions.py`**
- `PUT /api/sessions/{session_id}/colis` — met à jour `colis_data` JSONB
  - Payload : `{ colis_data: {...} }`
  - `bus.publish("sessions_changed", {"session_id": …})`
- `DELETE /api/sessions/{session_id}/colis/{row_key}` — supprime une ligne et scans associés
  - Payload optionnel pour identifiants de scans à purger
  - `bus.publish("sessions_changed", {"session_id": …})`
- `POST /api/sessions/{session_id}/assign-palette` — assigne palette_id à des scans
  - Payload : `{ palette_id: str, scan_ids?: [str] }`
  - `bus.publish("sessions_changed", {"session_id": …})`
- Ajouter droit RBAC : `manage_colisage` (ou réutiliser `scan_articles`/`change_session_status`)

**D2. `[MODIFY]` `hooks/useSSE.ts`**
- Vérifier que `sessions_changed` déclenche `refetchSessions` (déjà fait)
- Aucun nouveau handler SSE nécessaire (réutilise `sessions_changed`)

### Phase E — Composant d'Impression (ColisagePrintModal)

**E1. `[NEW]` `components/ColisagePrintModal.tsx`**
- Modal imprimable (`<div id="print-area">`) avec `@media print`
- En-tête : RÉFÉRENCE FACTURE, DESTINATAIRE, EXPÉDITEUR (expéditeur depuis `expediteurs`), PALETTE N°, PRÉPARÉ PAR, DATE
- Tableau bilingue : Référence, N° Colli, Q.tè per Colli, Q.tà Total, Numero Ordine, Peso/Poids
- Données depuis `colis_data` session (ou recalculé depuis `scannedItems` groupés par palette)
- Boutons : Imprimer (web), Fermer, (Capacitor Print API si disponible)
- Styles `@media print` : cacher boutons, couleurs noires, A4

**E2. `[MODIFY]` `App.tsx`**
- Intégrer ouvrir/fermer `ColisagePrintModal`
- Bouton "Imprimer Liste de Colisage" visible en mode DELIVERY + palette sélectionnée
- Passer `colis_data`, `expediteur`, `scannedItems` filtrés par palette

### Phase F — Intégration Frontend Delivery Mode

**F1. `[MODIFY]` `App.tsx`** (mode DELIVERY)
- Charger `expediteurs` au login (dans le `useEffect` ligne 305)
- Passer `expediteurs` à `CreateReceptionModal` pour le sélecteur expéditeur
- Mise à jour `SessionMetadata` pour inclure `colis_data?`, `expediteur_id?`

**F2. `[MODIFY]` `components/CreateReceptionModal.tsx`**
- Ajouter sélecteur d'expéditeur en mode DELIVERY (liste déroulante `expediteurs`)
- Sauvegarder `expediteur_id` dans le payload session

**F3. `[MODIFY]` `components/ConfigurationScreen.tsx`**
- Ajouter gestion expéditeurs (ou réutiliser `ThirdPartyModal` avec type EXPEDITEUR)

**F4. `[MODIFY]` `types.ts`**
- Ajouter `Expediteur` interface
- Étendre `SessionMetadata` avec `colis_data?: ColisData` et `expediteur?: Expediteur`

### Phase G — Validation & Migration

**G1. Migration DB**
- Exécuter `alembic upgrade head` (ou relayer via Docker)
- Vérifier `colis_data` et `expediteurs` créés

**G2. Tests de compilation**
- `npm run build` — vérifier pas d'erreurs TypeScript
- `npx tsc --noEmit` (si disponible) — check types
- `python -m pytest` ou `python -c "import models; import schemas"` — check imports backend

**G3. Tests fonctionnels Android**
- `npm run build` → `npx cap sync android` → `cd android && ./gradlew assembleDebug`
- APK généré dans `android/app/build/outputs/apk/debug/app-debug.apk`
- Scanner laser HID : tirs successifs `Code;Order;Qty` et codes simples → vérifier enregistrement + focus auto
- SSE : changement sur un poste visible instantanément sur autre poste
- ColisagePrintModal : impression rendu correct

**G4. Tests API**
- `GET /api/expediteurs/` — liste vide ou expéditeurs
- `PUT /api/sessions/{id}/colis` — mise à jour colis_data
- `DELETE /api/sessions/{id}/colis/{row_key}` — suppression ligne
- `POST /api/sessions/{id}/assign-palette` — assignation palette

## Séquencement Recommandé

```
Phase A (config Android + build) → Phase B (scanner HID) → Phase C (DB/schema)
  → Phase D (endpoints) → Phase E (ColisagePrintModal) → Phase F (intégration)
  → Phase G (validation)
```

Raisons : A/B sont indépendants du backend. C est la base pour D/E/F. E dépend de C+D. F intègre le tout. G valide en dernier.

## Points de Migration / Compatibilité Ascendantique

- **`colis_data`** : valeur par défaut `{}` → les sessions existantes ne sont pas impactées.
- **`expediteur_id`** : nullable → pas de rupture. Fallback à "GD Tunisie" (senderInfo dur dans PackingList.tsx:22).
- **`articles.weight`** : déjà présent, pas de migration nécessaire.
- **`scan_source_enum`** : migration existante `2f6539ef46ca` ajoute `QC_MANUAL`. Modèle cohérent. Aucune action.
- **Frontend** : le mode DELIVERY existant continue de fonctionner ; les nouvelles features (colisage, expéditeurs) sont ajoutées sans casser l'existant.

## Questions/Ouvert

1. **ColisagePrintModal vs PackingList** : PackingList.tsx existe déjà et fait presque exactement ce que décrit ColisagePrintModal. Décider : (a) remplacer PackingList par ColisagePrintModal, (b) garder les deux, (c) faire de ColisagePrintModal un wrapper. → **Recommandation : (a)** — ColisagePrintModal remplace PackingList en y intégrant `colis_data` et expéditeurs gérés.
2. **Droit RBAC `manage_expediteurs`** : nouveau droit nécessite migration des droits (main.py seed + types.ts DEFAULT_RIGHTS). → **Recommandation : oui, ajouter le droit.**
3. **`ScanPage.tsx`** : n'existe pas. Le hook `useKeyboardBuffer` sera consommé par `UnifiedSearchScan` (déjà utilisé par Desktop + Mobile ReceptionView). → **Pas de nouveau fichier ScanPage.**
4. **Expediteur par défaut** : garder "GD Tunisie" en dur ou le rendre configurable via table expediteurs ? → **Recommandation : table expediteurs + un expéditeur par défaut seedé.**
