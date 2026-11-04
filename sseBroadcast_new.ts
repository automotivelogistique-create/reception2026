const sseBroadcast = async (event: string, data?: any) => {
  let payload: any;
  
  // Broadcast sélectif selon le type d'événement
  // CRITIQUE : "orders" doit envoyer données complètes (avec timer) pour synchronisation chrono temps réel
  switch (event) {
    case "orders":
      // CRITIQUE : Envoyer données complètes pour synchronisation chrono temps réel
      if (useSql) {
        try {
          const db = await import("./services/database.js");
          payload = await db.syncAll(); // Données complètes avec timer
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
      break;
      
    case "ignored-materials":
    case "messages":
    case "users":
    case "settings":
    case "permissions":
      // LÉGER : Juste notification, client fera /sync si besoin
      payload = { event, timestamp: Date.now() };
      break;
      
    default:
      // Pour compatibilité : si data fournie, l'envoyer ; sinon payload minimal
      payload = data !== undefined ? data : { event, timestamp: Date.now() };
  }
  
  // Envoi à tous les clients connectés
  for (let i = sseClients.length - 1; i >= 0; i--) {
    if (!sseSend(sseClients[i].res, event, payload)) {
      console.error("SSE send error, removing client", sseClients[i].id);
      sseClients.splice(i, 1);
    }
  }
};
