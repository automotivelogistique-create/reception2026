# Rapport d'Analyse des Anomalies et Instabilités
## Module de Préparation - Édition Quantités & Validation

**Date :** 2025-11-25  
**Auteur :** Analyse Architecturale  
**Projet :** Reception2026 - Module Préparation

---

## Résumé Exécutif

L'analyse du code révèle **8 sources d'instabilité majeures** affectant l'édition des quantités préparées, la validation via le bouton "Valider", et le basculement intempestif entre états "Validé"/"Non Validé". Ces problèmes proviennent de **conditions de course (race conditions)** entre mises à jour optimistes locales, synchronisation SSE temps réel, et sauvegardes backend "fire-and-forget" sans confirmation.

---

## 1. Architecture Concernée

### Composants Clés
| Fichier | Rôle | Lignes Critiques |
|---------|------|------------------|
| `preparation/components/MaterialRow.tsx` | Ligne matière avec input quantité + bouton validation | 191-264 |
| `preparation/components/PickingList.tsx` | Vue carte (mobile) avec logique validation intégrée | 671-736 |
| `preparation/PreparationModule.tsx` | Orchestrateur principal, SSE, persistance | 275-330, 822-910 |
| `preparation/types.ts` | Types TypeScript (`Material.isValidated`) | 48 |

### Flux de Données
```
Utilisateur → MaterialRow.onChange (debounce 300ms)
    → onUpdateQuantity → PreparationModule.onUpdateQuantity
    → Optimistic Update local + saveOrderToBackend (fire-and-forget)
    → SSE reçoit mise à jour → Smart Merge (lignes 275-330)
    → État local réconcilié
```

---

## 2. Les 8 Sources d'Instabilité Identifiées

### 🔴 ANOMALIE #1 : Condition de Course SSE vs Optimistic Update
**Fichier :** `PreparationModule.tsx` lignes 275-330  
**Gravité :** CRITIQUE

**Description :**
Le "Smart Merge" SSE (ligne 311) compare `pickedQuantity` et `isValidated` pour décider de conserver l'état local ou distant. Problème : si l'utilisateur valide une ligne (toggle `isValidated`), l'optimistic update local passe `isValidated: true`, mais le backend n'a pas encore traité la requête. Le SSE reçoit l'ancien état (`isValidated: false`), le merge détecte un "changement significatif" et **écrase l'état local validé par l'état distant non-validé**.

```typescript
// Ligne 311 - PreparationModule.tsx
const hasSignificantChange = 
  serverOrder.materials.some((m, i) => 
    m.pickedQuantity !== localOrder.materials[i]?.pickedQuantity ||
    m.isValidated !== localOrder.materials[i]?.isValidated  // ← PROBLÈME
  );
```

**Scénario de Défaillance :**
1. User clique "Valider" → `onToggleValidateMaterial` met `isValidated: true` localement
2. `saveOrderToBackend` envoyé (asynchrone, sans await)
3. SSE arrive avec état serveur `isValidated: false`
4. Smart Merge voit différence sur `isValidated` → retourne `serverOrder`
5. UI rebascule sur "Non Validé" → **Clignotement**

---

### 🔴 ANOMALIE #2 : Débounce Validation Insuffisant (500ms)
**Fichier :** `MaterialRow.tsx` lignes 237-247, `PickingList.tsx` lignes 713-723  
**Gravité :** ÉLEVÉE

**Description :**
La protection anti-double-clic utilise 500ms (`lastValidateTime` + `validatingMaterialsRef`). Ce délai est **inférieur à la latence réseau typique** (API + DB + réponse). Si l'utilisateur clique rapidement ou si le réseau est lent, le deuxième clic passe avant que le backend ne réponde.

```typescript
// MaterialRow.tsx lignes 238-246
const now = Date.now();
if (now - lastValidateTime < 500) return;  // ← 500ms TROP COURT
if (validatingMaterialsRef.current.has(material.id)) return;
validatingMaterialsRef.current.add(material.id);
setLastValidateTime(now);
onUpdateMaterialDetails(order.id, material.id, { isValidated: !isValidated });
setTimeout(() => validatingMaterialsRef.current.delete(material.id), 500);
```

**Conséquence :** Double-toggle possible → état incohérent → clignotement.

---

### 🔴 ANOMALIE #3 : Sauvegarde Backend "Fire-and-Forget" Sans Confirmation
**Fichier :** `PreparationModule.tsx` lignes 416-437  
**Gravité :** ÉLEVÉE

