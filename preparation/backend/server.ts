import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
app.use(cors());
app.use(express.json({ limit: '50mb' }));

// ── In-memory idempotency store (TTL 30 s) ──────────────────────────────────
type IdemEntry = [number, any];
const _idemStore = new Map<string, [IdemEntry, number]>(); // key → [[status, body], expiryMs]
const IDEM_TTL_MS = 30_000;

const getIdemKey = (req: any): string | null =>
  req.headers['idempotency-key'] ?? req.headers['Idempotency-Key'] ?? null;

const pruneIdempotency = () => {
  const now = Date.now();
  for (const [k, [, exp]] of _idemStore) {
    if (now > exp) _idemStore.delete(k);
  }
};

const setIdem = (key: string, status: number, body: any) => {
  pruneIdempotency();
  _idemStore.set(key, ([status, body], Date.now() + IDEM_TTL_MS));
};

const getIdem = (key: string): IdemEntry | undefined => {
  const entry = _idemStore.get(key);
  return entry?.[0];
};

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const getLocalFile = (name: string) => path.join(DATA_DIR, `${name}.json`);
const readLocal = (name: string) => {
  const file = getLocalFile(name);
  if (!fs.existsSync(file)) return [];
  try {
    const content = fs.readFileSync(file, 'utf8');
    return content.trim() ? JSON.parse(content) : [];
  } catch (e) { console.error(`Error reading ${name}:`, e); return []; }
};
const readLocalObject = (name: string, defaultVal: any = {}) => {
  const file = getLocalFile(name);
  if (!fs.existsSync(file)) return defaultVal;
  try {
    const content = fs.readFileSync(file, 'utf8');
    return content.trim() ? JSON.parse(content) : defaultVal;
  } catch (e) { console.error(`Error reading ${name}:`, e); return defaultVal; }
};
const writeLocal = (name: string, data: any) => {
  fs.writeFileSync(getLocalFile(name), JSON.stringify(data, null, 2));
};

const useSql = !!process.env.DB_SERVER;

// === SSE (Server-Sent Events) pour synchronisation temps réel ===
interface SSEClient {
  id: number;
  res: any;
  scope?: string;
  userId?: string;
  token?: string;
}
let sseClients: SSEClient[] = [];
let sseNextId = 1;

const sseSend = (res: any, event: string, data: any): boolean => {
  try {
    res.write(`event: ${event}
data: ${JSON.stringify(data)}

`);
    return true;
  } catch {
    return false;
  }
};

const sseBroadcast = async (event: string, data?: any, opts?: { scope?: string; userId?: string }) => {
  let payload: any;

  // Événements CRITIQUES : données complètes pour sync temps réel
  const fullDataEvents = ["orders", "users", "messages", "settings", "permissions", "ignored-materials"];

  if (fullDataEvents.includes(event)) {
    // Données complètes pour sync temps réel
    if (useSql) {
      try {
        const db = await import("./services/database.js");
        // Pour scope=mine, charger uniquement les ordres de l'utilisateur concerné
        const targetUserId = opts?.userId || (sseClients.find(c => c.scope === 'mine' && c.userId) as SSEClient | undefined)?.userId;
        if (event === 'orders' && targetUserId) {
          payload = await db.syncAllForUser(targetUserId);
        } else {
          payload = await db.syncAll();
        }
      } catch (e) {
        console.error("syncAll failed:", e);
        payload = { event, timestamp: Date.now() };
      }
    } else {
      // Mode JSON local — filtrer les ordres côté client pour les clients scopés
      const basePayload = {
        orders: readLocal("orders"),
        users: readLocal("users"),
        messages: readLocal("messages"),
        settings: readLocalObject("settings", {}),
        permissions: readLocalObject("permissions", {}),
        ignored_materials: readLocal("ignored_materials")
      };
      // Si un clientId spécifique est passé, pré-filtrer les ordres
      if (opts?.scope === 'mine' && opts?.userId) {
        const filteredOrders = basePayload.orders.filter((o: any) => o.assignedToUserId === opts.userId);
        payload = { ...basePayload, orders: filteredOrders };
      } else {
        payload = basePayload;
      }
    }
  } else {
    // Événements légers (futurs)
    payload = data !== undefined ? data : { event, timestamp: Date.now() };
  }

  // Envoi : pour les clients scopés (scope=mine), filtrer les ordres par utilisateur
  for (let i = sseClients.length - 1; i >= 0; i--) {
    const client = sseClients[i];
    let clientPayload = payload;

    if (event === 'orders' && client.scope === 'mine' && client.userId && payload && payload.orders) {
      clientPayload = {
        ...payload,
        orders: Array.isArray(payload.orders)
          ? payload.orders.filter((o: any) => o.assignedToUserId === client.userId)
          : payload.orders,
      };
    }

    if (!sseSend(client.res, event, clientPayload)) {
      sseClients.splice(i, 1);
    }
  }
};


