# Plan de Correction — Instabilité UI Fenêtre OF (Flickering Barre Progression / Boutons)

> **Problème** : Instabilité visuelle dans la fenêtre OF (PickingList) :
> - Barre de progression clignote/bascule
> - Bouton Valider clignote/bascule
> - Instabilité lors clics rapides sur validation lignes
> - Instabilité lors édition quantité préparée

---

## 🔍 Analyse des Causes Racines

### Fichiers concernés
- `preparation/components/PickingList.tsx` (composant principal)
- `preparation/PreparationModule.tsx` (gestion SSE orders)

### Causes identifiées

| # | Cause | Localisation | Impact |
|---|-------|--------------|--------|
| **1** | **Remplacement complet `orders` state** | `PreparationModule.tsx:274-302` | Remplacement `setOrders` complet → re-render complet PickingList |
| **2** | **Recalcul `progress` à chaque render** | `PickingList.tsx:350-352` | `useMemo` mais dépend de `order.materials` qui change à chaque SSE |
| **3** | **Mémoïsation insuffisante composants enfants** | `PickingList.tsx` | Re-render complet à chaque SSE `orders` |
| **4** | **Clics rapides → race conditions** | `PickingList.tsx:532-539` (bouton FIN) | Clics multiples → appels `onFinishOrder` multiples |
| **5** | **Pas de `React.memo` sur lignes matériaux** | `PickingList.tsx:700+` | Re-render toutes les lignes à chaque `orders` change |
| **6** | **`order` prop remplacé entièrement** | `PreparationModule.tsx:280-295` | Nouvelle référence `order` → re-render complet PickingList |

---

## 🎯 Plan de Correction — 3 Phases

### Phase 1 — Stabilisation Rendering (Immédiat)

| Action | Fichier | Description |
|--------|---------|-------------|
| **1.1** `React.memo` sur ligne matériau | `PickingList.tsx` | Extraire ligne en composant `MaterialRow` memoïsé |
| **1.2** `React.memo` sur barre progression | `PickingList.tsx` | Extraire `ProgressBar` memoïsé |
| **1.3** `React.memo` sur boutons action | `PickingList.tsx` | Extraire `ActionButtons` memoïsé |
| **1.4** `useMemo` stable pour `order` | `PreparationModule.tsx` | Préserver référence `order` si pas de changement réel |

### Phase 2 — Protection Clics Rapides (30 min)

| Action | Fichier | Description |
|--------|---------|-------------|
| **2.1** Guard `isSubmitting` sur bouton FIN | `PickingList.tsx:532-539` | Empêcher clics multiples pendant requête |
| **2.2** Debounce validation ligne | `PickingList.tsx:714-770` | Déjà 300ms, vérifier efficacité |
| **2.3** Guard `isValidating` sur lignes | `PickingList.tsx:700+` | Empêcher double validation |

### Phase 3 — Optimisation SSE Merge (30 min)

| Action | Fichier | Description |
|--------|---------|-------------|
| **3.1** Merge intelligent `orders` | `PreparationModule.tsx:274-302` | Préserver référence `order` si timer/pickedQuantity identiques |
| **3.2** Éviter `setOrders` si pas de changement réel | `PreparationModule.tsx:279-295` | Comparer avant `setOrders` |

---

## 📋 Détail des Corrections

### 1. Composant `MaterialRow` Memoïsé (Nouveau fichier)

