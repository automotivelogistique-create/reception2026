# Plan de Correction — Synchronisation Temps Réel Complète (Tous Types d'Événements)

> **Objectif** : Synchronisation temps réel pour TOUTES les opérations (création, modification, suppression, annulation, cloture OF, etc.) et TOUS les types d'événements.

---

## 🔍 État Actuel — Mapping Événements

### Backend — Événements Actuellement Broadcastés

| Endpoint | Opération | Événement SSE | Payload Actuel |
|----------|-----------|---------------|----------------|
| `POST /api/orders` | Créer/Modifier OF | `orders` | **Complet** (syncAll) ✅ |
| `DELETE /api/orders/:id` | Supprimer OF | `orders` | **Complet** (syncAll) ✅ |
| `POST /api/messages` | Ajouter message | `messages` | **Léger** `{event, timestamp}` ❌ |
| `POST /api/messages/mark-read` | Marquer lu | `messages` | **Léger** ❌ |
| `POST /api/users` | Créer/Modifier user | `users` | **Léger** ❌ |
| `DELETE /api/users/:id` | Supprimer user | `users` | **Léger** ❌ |
| `POST /api/settings` | Modifier config | `settings` | **Léger** ❌ |
| `POST /api/permissions` | Modifier droits | `permissions` | **Léger** ❌ |
| `POST /api/ignored-materials` | Modifier exclusions | `ignored-materials` | **Léger** ❌ |

### Frontend — Handlers SSE Actuels

| Événement | Handler | Attente | Problème |
|-----------|---------|---------|----------|
| `orders` | ✅ Complet | `data.orders` | OK |
| `users` | Attend `data.users` | Reçoit `{event, timestamp}` | ❌ Ne met pas à jour |
| `messages` | Attend `data.messages` | Reçoit `{event, timestamp}` | ❌ Ne met pas à jour |
| `settings` | Attend `data.settings` | Reçoit `{event, timestamp}` | ❌ Ne met pas à jour |
| `permissions` | Attend `data.permissions` | Reçoit `{event, timestamp}` | ❌ Ne met pas à jour |
| `ignored-materials` | Attend `data.ignored_materials` | Reçoit `{event, timestamp}` | ❌ Ne met pas à jour |

---

## 🎯 Plan — Synchronisation Temps Réel Complète

### Phase 1 — Backend : Payloads Complets pour TOUS les événements

**Fichier** : `preparation/backend/server.ts` — fonction `sseBroadcast`

```typescript
const sseBroadcast = async (event: string, data?: any) => {
  let payload: any;
  
  // Événements CRITIQUES : données complètes (avec timer pour orders)
  const fullDataEvents = ["orders", "users", "messages", "settings", "permissions", "ignored-materials"];
  
  if (fullDataEvents.includes(event)) {
    // Données complètes pour sync temps réel
    if (useSql) {
      try {
        const db = await import("./services/database.js");
        payload = await db.syncAll(); // Données complètes
      } catch (e) {
        console.error("syncAll failed:", e);
        payload = { event, timestamp: Date.now() };
      }
    } else {
      payload = {
        orders: readLocal("orders"),
        users: readLocal("users"),
        messages: readLocal("messages"),
        settings: readLocalObject("settings", {}),
        permissions: readLocalObject("permissions", {}),
        ignored_materials: readLocal("ignored_materials")
      };
    }
  } else {
    // Événements légers (futurs)
    payload = data !== undefined ? data : { event, timestamp: Date.now() };
  }
  
  // Envoi
  for (let i = sseClients.length - 1; i >= 0; i--) {
    if (!sseSend(sseClients[i].res, event, payload)) {
      sseClients.splice(i, 1);
    }
  }
};
```

### Phase 2 — Frontend : Optimisation Handlers (Optionnel)

Les handlers frontend existants sont déjà prêts pour recevoir les données complètes (ils attendent `data.orders`, `data.users`, etc.). Ils fonctionneront automatiquement avec les payloads complets.

---

## 📋 Événements à Synchroniser en Temps Réel

| Catégorie | Opérations | Événement SSE | Frontend State |
|-----------|------------|---------------|----------------|
| **OF** | Créer, Modifier, Supprimer, Annuler, Clôturer, Démarrer/Pause Timer | `orders` | `orders[]`, timer temps réel |
| **Utilisateurs** | Créer, Modifier, Supprimer | `users` | `users[]` |
| **Messages** | Envoyer, Marquer lu | `messages` | `messages[]` |
| **Config** | Modifier config système | `settings` | `globalSettings` |
| **Droits** | Modifier permissions | `permissions` | `permissions{}` |
| **Exclusions** | Ajouter/Retirer matériel | `ignored-materials` | `ignoredMaterials[]` |
| **Pannes/Incidents** | (Si existe) | `incidents` | À définir |

---

## 📋 Checklist de Validation

| Test | Critère Succès |
|------|----------------|
| Créer OF client A | Client B voit OF apparaître < 500ms |
| Modifier OF client A | Client B voit modif < 500ms |
| Supprimer OF client A | Client B voit disparition < 500ms |
| Timer temps réel | Chrono synchro < 500ms |
| Créer user admin A | User visible admin B < 500ms |
| Envoyer message A | Message visible B < 500ms |
| Modifier config A | Config mise à jour B < 500ms |
| Modifier droits A | Droits mis à jour B < 500ms |
| Ajouter exclusion A | Exclusion visible B < 500ms |
| **Pas de boucle** | 0 boucle, mémoire stable |

---

## 📋 Fichiers à Modifier

| Fichier | Phase | Priorité |
|---------|-------|----------|
| `preparation/backend/server.ts` | 1 | 🔴 CRITIQUE |

---

## ⚠️ Points d'Attention

| Risque | Mitigation |
|--------|------------|
| `syncAll()` appelé souvent | OK - déjà optimisé avec JOIN unique |
| Charge DB | Déjà optimisé (1 seule requête JOIN) |
| Boucle ignored-materials | Guard `isSavingIgnoredRef` déjà en place |

---

*Plan prêt pour implémentation immédiate. Durée estimée : 15 min.*