app.get('/api/events', (req, res) => {
  console.log(`SSE request from ${req.ip}, origin: ${req.headers.origin||'none'}, accept: ${req.headers['accept']||'none'}, url: ${req.url}`);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Connection: 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'true'
  });

  const clientId = sseNextId++;
  const scope = req.query.scope as string | undefined;
  const userId = req.query.userId as string | undefined;
  const token = req.query.token as string | undefined;
  const client: SSEClient = { id: clientId, res, scope, userId, token };
  sseClients.push(client);
  console.log(`SSE client ${clientId} connected (${sseClients.length} total)${scope ? ` scope=${scope} userId=${userId}` : ''}${token ? ` token=${token?.substring(0, 12)}...` : ''}`);

  // Send initial heartbeat
  sseSend(res, 'connected', { clientId });

  // Keepalive every 30s
  const keepalive = setInterval(() => {
    try { sseSend(res, 'heartbeat', { time: Date.now() }); } catch (e) { console.error('SSE heartbeat error:', e); clearInterval(keepalive); }
  }, 30000);

  req.on('close', () => {
    clearInterval(keepalive);
    sseClients = sseClients.filter(c => c.id !== clientId);
    console.log(`SSE client ${clientId} disconnected (${sseClients.length} total)`);
  });
});

let dbReady: Promise<typeof import('./services/database.js') | null> | null = null;
if (useSql) {
  dbReady = import('./services/database.js').then(async (db) => {
    try {
      await db.initialize();
      await db.seedAdminUser();
      console.log('🚀 OptiPick prêt (Mode PostgreSQL)');
      return db;
    } catch (err) {
      console.error('❌ PostgreSQL indisponible, bascule en mode JSON :', (err as Error).message);
      return null;
    }
  });
} else {
  if (readLocal('users').length === 0) {
    writeLocal('users', [{
      id: '00000000-0000-0000-0000-000000000001',
      username: 'admin',
      password: '147852',
      role: 'admin',
      fullName: 'Administrateur (Mode Local)'
    }]);
  }
  console.log('✅ OptiPick - Mode Local JSON actif');
}

// Initialise la BD avant de démarrer le serveur pour éviter les requêtes avant
// que les tables n'existent (race condition).
const startServer = async () => {
  if (dbReady) await dbReady;
  app.listen(PORT, () => console.log(`🌐 Serveur HTTP sur le port ${PORT}`));
};
startServer();

