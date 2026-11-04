# Plan de Correction — Restauration Synchronisation Temps Réel Chrono (Timer)

> **Problème** : Après la correction de la boucle `ignored-materials`, la synchronisation temps réel du chrono (timer) est perdue car `sseBroadcast` a été simplifié pour envoyer seulement des événements légers sans données.

---

## 🔍 Analyse de la Cause Racine

### Ce qui a été cassé
Le `sseBroadcast` a été simplifié pour corriger la boucle OOM :
```typescript
// AVANT (causait OOM)
const syncData = await db.syncAll(); // Lecture DB complète
sseSend(res, event, syncData);

// APRÈS (trop léger - a cassé le chrono)
const payload = { event, timestamp: Date.now() };
sseSend(res, event, payload);
```

### Ce qui manque au Frontend
Le `PreparationModule.tsx` (ligne 274-302) attend dans l\'événement `'orders'` :
```typescript
events.addEventListener('orders', (e) => {
  const data = JSON.parse(e.data);
  if (data && data.orders) {
    // Merge intelligent avec préservation timer local
    setOrders(prevOrders => { ... });
  }
  if (data && data.settings) setGlobalSettings(...);
  if (data && data.users) setUsers(...);
  if (data && data.messages) setMessages(...);
});
```

**Le frontend a besoin des données complètes d\'ordres (avec timer) dans l\'événement `'orders'` pour synchroniser le chrono.**

---

## 🎯 Plan de Correction — 2 Phases

### Phase 1 — Restaurer Données Complètes pour 'orders' (Immédiat)

**Fichier** : `preparation/backend/server.ts` - fonction `sseBroadcast`

**Solution** : Broadcast sélectif selon le type d'événement

```typescript
const sseBroadcast = async (event: string, data?: any) => {
  let payload: any;
  
  switch (event) {
    case 'orders':
      // CRITIQUE : Envoyer données complètes pour synchronisation chrono
      if (useSql) {
        try {
          const db = await import('./services/database.js');
          payload = await db.syncAll(); // Données complètes avec timer
        } catch (e) {
          console.error('syncAll failed:', e);
          payload = { event, timestamp: Date.now() };
        }
      } else {
        payload = {
          orders: readLocal('orders'),
          users: readLocal('users'),
          messages: readLocal('messages'),
          settings: readLocalObject('settings', {}),
          permissions: readLocalObject('permissions', {}),
          ignored_materials: readLocal('ignored_materials')
        };
      }
      break;
      
    case 'ignored-materials':
    case 'messages':
    case 'users':
    case 'settings':
    case 'permissions':
      // LÉGER : Juste notification, client fera /sync si besoin
      payload = { event, timestamp: Date.now() };
      break;
      
    default:
      payload = data !== undefined ? data : { event, timestamp: Date.now() };
  }
  
  // Envoi à tous les clients
  for (let i = sseClients.length - 1; i >= 0; i--) {
    if (!sseSend(sseClients[i].res, event, payload)) {
      sseClients.splice(i, 1);
    }
  }
};
```

### Phase 2 — Optimisation Optionnelle (Plus tard)

Si `syncAll()` est trop lourd pour les broadcasts fréquents d'ordres :
- Cache du résultat `syncAll()` pendant 500ms
- Ou endpoint dédié `/api/orders/sync` pour le timer seulement

---

## 📋 Checklist de Validation

| Test | Critère Succès |
|------|----------------|
| Démarrer timer sur client A | Client B voit chrono démarrer < 500ms |
| Pause timer sur client A | Client B voit pause < 500ms |
| Fin timer sur client A | Client B voit "Terminé" < 500ms |
| Multi-navigateurs (3+) | Synchronisation cohérente |
| Pas de boucle OOM | Mémoire backend stable < 200MB |
| Pas de boucle ignored-materials | 0 POST /ignored-materials en boucle |

---

## 📋 Fichiers à Modifier

| Fichier | Phase | Priorité |
|---------|-------|----------|
| `preparation/backend/server.ts` | 1 | 🔴 CRITIQUE |

---

## ⚠️ Points d'Attention

| Risque | Mitigation |
|--------|------------|
| `syncAll()` appelé trop souvent | Cache 500ms ou debounce côté backend |
| Charge DB trop élevée | `syncAll()` optimisé avec JOIN unique (déjà fait) |
| Données timer incohérentes | Merge intelligent côté frontend (existe déjà ligne 288) |

---

*Plan prêt pour implémentation immédiate. Durée estimée : 30 min.*