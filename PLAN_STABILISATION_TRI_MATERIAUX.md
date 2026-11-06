# Plan de Correction — Stabilisation Tri Lignes Matériaux (Même Emplacement)

> **Problème** : Quand plusieurs matériaux ont le même emplacement (`location`), les lignes se déplacent/reordonnent de façon instable lors de l'\''édition ou de la synchronisation SSE, causant des problèmes de validation.

---

## 🔍 Cause Racine

### Fichier : `preparation/components/PickingList.tsx` (ligne 339-354)

```typescript
const sortedMaterials = useMemo(() => {
    return [...(order.materials || [])]
        .filter(...)
        .sort((a, b) => {
            // Tri SEULEMENT par location (natural sort)
            // PROBLÈME : Pas de clé secondaire → ordre instable si location identique
        });
}, [order.materials, searchTerm]);
```

### Problème
- Le tri utilise **seulement** `location` (natural sort alphanumérique)
- Quand plusieurs matériaux ont le même `location` (ex: "A1"), l'\''ordre est **instable**
- À chaque mise à jour SSE (`orders` event), `order.materials` reçoit de nouveaux objets → réévaluation `useMemo` → ré-tri → **les lignes bougent**
- Pendant l'\''édition, cela fait "sauter" le curseur / validation

---

## 🎯 Solution — Ajouter Clés de Tri Secondaires Stables

### Ordre de Tri Proposé
1. **Location** (existant - natural sort alphanumérique)
2. **MaterialCode** (ordre alphabétique)  
3. **ID** (unique, stable, garantit ordre déterministe)

### Implémentation

```typescript
const sortedMaterials = useMemo(() => {
    return [...(order.materials || [])]
        .filter(m => m.designation.toLowerCase().includes(searchTerm.toLowerCase()) || 
                     m.materialCode.toLowerCase().includes(searchTerm.toLowerCase()) || 
                     m.location.toLowerCase().includes(searchTerm.toLowerCase()))
        .sort((a, b) => {
            // 1. Tri principal : Location (natural sort alphanumérique)
            const re = /(\d+)|(\D+)/g;
            const pa = a.location.match(re) || [];
            const pb = b.location.match(re) || [];
            const n = Math.min(pa.length, pb.length);
            for (let i = 0; i < n; i++) {
                const ai = parseInt(pa[i], 10), bi = parseInt(pb[i], 10);
                if (!isNaN(ai) && !isNaN(bi)) { if (ai !== bi) return ai - bi; }
                else { const c = pa[i].localeCompare(pb[i]); if (c !== 0) return c; }
            }
            const locCompare = pa.length - pb.length;
            if (locCompare !== 0) return locCompare;

            // 2. Tri secondaire : MaterialCode (alphabétique)
            const codeCompare = a.materialCode.localeCompare(b.materialCode);
            if (codeCompare !== 0) return codeCompare;

            // 3. Tri tertiaire : ID (stable, unique, déterministe)
            return a.id.localeCompare(b.id);
        });
}, [order.materials, searchTerm]);
```

---

## 📋 Plan d\'Implémentation

| Étape | Action | Fichier | Ligne | Temps |
|-------|--------|---------|-------|-------|
| 1 | Modifier `useMemo` `sortedMaterials` avec tri tertiaire | `PickingList.tsx` | 339-354 | 15 min |
| 2 | Test manuel : plusieurs matériaux même emplacement | Navigateur | - | 10 min |
| 3 | Vérifier édition quantité sans déplacement | Navigateur | - | 5 min |

---

## ✅ Critères de Validation

| Test | Résultat Attendu |
|------|------------------|
| 3 matériaux même emplacement "A1" | Ordre stable : tri par code matière puis ID |
| Édition quantité sur ligne 2 | Curseur stable, pas de saut de ligne |
| SSE `orders` reçu (refresh) | Lignes ne bougent pas |
| Recherche + filtre | Tri cohérent maintenu |

---

## ⚠️ Points d\'Attention

| Risque | Mitigation |
|--------|------------|
| `materialCode` peut être vide | `localeCompare` gère chaînes vides (vide < non-vide) |
| `id` peut être UUID ou string | `localeCompare` fonctionne sur strings |
| Performance | `useMemo` + tri O(n log n) négligeable (< 100 matériaux) |

---

*Plan prêt pour implémentation immédiate. Durée estimée : 15 min.*