```tsx
// preparation/components/MaterialRow.tsx
import React, { memo } from 'react';
import { Material, ManufacturingOrder, TimerStatus, TimerState } from '../types';

interface MaterialRowProps {
    material: Material;
    order: ManufacturingOrder;
    onUpdateQuantity: (orderId: string, materialId: string, quantity: number) => void;
    onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<Material>) => void;
    isEditMode: boolean;
    timerStatus: TimerStatus;
    isWrongUser: boolean;
    canOperateTimer: boolean;
    canEdit: boolean;
    canBlock: boolean;
    canDelete: boolean;
    canDeliver: boolean;
    canResetPreparation: boolean;
    canChangePriority: boolean;
    canExport: boolean;
    users: User[];
    currentUser: User | null;
    globalSettings: GlobalSettings;
    onUpdateMaterialDetails: (orderId: string, materialId: string, updates: Partial<Material>) => void;
    onToggleBlock: (orderId: string) => void;
    onFinishOrder: (orderId: string) => void;
    onDeliverOrder: (orderId: string) => void;
    onRollbackStatus: (orderId: string) => void;
    onDeleteOrder?: (orderId: string) => void;
    onUpdateOrder?: (orderId: string, updates: Partial<ManufacturingOrder>) => void;
    onBack: () => void;
    canEdit: boolean;
    canDelete: boolean;
    canBlock: boolean;
    canDeliver: boolean;
    canResetPreparation: boolean;
    canChangePriority: boolean;
    canExport: boolean;
    users: User[];
    currentUser: User | null;
    globalSettings: GlobalSettings;
}

export const MaterialRow = memo(({ 
    material, order, onUpdateQuantity, onUpdateMaterialDetails,
    isEditMode, timerStatus, isWrongUser, canOperateTimer,
    canEdit, canBlock, canDelete, canDeliver, canResetPreparation,
    canChangePriority, canExport, users, currentUser, globalSettings,
    onUpdateMaterialDetails, onToggleBlock, onFinishOrder,
    onDeliverOrder, onRollbackStatus, onDeleteOrder, onUpdateOrder,
    onBack, canEdit, canDelete, canBlock, canDeliver, canResetPreparation,
    canChangePriority, canExport, users, currentUser, globalSettings
}: MaterialRowProps) => {
    // ... render existant ligne 700-787 (simplifié pour l'exemple)
    return (
        <div key={material.id} className="...">
            {/* Contenu ligne matériau */}
        </div>
    );
}, (prev, next) => {
    // Comparaison shallow pour éviter re-render inutile
    return (
        prev.material.id === next.material.id &&
        prev.material.pickedQuantity === next.material.pickedQuantity &&
        prev.material.isValidated === next.material.isValidated &&
        prev.order.id === next.order.id &&
        prev.isEditMode === next.isEditMode &&
        prev.timerStatus === next.timerStatus
    );
});

MaterialRow.displayName = 'MaterialRow';
```

### 2. Composant `ProgressBar` Memoïsé

```tsx
// preparation/components/ProgressBar.tsx
import React, { memo } from 'react';

interface ProgressBarProps {
    progress: number;
    orderStatus: string;
    isBlocked: boolean;
}

export const ProgressBar = memo(({ progress, orderStatus, isBlocked }: ProgressBarProps) => (
    <div className="flex items-center gap-2 sm:gap-3">
        <div className="flex-1 h-1.5 sm:h-2.5 bg-gray-100 rounded-full overflow-hidden">
            <div className={`h-full transition-all duration-500 ease-out ${
                orderStatus === 'cancelled' ? 'bg-slate-400' : 
                progress === 100 ? 'bg-green-500' : 'bg-blue-600'
            }`} style={{ width: `${progress}%` }} />
        </div>
        <span className="text-[10px] sm:text-xs font-bold text-gray-600 min-w-[2rem] sm:min-w-[2.5rem] text-right">
            {progress}%
        </span>
    </div>
);

ProgressBar.displayName = 'ProgressBar';
```

### 3. Guard Clics Rapides Bouton FIN