app.get('/api/sync', async (_req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      const data = await db.syncAll();
      res.json(data);
    } else {
      res.json({
        orders: readLocal('orders'),
        users: readLocal('users'),
        messages: readLocal('messages'),
        settings: readLocalObject('settings', {}),
        permissions: readLocalObject('permissions', {}),
        ignored_materials: readLocal('ignored_materials')
      });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  // Idempotency check
  const idemKey = getIdemKey(req);
  if (idemKey) {
    const cached = getIdem(idemKey);
    if (cached) {
      return res.status(cached[0]).json(cached[1]);
    }
  }

  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.upsertOrder(req.body);
    } else {
      const orders = readLocal('orders');
      const idx = orders.findIndex((o: any) => o.id === req.body.id);
      if (idx >= 0) orders[idx] = req.body;
      else orders.push(req.body);
      writeLocal('orders', orders);
    }
    const updatedAt = new Date().toISOString();
    const body = { ok: true, id: req.body.id, updatedAt, version: updatedAt };
    if (idemKey) setIdem(idemKey, 200, body);
    res.status(200).json(body);
    sseBroadcast('orders', undefined, req.body.assignedToUserId ? { scope: 'mine', userId: req.body.assignedToUserId } : undefined);
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack);
    const body = { error: err.message, detail: err.detail };
    if (idemKey) setIdem(idemKey, 500, body);
    res.status(500).json(body);
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.deleteOrder(req.params.id);
    } else {
      let orders = readLocal('orders');
      orders = orders.filter((o: any) => o.id !== req.params.id);
      writeLocal('orders', orders);
    }
    res.sendStatus(200);
    sseBroadcast('orders', undefined, req.body.assignedToUserId ? { scope: 'mine', userId: req.body.assignedToUserId } : undefined);
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.post('/api/messages', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.addMessage(req.body);
    } else {
      const messages = readLocal('messages');
      messages.push(req.body);
      writeLocal('messages', messages);
    }
    res.sendStatus(201);
    sseBroadcast('messages', undefined, req.body.senderId ? { scope: 'mine', userId: req.body.senderId } : undefined);
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.post('/api/messages/mark-read', async (req, res) => {
  const { senderId, receiverId } = req.body;
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.markMessagesRead(senderId, receiverId);
    } else {
      const messages = readLocal('messages');
      const updated = messages.map((m: any) => {
        if (m.senderId === senderId && m.receiverId === receiverId) {
          return { ...m, isRead: true };
        }
        return m;
      });
      writeLocal('messages', updated);
    }
    res.sendStatus(200);
    sseBroadcast('messages', undefined, req.body.senderId ? { scope: 'mine', userId: req.body.senderId } : undefined);
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.post('/api/users', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.upsertUser(req.body);
    } else {
      const users = readLocal('users');
      const idx = users.findIndex((u: any) => u.id === req.body.id);
      if (idx >= 0) users[idx] = req.body;
      else users.push(req.body);
      writeLocal('users', users);
    }
    res.sendStatus(200);
    sseBroadcast('users');
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.deleteUser(req.params.id);
    } else {
      let users = readLocal('users');
      users = users.filter((u: any) => u.id !== req.params.id);
      writeLocal('users', users);
    }
    res.sendStatus(200);
    sseBroadcast('users');
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.saveSettings(req.body);
    } else {
      writeLocal('settings', req.body);
    }
    res.sendStatus(200);
    sseBroadcast('settings');
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.post('/api/permissions', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.savePermissions(req.body);
    } else {
      writeLocal('permissions', req.body);
    }
    res.sendStatus(200);
    sseBroadcast('permissions');
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

app.get('/api/ignored-materials', async (_req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      const data = await db.getIgnoredMaterials();
      res.json(data);
    } else {
      res.json(readLocal('ignored_materials'));
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/ignored-materials', async (req, res) => {
  try {
    if (useSql) {
      const db = await import('./services/database.js');
      await db.saveIgnoredMaterials(req.body);
    } else {
      writeLocal('ignored_materials', req.body);
    }
    res.sendStatus(200);
    sseBroadcast('ignored-materials');
  } catch (err: any) {
    console.error("? Erreur upsertOrder:", err.message, err.stack); res.status(500).json({ error: err.message, detail: err.detail });
  }
});

const PORT = process.env.PORT || 3025;

// Serve static frontend in production
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(distPath, 'index.html'));
    }
  });
  console.log(`📦 Frontend statique servi depuis ${distPath}`);
}

process.on('SIGINT', async () => {
  if (useSql) {
    const db = await import('./services/database.js');
    await db.closePool();
  }
  process.exit(0);
});

process.on('SIGTERM', async () => {
  if (useSql) {
    const db = await import('./services/database.js');
    await db.closePool();
  }
  process.exit(0);
});





