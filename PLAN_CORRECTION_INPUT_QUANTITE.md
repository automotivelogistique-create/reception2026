# Plan de Correction — Édition Quantité Préparée (PickingList)

> **Problème** : L\'édition du champ `qte_prepare` (pickedQuantity) est "lourde" :
> - Impossible d\'insérer une virgule/point décimal naturellement après un chiffre
> - Il faut insérer 2 chiffres puis déplacer le curseur pour mettre le point
> - L\'input est "lourd" / lent à réagir

---

## 🔍 Analyse des Causes Racines

### Fichier : `preparation/components/PickingList.tsx` (lignes 714-786)

| Problème | Localisation | Cause |
|----------|--------------|-------|
| **Formatage forcé** | L.714 | `format3Decimals()` affiche toujours 3 décimales (`5.000`) |
| **Remplacement virgule** | L.737 | `replace(',', '.')` mais perd la position du curseur |
| **Regex restrictive** | L.738 | `/^[0-9]*\.?[0-9]*$/` bloque certains motifs valides |
| **Arrondi immédiat** | L.746 | `Math.round(valNumRaw * 1000) / 1000` coupe la saisie |
| **Debounce 500ms** | L.764 | Délai avant envoi au backend → sensation de latence |
| **État local vs formaté** | L.714 vs L.741 | `inputValue` (formaté) vs `localInputValues` (brut) désynchronisés |
| **Blur complexe** | L.769-785 | Parsing complexe, suppression timer, nettoyage état |

---

## 🎯 Plan de Correction — 3 Phases

### Phase 1 — Input Naturel (Immédiat)

| Action | Ligne | Description |
|--------|-------|-------------|
| **1.1** Type `number` → `text` avec `inputMode="decimal"` | L.730-732 | Déjà fait, mais améliorer |
| **1.2** Autoriser virgule ET point nativement | L.737 | Remplacer `replace(',', '.')` par gestion native |
| **1.3** Regex permissive pour saisie en cours | L.738 | `/^[0-9]*[.,]?[0-9]*$/` — autoriser virgule OU point |
| **1.4** Supprimer arrondi immédiat en saisie | L.746 | Ne arrondir qu\'au blur/envoi, pas à chaque frappe |

### Phase 2 — Synchronisation État (30 min)

| Action | Ligne | Description |
|--------|-------|-------------|
| **2.1** `inputValue` = état local brut (pas formaté) | L.714 | `localInputValues[material.id] || ''` |
| **2.2** Formatage SEULEMENT pour affichage (pas valeur input) | L.714 | Séparer valeur interne / affichage |
| **2.3** Curseur préservé lors mise à jour | L.741 | `setLocalInputValues` sans perdre position curseur |

### Phase 3 — UX Polished (20 min)

| Action | Ligne | Description |
|--------|-------|-------------|
| **3.1** Réduire debounce 500ms → 300ms | L.764 | Moins de latence perçue |
| **3.2** Auto-formatage au blur seulement | L.769 | Format 3 décimales seulement au blur |
| **3.3** Feedback visuel immédiat | L.749-755 | Warning/error sans bloquer saisie |

---

## 📝 Implémentation Détaillée

### Modification 1 — Valeur Input Brute (L.714)

```tsx
// AVANT
const inputValue = material.pickedQuantity > 0 ? format3Decimals(material.pickedQuantity) : '';

// APRÈS — Valeur brute pour l'input, formatée seulement pour affichage
const displayValue = material.pickedQuantity > 0 ? format3Decimals(material.pickedQuantity) : '';
const inputValue = localInputValues[material.id] !== undefined 
  ? localInputValues[material.id] 
  : (material.pickedQuantity > 0 ? material.pickedQuantity.toString() : '');
```

### Modification 2 — Gestion Saisie Naturelle (L.736-747)

```tsx
onChange={(e) => {
    const valStr = e.target.value; // Garder virgule ET point
    
    // Regex permissive : chiffres, virgule OU point (un seul)
    if (valStr !== '' && !/^[0-9]*[.,]?[0-9]*$/.test(valStr)) return;
    
    // Mise à jour état local IMMÉDIATE (sans arrondi)
    setLocalInputValues(prev => ({ ...prev, [material.id]: valStr }));
    
    // Validation visuelle seulement (pas de blocage)
    if (!isEditMode) {
      const valNum = valStr === '' ? 0 : parseFloat(valStr.replace(',', '.'));
      if (valNum > material.quantity) {
        setInputErrorId(material.id);
        setTimeout(() => setInputErrorId(null), 2000);
      } else {
        setInputWarningId(valNum > 0 && valNum < material.quantity ? material.id : null);
      }
    }
    
    // Debounce réduit
    if (debounceTimerRef.current[material.id]) {
      clearTimeout(debounceTimerRef.current[material.id]);
    }
    debounceTimerRef.current[material.id] = setTimeout(() => {
      const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000;
      onUpdateQuantity(order.id, material.id, valNum);
      delete debounceTimerRef.current[material.id];
    }, 300); // 300ms au lieu de 500ms
}}
```

### Modification 3 — Blur : Formatage Final (L.769-785)

```tsx
onBlur={() => {
    if (debounceTimerRef.current[material.id]) {
      clearTimeout(debounceTimerRef.current[material.id]);
      const valStr = localInputValues[material.id] || material.pickedQuantity.toString();
      const valNum = valStr === '' ? 0 : Math.round(parseFloat(valStr.replace(',', '.')) * 1000) / 1000;
      onUpdateQuantity(order.id, material.id, valNum);
      delete debounceTimerRef.current[material.id];
    }
    // Nettoyer état local APRÈS envoi
    setLocalInputValues(prev => {
      const next = { ...prev };
      delete next[material.id];
      return next;
    });
}}
```

### Modification 4 — Input JSX (L.730)

```tsx
<input
    type="text"
    inputMode="decimal"
    value={inputValue}        // Valeur brute
    onFocus={(e) => e.target.select()}
    onChange={...}            // Handler modifié ci-dessus
    onBlur={...}              // Handler modifié ci-dessus
    className={...}
/>
```

---

## ✅ Critères de Validation

| Test | Résultat Attendu |
|------|------------------|
| Taper "5" → "5." → "5.5" → "5,5" | Fluide, curseur ne saute pas |
| Taper "10,5" directement | Accepté, affiché "10.5" |
| Taper "5,000" → blur | Affiche "5.000" formaté |
| Saisie rapide "123.45" | Pas de lag, curseur stable |
| Flèche gauche/droite dans input | Navigation fluide |
| Backspace efface chiffre par chiffre | Naturel |

---

## 📋 Fichier à Modifier

| Fichier | Lignes | Priorité |
|---------|--------|----------|
| `preparation/components/PickingList.tsx` | 714-786 | 🔴 CRITIQUE |

---

## ⚠️ Points d'Attention

| Risque | Mitigation |
|--------|------------|
| Perte curseur lors setState | Utiliser `defaultValue` + `onChange` non contrôlé OU `value` + `onChange` avec `e.target.selectionStart/End` |
| Séparation affichage/saisie | Bien séparer `displayValue` (formaté) vs `inputValue` (brut) |
| Backend attend nombre | Conversion finale au blur/envoi seulement |

---

*Plan prêt pour implémentation. Durée estimée : 45 min.*