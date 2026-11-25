# Plan d'Implémentation - Correction Instabilités Module Préparation

**Projet :** Reception2026 - Module Préparation  
**Agent cible :** opencode (ou tout agent d'automatisation)  
**Baseline :** Rapport `RAPPORT_ANALYSE_INSTABILITES.md`  
**Date :** 2025-11-25  

---

## 🎯 Objectif Global

Éliminer le clignotement "Valider ↔ Non Valider" et les pertes de données lors de l'édition des quantités préparées, en corrigeant les 8 anomalies identifiées par ordre de priorité.

---

## 📋 Phase 1 - Corrections Critiques (Bloquantes) — **Jours 1-2**

### Tâche 1.1 : Versioning Optimiste sur ManufacturingOrder
**Fichiers :** `preparation/types.ts`, `preparation/PreparationModule.tsx`  
**Effort :** 4h

#### Spécification
```typescript
// types.ts - Ajouter à ManufacturingOrder (ligne ~77)
export interface ManufacturingOrder {
  // ... champs existants
  version: number;           // Incrémenté à chaque maj serveur réussie
  updatedAt: string;         // Timestamp ISO de la dernière modification serveur
}
```

#### Points d'intégration
- `syncFromBackend` (ligne 128) : initialiser `version: 1` pour nouveaux ordres
- `handleSSEUpdate` (ligne 283) : incrémenter version sur merge serveur
- `saveOrderToBackend` (ligne 416) : envoyer `If-Match: version` header

#### Critères d'acceptation
- [ ] Tout ordre a `version >= 1` après premier sync
- [ ] Version incrémentée uniquement sur succès backend
- [ ] Conflit 409 détectable via header `If-Match`

---

### Tâche 1.2 : saveOrderToBackend avec Confirmation + Rollback
**Fichier :** `preparation/PreparationModule.tsx` (lignes 416-437)  
**Effort :** 6h

#### Spécification
```typescript
// Remplacer saveOrderToBackend actuel par :
interface SaveResult {
  success: boolean;
  version?: number;
  error?: string;
}

const saveOrderToBackend = async (
  order: ManufacturingOrder,
  options?: { 
    onSuccess?: (newVersion: number) => void;
    onError?: (error: Error, rollback: () => void) => void;
    expectedVersion?: number;
  }
): Promise<SaveResult> => {
  if (!order?.id) return { success: false, error: 'No order ID' };
  
  lastLocalSaveTimestamp.current[order.id] = Date.now();
  
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options?.expectedVersion !== undefined) {
    headers['If-Match'] = options.expectedVersion.toString();
  }
  
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(`${apiBaseUrlRef.current}/orders`, {
        method: 'POST',
        headers,
        body: JSON.stringify(order)
      });
      
      if (res.ok) {
        const data = await res.json();
        const newVersion = data.version ?? order.version + 1;
        options?.onSuccess?.(newVersion);
        return { success: true, version: newVersion };
      }
      
      if (res.status === 409) {
        // Conflit de version - déclencher resync
        const error = new Error('Version conflict');
        (error as any).status = 409;
        throw error;
      }
      
      console.error(`Save failed (${attempt + 1}/3):`, res.status);
    } catch (e) {
      console.error(`Network error (${attempt + 1}/3):`, e);
      if (attempt === 2) {
        const rollback = () => {
          // Rollback sera injecté par l'appelant via onError
        };
        options?.onError?.(e as Error, rollback);
        return { success: false, error: (e as Error).message };
      }
    }
    await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
  }
  return { success: false, error: 'Max retries exceeded' };
};
```

#### Appels à mettre à jour
| Appelant | Ligne | Modification |
|----------|-------|--------------|
| `handleUpdateOrder` | 458 | Passer `expectedVersion: order.version`, gérer `onError` rollback |
| `onUpdateQuantity` (PickingList) | 822 | Idem |
| `onToggleValidateMaterial` | 850 | Idem + rollback `isValidated` |
| `onUpdateMaterialDetails` | 861 | Idem |
| `handleImport` | 605 | Version initiale = 1 |
| `handleCreateOrder` | 640 | Version initiale = 1 |

#### Critères d'acceptation
- [ ] PUT envoie header `If-Match: <version>`
- [ ] Succès → met à jour `order.version` localement
- [ ] Erreur 409 → déclenche `syncFromBackend()` + rollback état local
- [ ] Erreur réseau → rollback état local + notification utilisateur
- [ ] Plus de `console.error` silencieux sans action

---

### Tâche 1.3 : Smart Merge SSE Résistant aux Race Conditions
**Fichier :** `preparation/PreparationModule.tsx` (lignes 275-330)  
**Effort :** 4h

#### Spécification
```typescript
// Remplacer la logique hasSignificantChange (lignes 287-311) par :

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
          if (!localOrder) return { ...newOrder, version: newOrder.version ?? 1 };
          
          // RÈGLE 1: Version serveur > version locale → confiance serveur
          const serverVersion = newOrder.version ?? 0;
          const localVersion = localOrder.version ?? 0;
          if (serverVersion > localVersion) {
            return newOrder;
          }
          
          // RÈGLE 2: Versions égales + validation locale récente (< 2s) → préserver validation
          const now = Date.now();
          const hasRecentValidation = localOrder.materials.some((localMat, i) => {
            const serverMat = newOrder.materials[i];
            if (!serverMat) return false;
            const wasValidated = localMat.isValidated === true && serverMat.isValidated !== true;
            const validatedRecently = wasValidated && 
              (localMat._validatedAt || 0) > now - 2000;
            return validatedRecently;
          });
          
          if (hasRecentValidation) {
            // Merge intelligent : garder validation locale, prendre le reste du serveur
            return mergePreservingValidation(localOrder, newOrder);
          }
          
          // RÈGLE 3: Changement significatif autre que validation récente → confiance serveur
          const hasOtherSignificantChange = 
            localOrder.status !== newOrder.status ||
            localOrder.assignedToUserId !== newOrder.assignedToUserId ||
            localOrder.isBlocked !== newOrder.isBlocked ||
            Math.abs((localOrder.timer?.seconds || 0) - (newOrder.timer?.seconds || 0)) > 1 ||
            localOrder.materials.length !== newOrder.materials.length ||
            localOrder.materials.some((m, i) => 
              m.pickedQuantity !== newOrder.materials[i]?.pickedQuantity
            );
          
          if (hasOtherSignificantChange) {
            // Préserver timer si user opère localement
            const cu = currentUserRef.current;
            const isCurrentUserOperating = cu && localOrder.assignedToUserId === cu.id;
            const isLocallyActive = localOrder.timer && 
              (localOrder.timer.status === 'running' || localOrder.timer.status === 'paused');
            if (isCurrentUserOperating && isLocallyActive) {
              return { ...newOrder, timer: localOrder.timer, version: serverVersion };
            }
            if (isCurrentUserOperating && localOrder.assignedToUserId !== newOrder.assignedToUserId) {
              return { ...newOrder, assignedToUserId: localOrder.assignedToUserId, version: serverVersion };
            }
            return { ...newOrder, version: serverVersion };
          }
          
          // RÈGLE 4: Pas de changement significatif → préserver référence locale
          return localOrder;
        });
        const localPendingOrders = prevOrders.filter(o => !backendIds.has(o.id));
        return [...backendOrders, ...localPendingOrders];
      });
    }
    // ... settings, users, messages inchangés
  } catch (err) { console.warn('SSE parse error:', err); }
});

// Helper à ajouter avant le composant :
function mergePreservingValidation(local: ManufacturingOrder, server: ManufacturingOrder): ManufacturingOrder {
  const localById = new Map(local.materials.map(m => [m.id, m]));
  const mergedMaterials = server.materials.map(serverMat => {
    const localMat = localById.get(serverMat.id);
    if (!localMat) return serverMat;
    // Préserver isValidated + _validatedAt si validation locale récente
    const keepLocalValidation = localMat.isValidated === true && 
      serverMat.isValidated !== true &&
      (localMat._validatedAt || 0) > Date.now() - 2000;
    return {
      ...serverMat,
      ...(keepLocalValidation ? { 
        isValidated: true, 
        _validatedAt: localMat._validatedAt 
      } : {})
    };
  });
  return { ...server, materials: mergedMaterials, version: server.version };
}
```

#### Critères d'acceptation
- [ ] Version serveur > locale → état serveur adopté
- [ ] Validation locale < 2s préservée malgré SSE arrivant après
- [ ] Timer/local assignedToUserId préservés si user opère
- [ ] Pas de régression sur merge timer existant (lignes 313-320)

---

### Tâche 1.4 : Débounce Validation Adaptatif
**Fichiers :** `preparation/components/MaterialRow.tsx`, `preparation/components/PickingList.tsx`  
**Effort :** 2h

#### MaterialRow.tsx (lignes 237-247)
```typescript
// Remplacer la logique fixe 500ms par :

// État partagé pour mesurer latence (au niveau PreparationModule ou Context)
const [avgValidationLatency, setAvgValidationLatency] = useState(500); // ms

// Dans handleValidateClick :
const handleValidateClick = () => {
  const now = Date.now();
  // Débounce dynamique : min 500ms, max 3000ms, basé sur 2x latence moyenne
  const dynamicDebounce = Math.min(3000, Math.max(500, avgValidationLatency * 2));
  
  if (now - lastValidateTime < dynamicDebounce) return;
  if (validatingMaterialsRef.current.has(material.id)) return;
  
  validatingMaterialsRef.current.add(material.id);
  setLastValidateTime(now);
  
  // Mesurer latence pour prochaine fois
  const startTime = Date.now();
  onUpdateMaterialDetails(order.id, material.id, { 
    isValidated: !isValidated,
    _validatedAt: Date.now()  // Marqueur pour smart merge
  });
  
  // Callback post-sauvegarde pour mettre à jour latence moyenne
  // (nécessite modification onUpdateMaterialDetails pour retourner Promise)
  setTimeout(() => {
    validatingMaterialsRef.current.delete(material.id);
    const latency = Date.now() - startTime;
    setAvgValidationLatency(prev => Math.round(prev * 0.7 + latency * 0.3));
  }, dynamicDebounce);
};
```

#### PickingList.tsx (lignes 713-723) - Même logique
```typescript
// Remplacer onClick direct par version avec débounce adaptatif
// Partager avgValidationLatency via Context ou props depuis PreparationModule
```

#### Critères d'acceptation
- [ ] Débounce minimum 500ms, maximum 3s
- [ ] S'adapte à la latence réelle mesurée (moyenne glissante)
- [ ] Protection double-clic maintenue pendant toute la durée
- [ ] Pas de régression sur mobile (PickingList)

---

## 📋 Phase 2 - Architecture Robuste (Stabilité) — **Jours 3-5**

### Tâche 2.1 : Context ValidationLock Partagé
**Nouveau fichier :** `preparation/ValidationLockContext.tsx`  
**Fichiers modifiés :** `MaterialRow.tsx`, `PickingList.tsx`  
**Effort :** 4h

#### Spécification
```typescript
// preparation/ValidationLockContext.tsx
import React, { createContext, useContext, useRef, useCallback, ReactNode } from 'react';

interface ValidationLockContextValue {
  locks: Map<string, number>;  // materialId -> timestamp expiration
  acquireLock: (materialId: string, ttlMs: number) => boolean;
  releaseLock: (materialId: string) => void;
  isLocked: (materialId: string) => boolean;
}

const ValidationLockContext = createContext<ValidationLockContextValue | null>(null);

export const ValidationLockProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const locksRef = useRef<Map<string, number>>(new Map());
  
  const acquireLock = useCallback((materialId: string, ttlMs: number): boolean => {
    const now = Date.now();
    const existing = locksRef.current.get(materialId);
    if (existing && existing > now) return false; // Déjà verrouillé
    locksRef.current.set(materialId, now + ttlMs);
    // Auto-libération après TTL
    setTimeout(() => {
      const current = locksRef.current.get(materialId);
      if (current && current <= now + ttlMs) {
        locksRef.current.delete(materialId);
      }
    }, ttlMs + 100);
    return true;
  }, []);
  
  const releaseLock = useCallback((materialId: string) => {
    locksRef.current.delete(materialId);
  }, []);
  
  const isLocked = useCallback((materialId: string): boolean => {
    const exp = locksRef.current.get(materialId);
    return exp !== undefined && exp > Date.now();
  }, []);
  
  return (
    <ValidationLockContext.Provider value={{ 
      locks: locksRef.current, 
      acquireLock, 
      releaseLock, 
      isLocked 
    }}>
      {children}
    </ValidationLockContext.Provider>
  );
};

export const useValidationLock = () => {
  const ctx = useContext(ValidationLockContext);
  if (!ctx) throw new Error('useValidationLock must be used within ValidationLockProvider');
  return ctx;
};
```

#### Intégration
```tsx
// PreparationModule.tsx - wrapper racine
import { ValidationLockProvider } from './ValidationLockContext';

// Dans render :
<ValidationLockProvider>
  {/* ... reste de l'UI ... */}
</ValidationLockProvider>

// MaterialRow.tsx & PickingList.tsx
const { acquireLock, releaseLock, isLocked } = useValidationLock();

const handleValidateClick = () => {
  const dynamicDebounce = ...; // calculé comme Phase 1.4
  if (!acquireLock(material.id, dynamicDebounce)) return; // Bloqué globalement
  
  try {
    onUpdateMaterialDetails(...);
  } finally {
    // Libération gérée par TTL dans context
  }
};

// Désactiver bouton si verrouillé
disabled={... || isLocked(material.id)}
```

#### Critères d'acceptation
- [ ] Verrou survive re-rendus, navigation onglets, SSE refresh
- [ ] Partagé entre MaterialRow (desktop) et PickingList (mobile)
- [ ] TTL auto-expiration évite verrous orphelins
- [ ] Bouton visuellement désactivé pendant verrou

---

### Tâche 2.2 : File d'Attente Requêtes (RequestQueue)
**Nouveau fichier :** `preparation/api/requestQueue.ts`  
**Fichier modifié :** `PreparationModule.tsx`  
**Effort :** 6h

#### Spécification
```typescript
// preparation/api/requestQueue.ts
export class RequestQueue {
  private queue: Array<{ 
    execute: () => Promise<void>; 
    resolve: (v: void) => void; 
    reject: (e: Error) => void;
    priority: number; // 0 = normal, 1 = high (validation)
  }> = [];
  private processing = false;
  private readonly INTER_REQUEST_DELAY = 50; // ms entre requêtes
  
  enqueue(request: () => Promise<void>, priority = 0): Promise<void> {
    return new Promise((resolve, reject) => {
      this.queue.push({ execute: request, resolve, reject, priority });
      this.queue.sort((a, b) => b.priority - a.priority); // High priority first
      this.process();
    });
  }
  
  private async process() {
    if (this.processing || this.queue.length === 0) return;
    this.processing = true;
    
    while (this.queue.length > 0) {
      const item = this.queue.shift()!;
      try {
        await item.execute();
        item.resolve();
      } catch (e) {
        item.reject(e as Error);
      }
      // Petit délai pour laisser le serveur respirer
      if (this.queue.length > 0) {
        await new Promise(r => setTimeout(r, this.INTER_REQUEST_DELAY));
      }
    }
    this.processing = false;
  }
  
  clear() {
    this.queue.forEach(item => item.reject(new Error('Queue cleared')));
    this.queue = [];
  }
  
  get length() { return this.queue.length; }
}

// Instance singleton
export const requestQueue = new RequestQueue();
```

#### Intégration dans PreparationModule.tsx
```typescript
import { requestQueue } from './api/requestQueue';

// Wrapper pour toutes les mutations
const queueMutation = <T,>(
  mutation: () => Promise<T>,
  priority = 0
): Promise<T> => {
  return requestQueue.enqueue(async () => {
    return await mutation();
  }, priority);
};

// Remplacer appels directs saveOrderToBackend par :
const saveOrderToBackendQueued = (order: ManufacturingOrder, options?) => {
  return queueMutation(() => saveOrderToBackend(order, options), 
    options?.priority ?? 0);
};

// Priorité haute pour validations (évite starvation)
onToggleValidateMaterial: (oId, mId) => {
  queueMutation(() => {
    // ... logique toggle + saveOrderToBackend
  }, 1); // priority = 1 (high)
}
```

#### Critères d'acceptation
- [ ] Requêtes sérialisées (pas de parallélisme accidentel)
- [ ] Priorité haute pour validations (bouton Valider)
- [ ] Délai 50ms entre requêtes consécutives
- [ ] Gestion erreurs propagée aux appelants
- [ ] Pas de régression sur imports en lot (bulk)

---

### Tâche 2.3 : Composant ValidationButton Unifié
**Nouveau fichier :** `preparation/components/ValidationButton.tsx`  
**Fichiers modifiés :** `MaterialRow.tsx`, `PickingList.tsx`  
**Effort :** 4h

#### Spécification
```tsx
// preparation/components/ValidationButton.tsx
import React, { memo, useContext } from 'react';
import { CheckCircle2, Edit3, AlertTriangle, Loader2 } from 'lucide-react';
import { Material, ManufacturingOrder } from '../types';
import { useValidationLock } from '../ValidationLockContext';

interface ValidationButtonProps {
  material: Material;
  order: ManufacturingOrder;
  onToggleValidate: (validated: boolean) => void;
  disabled?: boolean;
  avgLatency?: number; // Pour débounce adaptatif
}

export const ValidationButton = memo(({
  material,
  order,
  onToggleValidate,
  disabled = false,
  avgLatency = 500
}: ValidationButtonProps) => {
  const { acquireLock, isLocked } = useValidationLock();
  const [isValidating, setIsValidating] = useState(false);
  const lastValidateTimeRef = useRef(0);
  const validatingRef = useRef(false);
  
  const isComplete = material.pickedQuantity >= material.quantity;
  const isQuantityInvalid = material.pickedQuantity > material.quantity;
  const isValidated = material.isValidated;
  
  const handleClick = () => {
    if (isQuantityInvalid) return;
    
    const now = Date.now();
    const dynamicDebounce = Math.min(3000, Math.max(500, avgLatency * 2));
    
    if (now - lastValidateTimeRef.current < dynamicDebounce) return;
    if (validatingRef.current) return;
    if (!acquireLock(material.id, dynamicDebounce)) return;
    
    validatingRef.current = true;
    lastValidateTimeRef.current = now;
    setIsValidating(true);
    
    const startTime = Date.now();
    onToggleValidate(!isValidated);
    
    // Mesure latence pour prochaine fois (via callback ou event)
    setTimeout(() => {
      validatingRef.current = false;
      setIsValidating(false);
      const latency = Date.now() - startTime;
      // Émettre event pour mettre à jour avgLatency global
      window.dispatchEvent(new CustomEvent('validation-latency', { detail: latency }));
    }, dynamicDebounce);
  };
  
  // États visuels unifiés
  const getButtonConfig = () => {
    if (isValidated) {
      return {
        label: 'Corriger',
        icon: <Edit3 className="h-4 w-4" />,
        className: 'bg-amber-500 hover:bg-amber-600 text-white',
        disabled: disabled || isQuantityInvalid || isLocked(material.id) || isValidating
      };
    }
    if (isQuantityInvalid) {
      return {
        label: 'Surplus',
        icon: <AlertTriangle className="h-4 w-4" />,
        className: 'bg-red-600 text-white cursor-not-allowed',
        disabled: true
      };
    }
    if (isComplete) {
      return {
        label: 'Valider',
        icon: <CheckCircle2 className="h-4 w-4" />,
        className: 'bg-green-600 hover:bg-green-700 text-white',
        disabled: disabled || isLocked(material.id) || isValidating
      };
    }
    return {
      label: 'Valider',
      icon: <CheckCircle2 className="h-4 w-4" />,
      className: 'bg-amber-500 hover:bg-amber-600 text-white',
      disabled: disabled || material.pickedQuantity <= 0 || isLocked(material.id) || isValidating
    };
  };
  
  const config = getButtonConfig();
  
  return (
    <button
      onClick={handleClick}
      disabled={config.disabled}
      className={`flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-bold uppercase transition-all shadow-sm min-w-[100px] ${config.className} disabled:opacity-40 disabled:cursor-not-allowed`}
    >
      {isValidating ? <Loader2 className="h-4 w-4 animate-spin" /> : config.icon}
      <span>{config.label}</span>
    </button>
  );
}, (prev, next) => 
  prev.material.isValidated === next.material.isValidated &&
  prev.material.pickedQuantity === next.material.pickedQuantity &&
  prev.material.quantity === next.material.quantity &&
  prev.disabled === next.disabled &&
  prev.avgLatency === next.avgLatency
);

ValidationButton.displayName = 'ValidationButton';
```

#### Remplacement dans MaterialRow.tsx (lignes 237-264) et PickingList.tsx (lignes 703-736)
```tsx
// MaterialRow.tsx
import { ValidationButton } from './ValidationButton';

// Dans le JSX, remplacer tout le bloc button (lignes 237-264) par :
<ValidationButton
  material={material}
  order={order}
  onToggleValidate={(validated) => onUpdateMaterialDetails(order.id, material.id, { 
    isValidated: validated,
    _validatedAt: Date.now()
  })}
  disabled={!isEditMode && (timerStatus !== 'running' || isWrongUser || !canOperateTimer || order.status === 'finished' || order.status === 'delivered')}
  avgLatency={avgValidationLatency} // Passé via props ou Context
/>

// PickingList.tsx - même remplacement lignes 703-736
```

#### Critères d'acceptation
- [ ] Logique unique pour desktop (MaterialRow) et mobile (PickingList)
- [ ] États visuels cohérents : Valider (vert/amber), Corriger (amber), Surplus (rouge)
- [ ] Spinner pendant validation
- [ ] Débounce adaptatif + ValidationLock intégrés
- [ ] Memoization correcte (pas de re-rendus inutiles)

---

### Tâche 2.4 : Debounce Unifié Quantité (onChange + onBlur)
**Fichier :** `preparation/components/MaterialRow.tsx` (lignes 191-223)  
**Effort :** 3h

#### Spécification
```typescript
// Remplacer la logique lignes 191-223 par un hook dédié

// preparation/hooks/useQuantityDebounce.ts
import { useRef, useCallback, useEffect } from 'react';

interface UseQuantityDebounceOptions {
  onSave: (quantity: number) => void;
  debounceMs?: number;
  immediateOnBlur?: boolean;
}

export function useQuantityDebounce(materialId: string, options: UseQuantityDebounceOptions) {
  const { onSave, debounceMs = 300, immediateOnBlur = true } = options;
  const timerRef = useRef<ReturnType<typeof setTimeout>>();
  const pendingValueRef = useRef<number | null>(null);
  const isBlurringRef = useRef(false);
  const isMountedRef = useRef(true);
  
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);
  
  const scheduleSave = useCallback((value: number, immediate = false) => {
    if (!isMountedRef.current) return;
    pendingValueRef.current = value;
    if (timerRef.current) clearTimeout(timerRef.current);
    
    const delay = immediate ? 0 : debounceMs;
    timerRef.current = setTimeout(() => {
      if (pendingValueRef.current !== null && isMountedRef.current) {
        onSave(pendingValueRef.current);
        pendingValueRef.current = null;
      }
    }, delay);
  }, [onSave, debounceMs]);
  
  const onChange = useCallback((value: number) => {
    isBlurringRef.current = false;
    scheduleSave(value, false);
  }, [scheduleSave]);
  
  const onBlur = useCallback(() => {
    isBlurringRef.current = true;
    // Flush immédiat si valeur en attente
    if (pendingValueRef.current !== null) {
      scheduleSave(pendingValueRef.current, immediateOnBlur);
    }
  }, [scheduleSave, immediateOnBlur]);
  
  const onFocus = useCallback(() => {
    isBlurringRef.current = false;
  }, []);
  
  const flush = useCallback(() => {
    if (pendingValueRef.current !== null) {
      scheduleSave(pendingValueRef.current, true);
    }
  }, [scheduleSave]);
  
  // Cleanup au démontage
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);
  
  return { onChange, onBlur, onFocus, flush };
}
```

#### Intégration MaterialRow.tsx
```typescript
import { useQuantityDebounce } from '../hooks/useQuantityDebounce';

// Dans le composant :
const { onChange: handleQuantityChange, onBlur: handleQuantityBlur, onFocus: handleQuantityFocus } = 
  useQuantityDebounce(material.id, {
    onSave: (qty) => onUpdateQuantity(order.id, material.id, qty),
    debounceMs: 300
  });

// Dans l'input (remplacer onChange/onBlur actuels) :
<input
  ...
  onChange={(e) => {
    const valStr = e.target.value;
    if (valStr !== '' && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return;
    const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000;
    if (valNum > material.quantity) {
      setInputErrorId(material.id);
      setTimeout(() => setInputErrorId(null), 2000);
      return;
    }
    setInputWarningId(valNum > 0 && valNum < material.quantity ? material.id : null);
    handleQuantityChange(valNum);
  }}
  onBlur={handleQuantityBlur}
  onFocus={handleQuantityFocus}
  ...
/>
```

#### Critères d'acceptation
- [ ] Un seul timer debounce gère onChange + onBlur
- [ ] onBlur = flush immédiat (0ms), onChange = 300ms
- [ ] Pas de double-sauvegarde si onBlur survient pendant debounce
- [ ] Cleanup correct au démontage composant
- [ ] Gestion erreurs (quantité > max) avant debounce

---

## 📋 Phase 3 - UX & Observabilité — **Jours 6-7**

### Tâche 3.1 : Indicateurs État Synchronisation
**Fichiers :** `MaterialRow.tsx`, `PickingList.tsx`, `PreparationModule.tsx`  
**Effort :** 3h

#### Spécification
```typescript
// Types ajoutés dans types.ts
export type SyncStatus = 'synced' | 'pending' | 'error' | 'conflict';

// Dans Material interface (optionnel, ou état local composant)
// Ajouter _syncStatus?: SyncStatus sur Material ou état local

// MaterialRow.tsx - Indicateur visuel
const [syncStatus, setSyncStatus] = useState<SyncStatus>('synced');

// Dans onUpdateQuantity / onToggleValidateMaterial callbacks :
const handleSave = async () => {
  setSyncStatus('pending');
  try {
    await saveOrderToBackendQueued(...);
    setSyncStatus('synced');
  } catch (e) {
    setSyncStatus('error');
    // Afficher icône + tooltip "Échec sync - Cliquer pour réessayer"
  }
};

// Affichage dans MaterialRow (près input quantité) :
{syncStatus !== 'synced' && (
  <div className="absolute -top-8 left-0 flex items-center gap-1 text-xs px-2 py-1 rounded bg-gray-900 text-white shadow-lg z-10 no-print">
    {syncStatus === 'pending' && <Loader2 className="h-3 w-3 animate-spin" />}
    {syncStatus === 'error' && <AlertCircle className="h-3 w-3" />}
    {syncStatus === 'conflict' && <GitBranch className="h-3 w-3" />}
    <span>{syncStatus === 'pending' ? 'Sync...' : syncStatus === 'error' ? 'Erreur' : 'Conflit'}</span>
  </div>
)}
```

#### Critères d'acceptation
- [ ] Indicateur visible pendant sauvegarde (spinner)
- [ ] État erreur affiché avec action "Réessayer"
- [ ] État conflit affiché si version mismatch (409)
- [ ] Pas de régression performance (memoization)

---

### Tâche 3.2 : Notifications Utilisateur Erreurs/Rollback
**Fichiers :** `PreparationModule.tsx`, nouveau `Toast.tsx` ou composant existant  
**Effort :** 2h

#### Spécification
```typescript
// PreparationModule.tsx - Ajouter système toast simple
const [toasts, setToasts] = useState<Array<{id: string, message: string, type: 'error' | 'warning' | 'success'}>>([]);

const showToast = (message: string, type: 'error' | 'warning' | 'success' = 'error') => {
  const id = generateUUID();
  setToasts(prev => [...prev, { id, message, type }]);
  setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 5000);
};

// Dans saveOrderToBackend onError callback :
onError: (error, rollback) => {
  rollback();
  if ((error as any).status === 409) {
    showToast('Conflit détecté - Synchronisation automatique...', 'warning');
    syncFromBackend();
  } else {
    showToast(`Erreur sauvegarde: ${error.message}. Modifications annulées.`, 'error');
  }
}

// Dans render, avant </div> racine :
{toasts.map(t => (
  <div key={t.id} className={`fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg shadow-lg text-white animate-slide-in ${
    t.type === 'error' ? 'bg-red-600' : t.type === 'warning' ? 'bg-amber-600' : 'bg-green-600'
  }`}>
    {t.message}
  </div>
))}
```

#### Critères d'acceptation
- [ ] Toast erreur affiché sur échec sauvegarde + rollback
- [ ] Toast warning sur conflit 409 + auto-sync
- [ ] Auto-dismiss 5s
- [ ] Non-bloquant (pas de modal)

---

### Tâche 3.3 : Tests Scénarios Race Condition
**Nouveau fichier :** `preparation/__tests__/raceConditions.test.tsx`  
**Effort :** 4h

#### Scénarios à tester (Vitest + React Testing Library)
```typescript
// preparation/__tests__/raceConditions.test.tsx
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { PreparationModule } from '../PreparationModule';
import { MockAPI } from './mocks/api';

describe('Race Conditions - Validation & Quantity', () => {
  let mockAPI: MockAPI;
  
  beforeEach(() => {
    mockAPI = new MockAPI();
    mockAPI.mockSSE();
  });
  
  test('Validation locale préservée malgré SSE arrivant après (race condition #1)', async () => {
    // 1. Render avec ordre non validé
    // 2. User clique Valider → optimistic update local isValidated=true
    // 3. SSE arrive avec isValidated=false (backend pas encore traité)
    // 4. Smart merge doit préserver validation locale (< 2s)
    // 5. Assert: isValidated reste true
  });
  
  test('Double-clic validation bloqué par ValidationLock', async () => {
    // 1. Clic Valider
    // 2. Clic immédiat second (dans débounce)
    // 3. Assert: onToggleValidate appelé 1 seule fois
  });
  
  test('Rollback sur échec backend 500', async () => {
    // 1. Mock backend retourne 500
    // 2. User valide quantité
    // 3. Assert: quantité revenue à valeur précédente + toast erreur
  });
  
  test('Conflit version 409 déclenche resync', async () => {
    // 1. Mock backend retourne 409
    // 2. User modifie quantité
    // 3. Assert: syncFromBackend appelé + état local rollback
  });
  
  test('Debounce quantité: onChange + onBlur ne double-sauvegarde pas', async () => {
    // 1. User tape quantité
    // 2. Blur avant 300ms
    // 3. Assert: onUpdateQuantity appelé 1 seule fois avec valeur finale
  });
  
  test('Requêtes sérialisées via RequestQueue', async () => {
    // 1. Lancer 3 mutations simultanées
    // 2. Assert: exécutées séquentiellement avec délai 50ms
  });
});
```

#### Critères d'acceptation
- [ ] 6 tests passent (scénarios critiques couverts)
- [ ] Tests déterministes (pas de flakiness)
- [ ] Mocks SSE + API réalistes
- [ ] CI-intégrables

---

## 📊 Matrice de Traçabilité

| Anomalie | Phase | Tâche | Fichiers Principaux |
|----------|-------|-------|---------------------|
| #1 SSE Race | 1 | 1.3 | `PreparationModule.tsx:275-330` |
| #2 Débounce 500ms | 1 | 1.4 | `MaterialRow.tsx:237-247`, `PickingList.tsx:713-723` |
| #3 Fire-and-forget | 1 | 1.2 | `PreparationModule.tsx:416-437` |
| #4 Lock local | 2 | 2.1 | `ValidationLockContext.tsx`, `MaterialRow.tsx`, `PickingList.tsx` |
| #5 Timers conflit | 2 | 2.4 | `MaterialRow.tsx:191-223`, `useQuantityDebounce.ts` |
| #6 Merge refs sales | 1 | 1.3 | `PreparationModule.tsx:305-315` |
| #7 Pas rollback | 1 | 1.2, 3.2 | `PreparationModule.tsx`, `Toast` |
| #8 Timeouts affichage | 3 | 3.1 | `MaterialRow.tsx:175-202` |

---

## ✅ Checklist de Validation Finale

### Fonctionnel
- [ ] Validation ne clignote plus (Valider → reste Validé)
- [ ] Quantité saisie persistée après blur/navigation
- [ ] Double-clic validation impossible
- [ ] Erreur backend → rollback visible + toast
- [ ] Conflit version → auto-resync + notification

### Technique
- [ ] Versioning sur tous les ordres
- [ ] Header `If-Match` sur tous les PUT
- [ ] SSE merge utilise version + timestamp validation
- [ ] RequestQueue sérialise toutes mutations
- [ ] ValidationLock partagé desktop/mobile
- [ ] Debounce unique quantité (onChange+onBlur)

### Qualité
- [ ] 6 tests race condition passent
- [ ] Pas de régression visuelle (Storybook/Chromatic)
- [ ] Performance: pas de re-rendus inutiles (React DevTools Profiler)
- [ ] Accessibilité: boutons ARIA, focus visible

---

## 🚀 Ordre d'Exécution Recommandé pour l'Agent

```bash
# 1. Types & Versioning (base)
edit preparation/types.ts                    # Ajouter version, updatedAt
edit preparation/PreparationModule.tsx       # Initialiser version dans syncFromBackend

# 2. Backend Save avec confirmation
edit preparation/PreparationModule.tsx       # Remplacer saveOrderToBackend complet
edit preparation/PreparationModule.tsx       # Mettre à jour tous les appelants (handleUpdateOrder, etc.)

# 3. Smart Merge SSE
edit preparation/PreparationModule.tsx       # Remplacer handleSSEUpdate orders listener

# 4. Débounce adaptatif
edit preparation/components/MaterialRow.tsx  # handleValidateClick avec latence dynamique
edit preparation/components/PickingList.tsx  # Même logique

# 5. ValidationLock Context
create preparation/ValidationLockContext.tsx
edit preparation/PreparationModule.tsx       # Wrapper ValidationLockProvider
edit preparation/components/MaterialRow.tsx  # useValidationLock
edit preparation/components/PickingList.tsx  # useValidationLock

# 6. RequestQueue
create preparation/api/requestQueue.ts
edit preparation/PreparationModule.tsx       # Importer + wrapper queueMutation

# 7. ValidationButton unifié
create preparation/components/ValidationButton.tsx
edit preparation/components/MaterialRow.tsx  # Remplacer bloc button
edit preparation/components/PickingList.tsx  # Remplacer bloc button

# 8. Debounce unifié quantité
create preparation/hooks/useQuantityDebounce.ts
edit preparation/components/MaterialRow.tsx  # Remplacer onChange/onBlur

# 9. Indicateurs sync + Toast
edit preparation/components/MaterialRow.tsx  # syncStatus state + UI
edit preparation/PreparationModule.tsx       # Toast system + showToast

# 10. Tests
create preparation/__tests__/raceConditions.test.tsx
```

---

## 📝 Notes pour l'Agent

1. **Ne pas casser l'existant** : Chaque modification doit passer les tests existants (si présents) + nouveaux tests
2. **Commits atomiques** : Une tâche = un commit avec message clair `fix: ...`
3. **Types stricts** : TypeScript strict mode, pas de `any` sauf besoin justifié
4. **Performance** : `React.memo`, `useCallback`, `useRef` pour stabilité références
5. **Backward compatibility** : `version` optionnel au début, défaut à 1 si absent

---

*Document généré pour automatisation via opencode agent*  
*Basé sur RAPPORT_ANALYSE_INSTABILITES.md du 2025-11-25*