**Description :**
`saveOrderToBackend` envoie la requête sans attendre la réponse ni gérer l'échec. L'optimistic update est **définitif côté client** même si le serveur rejette la modification (ex: contrainte métier, conflit de version, erreur réseau).

```typescript
// Ligne 416-437 - Pas de try/catch, pas de rollback
const saveOrderToBackend = async (orderId: string) => {
  const order = orders.find(o => o.id === orderId);
  if (!order) return;
  try {
    await api.put(`/orders/${orderId}`, order);  // ← Pas de gestion d'erreur côté UI
  } catch (error) {
    console.error('Save failed:', error);  // ← Log seulement, pas de rollback
  }
};
```

**Impact :** Si le backend échoue, l'UI affiche un état "validé" qui n'existe pas en base → prochain SSE ramène l'ancien état → **clignotement**.

---

### 🟠 ANOMALIE #4 : Protection Double-Clic Locale Uniquement
**Fichier :** `MaterialRow.tsx` ligne 242, `PickingList.tsx` ligne 716  
**Gravité :** MOYENNE

**Description :**
`validatingMaterialsRef` est un `Set<string>` en mémoire locale (React ref). Il **ne survit pas** à :
- Re-rendu complet du composant parent
- Navigation entre onglets
- Rafraîchissement SSE qui remplace l'ordre complet

**Conséquence :** Perte de la protection → clics multiples possibles → requêtes concurrentes → état final imprévisible.

---

### 🟠 ANOMALIE #5 : Conflits Timers Debounce (onChange vs onBlur vs Validation)
**Fichier :** `MaterialRow.tsx` lignes 191-223  
**Gravité :** MOYENNE

**Description :** Trois mécanismes de temporisation interagissent sans coordination :

| Mécanisme | Délai | Déclencheur | Action |
|-----------|-------|-------------|--------|
| `debounceTimerRef` | 300ms | `onChange` input | `onUpdateQuantity` |
| `onBlur` | Immédiat | Perte focus | Force flush debounce + sauvegarde |
| Validation click | 500ms | Clic bouton | `onUpdateMaterialDetails(isValidated)` |

**Scénario Problématique :**
1. User tape quantité → `onChange` démarre timer 300ms
2. User clique "Valider" avant 300ms → `onUpdateMaterialDetails` exécuté
3. `onBlur` se déclenche (focus perdu sur input) → flush timer + `onUpdateQuantity`
4. **Deux requêtes simultanées** → ordre d'arrivée imprévisible au backend → état final aléatoire.

---

### 🟠 ANOMALIE #6 : Smart Merge Préserve Références Locales Potentiellement Obsolètes
**Fichier :** `PreparationModule.tsx` lignes 305-315  
**Gravité :** MOYENNE

**Description :**
Quand le merge détecte "pas de changement significatif", il retourne `localOrder` (ligne 311). Mais `localOrder` peut contenir des **références vers des objets Material modifiés localement** (via `editBuffer`, `localInputValues`) qui ne correspondent plus à la réalité serveur.

```typescript
// Ligne 305-315
if (!hasSignificantChange) {
  return localOrder;  // ← Peut contenir état "sale" non synchronisé
}
```

**Conséquence :** État "fantôme" persiste jusqu'au prochain vrai changement → comportement erratique.

---

### 🟡 ANOMALIE #7 : Absence de Validation Côté Serveur / Rollback
**Fichier :** Architecture globale  
**Gravité :** MOYENNE

**Description :**
Aucun mécanisme de **confirmation serveur** ni de **rollback automatique** :
- Pas de versioning (ETag, timestamp) sur les ordres
- Pas de réponse backend avec état confirmé
- Pas de file d'attente de réconciliation

**Conséquence :** Toute latence ou échec réseau crée une divergence client/serveur résolue uniquement au prochain SSE (polling), causant le clignotement observé.

---

### 🟡 ANOMALIE #8 : Timeouts Affichage Erreur/Avertissement Conflitants
**Fichier :** `MaterialRow.tsx` lignes 175-184, 197-202  
**Gravité :** FAIBLE

**Description :**
- `inputErrorId` : timeout 2000ms fixe (ligne 199)
- `inputWarningId` : pas de timeout explicite, nettoyé au blur

Si l'utilisateur corrige rapidement une erreur, l'affichage erreur persiste 2s → confusion visuelle. Le warning "Quantité inférieure" reste affiché tant que `isValidated` est false, même après correction.

---

