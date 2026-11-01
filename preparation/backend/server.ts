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
}
let sseClients: SSEClient[] = [];
let sseNextId = 1;

const sseSend = (res: any, event: string, data: any): boolean => {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    return true;
  } catch {
    return false;
  }
};

const sseBroadcast = async (event: string) => {
  // Read fresh data from backend
  let syncData: any = {};
  if (useSql) {
    try {
      const db = await import('./services/database.js');
      syncData = await db.syncAll();
    } catch (e: any) {
      // A read failure must NOT silently drop the whole broadcast (that was the
      // "connected but no data" bug). Notify clients of the error and prune
      // dead sockets, but never throw out of the broadcast.
      for (let i = sseClients.length - 1; i >= 0; i--) {
        if (!sseSend(sseClients[i].res, 'sync-error', { event, message: String(e) })) {
          console.error('SSE send error, removing client', sseClients[i].id);
          sseClients.splice(i, 1);
        }
      }
      return;
    }
  } else {
    syncData = {
      orders: readLocal('orders'),
      users: readLocal('users'),
      messages: readLocal('messages'),
      settings: readLocalObject('settings', {}),
      permissions: readLocalObject('permissions', {}),
      ignored_materials: readLocal('ignored_materials')
    };
  }
  // Send to all connected clients, pruning dead sockets (iterate backwards so splicing is safe)
  for (let i = sseClients.length - 1; i >= 0; i--) {
    if (!sseSend(sseClients[i].res, event, syncData)) {
      console.error('SSE send error, removing client', sseClients[i].id);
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
  const client: SSEClient = { id: clientId, res };
  sseClients.push(client);
  console.log(`SSE client ${clientId} connected (${sseClients.length} total)`);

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
    res.sendStatus(200);
    sseBroadcast('orders');
  } catch (err: any) {
    res.status(500).send(err.message);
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
    sseBroadcast('orders');
  } catch (err: any) {
    res.status(500).send(err.message);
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
    sseBroadcast('messages');
  } catch (err: any) {
    res.status(500).send(err.message);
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
    sseBroadcast('messages');
  } catch (err: any) {
    res.status(500).send(err.message);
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
    res.status(500).send(err.message);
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
    res.status(500).send(err.message);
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
    res.status(500).send(err.message);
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
    res.status(500).send(err.message);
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
    res.status(500).send(err.message);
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