```tsx
// Dans PickingList.tsx - handleStop
const [isFinishing, setIsFinishing] = useState(false);

const handleStop = () => {
    if (isFinishing) return; // Guard anti-double-clic
    if (!canFinish) return;
    
    setIsFinishing(true);
    try {
        // ... logique existante ...
        onFinishOrder(order.id);
    } finally {
        setIsFinishing(false);
    }
};

// Dans le bouton FIN (ligne 532-539)
<button
    onClick={handleStop}
    disabled={!canFinish || isFinishing} // Guard ajouté
    className={`... ${isFinishing ? 'opacity-70 cursor-wait' : ''}`}
>
    {isFinishing ? (
        <>
            <div className="animate-spin h-4 w-4 mr-1" />
            VALIDATION...
        </>
    ) : (
        <>
            <Square className="h-4 w-4 sm:h-5 sm:w-5" /> FIN
        </>
    )}
</button>
```

### 3. Merge Intelligent `orders` (PreparationModule)

```typescript
// PreparationModule.tsx ligne 274-302
events.addEventListener('orders', (e) => {
    if (!mountedRef.current) return;
    try {
        const data = JSON.parse(e.data);
        setLastEventTs(Date.now());
        if (data && data.orders) {
            setOrders(prevOrders => {
                const backendIds = new Set(data.orders.map((o: ManufacturingOrder) => o.id));
                const backendOrders = data.orders.map((newOrder: ManufacturingOrder) => {
                    const localOrder = prevOrders.find(o => o.id === newOrder.id);
                    if (!localOrder) return newOrder;
                    
                    // OPTIMISATION : Préserver référence si pas de changement significatif
                    const hasSignificantChange = 
                        localOrder.status !== newOrder.status ||
                        localOrder.assignedToUserId !== newOrder.assignedToUserId ||
                        localOrder.isBlocked !== newOrder.isBlocked ||
                        // Timer : seulement si changement significatif (>1s)
                        Math.abs((localOrder.timer?.seconds || 0) - (newOrder.timer?.seconds || 0)) > 1 ||
                        // Materials : comparer pickedQuantity
                        localOrder.materials.length !== newOrder.materials.length ||
                        newOrder.materials.some((mat, i) => 
                            mat.pickedQuantity !== localOrder.materials[i]?.pickedQuantity ||
                            mat.isValidated !== localOrder.materials[i]?.isValidated
                        );
                    
                    if (!hasSignificantChange) return localOrder; // Préserver référence !
                    
                    // Merge intelligent existant pour timer...
                    const cu = currentUserRef.current;
                    const isCurrentUserOperating = cu && localOrder.assignedToUserId === cu.id;
                    const isLocallyActive = localOrder.timer && (localOrder.timer.status === 'running' || localOrder.timer.status === 'paused');
                    if (isCurrentUserOperating && isLocallyActive) return { ...newOrder, timer: localOrder.timer };
                    // ...
                    return newOrder;
                });
                const localPendingOrders = prevOrders.filter(o => !backendIds.has(o.id));
                return [...backendOrders, ...localPendingOrders];
            });
        }
        // ...
    } catch (err) { console.warn('SSE parse error:', err); }
});
```

---

## 📋 Plan d'Exécution

| Phase | Actions | Temps | Priorité |
|-------|---------|-------|----------|
| **1** | Créer `MaterialRow` memo + `ProgressBar` memo | 45 min | 🔴 CRITIQUE |
| **2** | Guard `isFinishing` bouton FIN + debounce validation | 30 min | 🔴 CRITIQUE |
| **3** | Merge intelligent `orders` (préserver références) | 30 min | 🟠 HAUTE |
| **3** | Tests manuels multi-navigateur | 20 min | 🟠 HAUTE |

**Total estimé : ~2h**

---

## ✅ Critères de Validation

| Test | Critère Succès |
|------|----------------|
| Clic rapide 10x sur FIN | 1 seul appel `onFinishOrder` |
| SSE `orders` reçu | Barre progression stable (pas de clignotement) |
| Validation ligne rapide | Pas de flickering boutons |
| Édition quantité | Curseur stable, pas de lag |
| Multi-navigateur (3) | Sync cohérente, pas de flickering |

---

*Plan prêt pour implémentation. Priorité : stabiliser l'UX sans casser la sync temps réel.*