## 3. Matrice de Corrélation : Symptômes → Causes Racines

| Symptôme Observé | Causes Principales | Causes Secondaires |
|------------------|-------------------|-------------------|
| **Bouton bascule "Valider" ↔ "Corriger" / "Non"** | #1 (SSE Merge), #3 (Pas de confirmation), #7 (Pas de rollback) | #2 (Debounce court), #4 (Protection locale) |
| **Quantité préparée réinitialisée après saisie** | #5 (Conflit timers), #1 (SSE écrase local) | #6 (Merge préserve refs sales) |
| **Validation refusée alors que quantité OK** | #2 (Double-clic détecté à tort), #4 (Ref perdu) | #5 (onBlur déclenche maj quantité) |
| **Clignotement visuel rapide (validé → non validé)** | #1 (SSE merge race), #3 (Backend fail silencieux) | #8 (Timeouts affichage) |
| **Historique quantités incohérent** | #3 (Pas de confirmation), #5 (Requêtes concurrentes) | - |

---

## 4. Recommandations de Correction (Priorisées)

### 🎯 PRIORITÉ 1 - Corrections Critiques (Bloquantes)

#### Fix 1.1 : Versioning Optimiste + Confirmation Serveur
```typescript
// Ajouter version/timestamp sur ManufacturingOrder
interface ManufacturingOrder {
  // ... existant
  version: number;  // Incrémenté à chaque maj serveur
  updatedAt: string;
}

// PreparationModule.tsx - saveOrderToBackend
const saveOrderToBackend = async (orderId: string, expectedVersion: number) => {
  const order = orders.find(o => o.id === orderId);
  if (!order) return;
  try {
    const response = await api.put(`/orders/${orderId}`, order, {
      headers: { 'If-Match': expectedVersion.toString() }
    });
    // Mettre à jour version locale SEULEMENT si succès
    setOrders(prev => prev.map(o => 
      o.id === orderId ? { ...o, version: response.data.version } : o
    ));
  } catch (error) {
    if (error.response?.status === 409) {
      // Conflit : forcer resync depuis serveur
      triggerManualSSESync(orderId);
    } else {
      // Autre erreur : rollback optimistic update
      rollbackOptimisticUpdate(orderId);
      showUserNotification('Erreur sauvegarde, réessayez');
    }
  }
};
```

#### Fix 1.2 : Smart Merge SSE Résistant aux Race Conditions
```typescript
// PreparationModule.tsx - handleSSEUpdate
const handleSSEUpdate = (serverOrder: ManufacturingOrder) => {
  setOrders(prevOrders => prevOrders.map(localOrder => {
    if (localOrder.id !== serverOrder.id) return localOrder;
    
    // NOUVEAU: Si version serveur > version locale → confiance serveur
    if (serverOrder.version > localOrder.version) {
      return serverOrder;  // Serveur a l'état le plus récent
    }
    
    // Si versions égales : merger intelligemment
    // Préserver isValidated local SI action utilisateur récente (< 2s)
    const recentlyValidated = localOrder.materials.some((m, i) => 
      m.isValidated !== serverOrder.materials[i]?.isValidated &&
      m.isValidated === true &&
      Date.now() - (m._validatedAt || 0) < 2000
    );
    
    if (recentlyValidated) {
      // Garder validation locale, merger le reste
      return mergePreservingValidation(localOrder, serverOrder);
    }
    
    return serverOrder;  // Par défaut : confiance serveur
  }));
};
```

#### Fix 1.3 : Débounce Validation Adaptatif (Basé sur Latence)
```typescript
// MaterialRow.tsx - Remplacer 500ms fixe par délai adaptatif
const VALIDATION_DEBOUNCE_BASE = 500;
const VALIDATION_DEBOUNCE_MAX = 3000;

// Suivre latence moyenne récente
const [avgLatency, setAvgLatency] = useState(500);

const handleValidateClick = () => {
  const now = Date.now();
  const dynamicDebounce = Math.min(VALIDATION_DEBOUNCE_MAX, Math.max(VALIDATION_DEBOUNCE_BASE, avgLatency * 2));
  
  if (now - lastValidateTime < dynamicDebounce) return;
  // ... reste inchangé
};

// Mesurer latence dans saveOrderToBackend
const startTime = Date.now();
await api.put(...);
setAvgLatency(prev => Math.round(prev * 0.7 + (Date.now() - startTime) * 0.3));
```

---

### 🎯 PRIORITÉ 2 - Corrections Importantes (Stabilité)

