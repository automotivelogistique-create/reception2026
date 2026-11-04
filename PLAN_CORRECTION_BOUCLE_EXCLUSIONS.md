# Plan de Correction — Boucle Synchronisation Liste Exclusions (ignored-materials)

> **Analyse basée sur les logs Network (nginx) et Docker (prep-backend)**

---

## 🔴 Constat — Preuves des Logs

### 1. Logs Nginx — Boucle POST toutes les 2 secondes
```
POST /prep/api/ignored-materials HTTP/1.1" 200 2
→ Toutes les 2 secondes exactement (15:30:43, 15:30:45, 15:30:47...)
→ Client: 172.22.0.1 (frontend) → nginx → prep-backend:3025
```

### 2. Logs Prep-Backend — Crash OOM + SSE Instable
```
FATAL ERROR: Reached heap limit Allocation failed - JavaScript heap out of memory
SSE client 1 connected → SSE client 1 disconnected (0 total)
→ Boucle connect/disconnect continue
```

### 3. Cause Racine Identifiée

**Boucle infinie Frontend → Backend → SSE → Frontend :**

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. Frontend modifie ignoredMaterials (ExclusionsView)           │
│    → setIgnoredMaterials()                                      │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│ 2. useEffect [ignoredMaterials] (PreparationModule.tsx:241)     │
│    → POST /prep/api/ignored-materials (debounce 500ms)          │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│ 3. Backend sauvegarde + sseBroadcast('ignored-materials')       │
│    → server.ts:348 appelle sseBroadcast()                       │
│    → sseBroadcast() appelle syncAll() → requête DB lourde       │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│ 4. SSE handler Frontend (PreparationModule.tsx:327)             │
│    → events.addEventListener('ignored-materials', ...)          │
│    → setIgnoredMaterials(ignored) ← RE-DÉCLENCHE useEffect !    │
└──────────────────────────┬──────────────────────────────────────┘
                           ▼
                    RETOUR ÉTAPE 1 → BOUCLE INFINIE
```

---

## 🎯 Plan de Correction — 4 Phases

### Phase 1 — Casser la Boucle Frontend (IMMÉDIAT)

| Action | Fichier | Ligne | Description |
|--------|---------|-------|-------------|
| **1.1** Vérifier/corriger le guard `isSavingIgnoredRef` | `PreparationModule.tsx` | ~241, ~332 | Le guard ajouté précédemment doit bloquer le re-déclenchement |
| **1.2** Ajouter comparaison profonde avant `setIgnoredMaterials` | `PreparationModule.tsx` | ~332 | Ne mettre à jour que si les données ont vraiment changé |
| **1.3** Augmenter debounce save 500ms → 2000ms | `PreparationModule.tsx` | ~241 | Réduire fréquence des saves |

### Phase 2 — Optimiser Backend SSE (CRITIQUE)

| Action | Fichier | Ligne | Description |
|--------|---------|-------|-------------|
| **2.1** `sseBroadcast` NE PAS appeler `syncAll()` | `server.ts` | ~60-96 | `syncAll()` fait des requêtes DB lourdes → OOM |
| **2.2** Broadcast léger : envoyer seulement l'event type | `server.ts` | ~60-96 | Client fait `/sync` si besoin |
| **2.3** Augmenter mémoire Node.js | `package.json` / Dockerfile | - | `--max-old-space-size=512` |
| **2.4** Nettoyer clients SSE morts plus agressivement | `server.ts` | ~90-95 | Éviter fuites mémoire |

### Phase 3 — Stabiliser SSE & Mémoire Backend

| Action | Fichier | Description |
|--------|---------|-------------|
| **3.1** Limiter `sseClients` array size | `server.ts` | Max 100 clients, purge old |
| **3.2** Heartbeat + timeout cleanup | `server.ts` | Détecter clients morts |
| **3.3** Backend health check | Dockerfile | `HEALTHCHECK` pour restart auto |

### Phase 4 — Tests & Validation

| Test | Critère Succès |
|------|----------------|
| Modifier exclusion → 1 seul POST | 0 boucle POST |
| SSE stable 10 min | 0 disconnect/reconnect |
| Mémoire backend stable | < 200MB, pas OOM |
| Multi-navigateur sync | < 2s propagation |

---

## 📋 Ordre d'Exécution Recommandé

```
1. Frontend: Corriger guard + comparaison (PreparationModule.tsx)     → 30 min
2. Backend: Optimiser sseBroadcast (server.ts)                        → 45 min
3. Backend: Mémoire Node.js + healthcheck                            → 15 min
4. Rebuild + Test complet                                            → 30 min
TOTAL: ~2h
```

---

## 🔍 Points de Vigilance

| Risque | Mitigation |
|--------|------------|
| Guard `isSavingIgnoredRef` inefficace (closure) | Test unitaire + log debug |
| `syncAll()` supprimé → données stale | Client appelle `/sync` après event |
| Mémoire OOM persistante | `--max-old-space-size=512` + healthcheck |
| SSE disconnect fréquent | Heartbeat 30s + cleanup timeout 60s |

---

## 📝 Fichiers à Modifier

| Fichier | Phase | Priorité |
|---------|-------|----------|
| `preparation/PreparationModule.tsx` | 1 | 🔴 CRITIQUE |
| `preparation/backend/server.ts` | 2, 3 | 🔴 CRITIQUE |
| `preparation/backend/Dockerfile` | 3 | 🟠 HAUTE |
| `preparation/backend/package.json` | 3 | 🟠 HAUTE |

---

*Plan prêt pour exécution. Temps estimé : 2h.*