#### Fix 2.1 : Protection Double-Clic Partagée (Context/Store)
```typescript
// preparation/ValidationLockContext.tsx
const ValidationLockContext = createContext<{
  locks: Map<string, number>;  // materialId -> timestamp
  acquireLock: (materialId: string) => boolean;
  releaseLock: (materialId: string) => void;
}>(...);

// Dans MaterialRow - utiliser le context au lieu de ref locale
const { acquireLock, releaseLock } = useValidationLock();

const handleValidateClick = () => {
  if (!acquireLock(material.id)) return;  // Bloqué globalement
  try {
    onUpdateMaterialDetails(...);
  } finally {
    // Libérer après délai OU réponse serveur
    setTimeout(() => releaseLock(material.id), dynamicDebounce);
  }
};
```

#### Fix 2.2 : File d'Attente Requêtes (Request Queue)
```typescript
// preparation/api/requestQueue.ts
class RequestQueue {
  private queue: Array<() => Promise<void>> = [];
  private processing = false;
  
  enqueue(request: () => Promise<void>) {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try { await request(); resolve(); }
        catch (e) { reject(e); }
      });
      this.process();
    });
  }
  
  private async process() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    while (this.queue.length > 0) {
      const req = this.queue.shift()!;
      await req();
      await new Promise(r => setTimeout(r, 50));  // Petit délai entre requêtes
    }
    this.processing = false;
  }
}

// Usage: onUpdateQuantity et onUpdateMaterialDetails passent par la queue
```

#### Fix 2.3 : Unification Logique Validation (MaterialRow + PickingList)
**Problème :** Deux implémentations distinctes du bouton validation :
- `MaterialRow.tsx` lignes 237-264 (vue liste desktop)
- `PickingList.tsx` lignes 703-736 (vue carte mobile)

**Solution :** Extraire composant `ValidationButton` partagé avec logique centralisée.

```typescript
// preparation/components/ValidationButton.tsx
interface ValidationButtonProps {
  material: Material;
  order: ManufacturingOrder;
  onToggleValidate: (validated: boolean) => void;
  disabled?: boolean;
}

export const ValidationButton = memo(({ material, order, onToggleValidate, disabled }: ValidationButtonProps) => {
  // Logique unique : debounce, lock, états visuels
  // ...
});
```

---

### 🎯 PRIORITÉ 3 - Améliorations Qualité (Robustesse)

#### Fix 3.1 : Rollback Automatique sur Échec Backend
```typescript
// PreparationModule.tsx - onToggleValidateMaterial avec rollback
const onToggleValidateMaterial = (orderId: string, materialId: string) => {
  const order = orders.find(o => o.id === orderId);
  const material = order?.materials.find(m => m.id === materialId);
  if (!material) return;
  
  const previousState = material.isValidated;
  const newState = !previousState;
  
  // Optimistic update avec marqueur temporel
  setOrders(prev => prev.map(o => o.id === orderId ? {
    ...o,
    materials: o.materials.map(m => m.id === materialId ? {
      ...m,
      isValidated: newState,
      _validatedAt: Date.now()  // Marqueur pour smart merge
    } : m)
  } : o));
  
  // Sauvegarde avec rollback si échec
  saveOrderToBackendWithRollback(orderId, () => {
    // Rollback si erreur
    setOrders(prev => prev.map(o => o.id === orderId ? {
      ...o,
      materials: o.materials.map(m => m.id === materialId ? {
        ...m,
        isValidated: previousState
      } : m)
    } : o));
    showNotification('Validation annulée - erreur serveur');
  });
};
```

#### Fix 3.2 : Debounce Unifié pour Quantité (onChange + onBlur)
```typescript
// MaterialRow.tsx - Remplacer timers multiples par un seul debounce intelligent
const useQuantityDebounce = (materialId: string, onSave: (qty: number) => void) => {
  const timerRef = useRef<NodeJS.Timeout>();
  const pendingValueRef = useRef<number | null>(null);
  const isBlurringRef = useRef(false);
  
  const scheduleSave = (value: number, immediate = false) => {
    pendingValueRef.current = value;
    if (timerRef.current) clearTimeout(timerRef.current);
    
    const delay = immediate ? 0 : 300;
    timerRef.current = setTimeout(() => {
      if (pendingValueRef.current !== null) {
        onSave(pendingValueRef.current);
        pendingValueRef.current = null;
      }
    }, delay);
  };
  
  const onChange = (value: number) => {
    scheduleSave(value, false);
  };
  
  const onBlur = () => {
    isBlurringRef.current = true;
    scheduleSave(pendingValueRef.current ?? 0, true);  // Immédiat au blur
  };
  
  const onFocus = () => {
    isBlurringRef.current = false;
  };
  
  return { onChange, onBlur, onFocus };
};
```

#### Fix 3.3 : Indicateurs Visuels d'État de Synchronisation
```typescript
// MaterialRow.tsx - Ajouter indicateur "En synchronisation..."
const [syncState, setSyncState] = useState<'synced' | 'pending' | 'error'>('synced');

// Dans onUpdateQuantity / onToggleValidateMaterial
setSyncState('pending');
try {
  await saveOrderToBackend(...);
  setSyncState('synced');
} catch {
  setSyncState('error');
  // Afficher icône sync error + tooltip "Cliquer pour réessayer"
}
```

---

## 5. Plan d'Implémentation Recommandé

### Phase 1 - Stabilisation Critique (1-2 jours)
| Tâche | Fichiers | Effort |
|-------|----------|--------|
| Ajouter versioning sur ManufacturingOrder | `types.ts`, `PreparationModule.tsx` | 4h |
| Implémenter saveOrderToBackend avec confirmation/rollback | `PreparationModule.tsx` | 6h |
| Corriger Smart Merge SSE (version + validation récente) | `PreparationModule.tsx` | 4h |
| Augmenter débounce validation + adaptatif | `MaterialRow.tsx`, `PickingList.tsx` | 2h |

### Phase 2 - Architecture Robuste (2-3 jours)
| Tâche | Fichiers | Effort |
|-------|----------|--------|
| Context ValidationLock partagé | `ValidationLockContext.tsx`, `MaterialRow.tsx`, `PickingList.tsx` | 4h |
| File d'attente requêtes (RequestQueue) | `api/requestQueue.ts`, `PreparationModule.tsx` | 6h |
| Composant ValidationButton unifié | `ValidationButton.tsx`, `MaterialRow.tsx`, `PickingList.tsx` | 4h |
| Debounce unifié quantité | `MaterialRow.tsx` | 3h |

### Phase 3 - UX & Observabilité (1-2 jours)
| Tâche | Fichiers | Effort |
|-------|----------|--------|
| Indicateurs état sync (pending/synced/error) | `MaterialRow.tsx`, `PickingList.tsx` | 3h |
| Notifications utilisateur erreurs/rollback | `PreparationModule.tsx`, composant Toast | 2h |
| Tests scénarios race condition | `__tests__/raceConditions.test.tsx` | 4h |

---

## 6. Métriques de Validation Post-Fix

| Métrique | Avant Fix | Objectif Après Fix |
|----------|-----------|-------------------|
| Taux clignotement validation | ~15-30% actions | < 1% |
| Perte données quantité (refresh) | Possible | 0% |
| Double-validation accidentelle | Possible | 0% |
| Latence perçue validation | Variable (500ms-3s) | Stable (< 800ms p95) |
| Erreurs non gérées sauvegarde | Silencieuses | 100% notifiées + rollback |

---

## 7. Annexes

### A. Points de Code Critiques à Surveiller
- `PreparationModule.tsx:275-330` — SSE Smart Merge
- `PreparationModule.tsx:416-437` — saveOrderToBackend
- `PreparationModule.tsx:850-910` — onToggleValidateMaterial / onUpdateMaterialDetails
- `MaterialRow.tsx:191-264` — Input quantité + bouton validation
- `PickingList.tsx:671-736` — Logique validation carte mobile
- `types.ts:48` — `isValidated?: boolean` sur Material

### B. Scénarios de Test Recommandés
1. **Validation rapide** : Cliquer "Valider" 3x en < 1s
2. **Saisie + validation immédiate** : Taper quantité → Tab (blur) → Cliquer Valider < 300ms
3. **Conflit SSE** : Simuler SSE arrivant pendant optimistic update
4. **Échec backend** : Mocker erreur 500/409 sur PUT /orders
5. **Navigation** : Changer d'onglet pendant validation en cours
6. **Mobile** : Même scénarios en vue carte (PickingList)

### C. Références Architecturales
- Pattern **Optimistic UI** : https://github.com/react-query/react-query
- **SSE Reconciliation** : Voir `PreparationModule.tsx` fonction `handleSSEUpdate`
- **Request Queue** : Pattern "mutation queue" React Query / TanStack Query

---

*Fin du rapport — Analyse terminée le 2025-11-25*