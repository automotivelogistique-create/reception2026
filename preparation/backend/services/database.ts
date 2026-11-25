import pg from 'pg';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '.env') });

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

const pool = new pg.Pool({
  host: process.env.DB_SERVER || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'OptiPick2024!',
  database: process.env.DB_NAME || 'optipickdb',
  max: 10,
  idleTimeoutMillis: 30000,
});

// pg retourne les DECIMAL/NUMERIC en string par défaut → on les convertit en number
pg.types.setTypeParser(1700, (val: string) => parseFloat(val));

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

export async function getPool(): Promise<pg.PoolClient> {
  const client = await pool.connect();
  return client;
}

export async function closePool(): Promise<void> {
  await pool.end();
}

function parseJsonField(val: string | null | undefined, defaultVal: any = null): any {
  if (!val) return defaultVal;
  try { return JSON.parse(val); }
  catch { return defaultVal; }
}

export async function initialize(): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS "Users" (
        id VARCHAR(64) PRIMARY KEY,
        username VARCHAR(255) NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL,
        "fullName" VARCHAR(255),
        preferences TEXT
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "ManufacturingOrders" (
        id VARCHAR(64) PRIMARY KEY,
        "workOrderNumber" VARCHAR(255),
        "productCode" VARCHAR(255),
        "targetQuantity" DECIMAL(18,4),
        status VARCHAR(50),
        "createdAt" TIMESTAMP,
        "estimatedTimeMinutes" INTEGER,
        "timerJson" TEXT,
        "isBlocked" BOOLEAN DEFAULT FALSE,
        "assignedToUserId" VARCHAR(64),
        priority VARCHAR(50),
        "launchDate" VARCHAR(50),
        uap VARCHAR(100)
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "Materials" (
        id VARCHAR(64) PRIMARY KEY,
        "orderId" VARCHAR(64) REFERENCES "ManufacturingOrders"(id) ON DELETE CASCADE,
        "materialCode" VARCHAR(255),
        designation VARCHAR(500),
        quantity DECIMAL(18,4),
        "pickedQuantity" DECIMAL(18,4) DEFAULT 0,
        unit VARCHAR(50),
        location VARCHAR(255),
        "historyJson" TEXT DEFAULT '[]',
        "replenishedQuantity" DECIMAL(18,4) DEFAULT 0,
        "replenishmentHistoryJson" TEXT DEFAULT '[]',
        "abandonedQuantity" DECIMAL(18,4) DEFAULT 0,
        "abandonmentHistoryJson" TEXT DEFAULT '[]',
        "shortageStatus" VARCHAR(50),
        "isShortageResolved" BOOLEAN DEFAULT FALSE,
        "receivedQuantity" DECIMAL(18,4) DEFAULT 0,
        "packageNumber" VARCHAR(255),
        "isValidated" BOOLEAN DEFAULT FALSE
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "Messages" (
        id VARCHAR(64) PRIMARY KEY,
        "senderId" VARCHAR(64),
        "receiverId" VARCHAR(64),
        content TEXT,
        type VARCHAR(50) DEFAULT 'text',
        timestamp TIMESTAMP,
        "isRead" BOOLEAN DEFAULT FALSE
      )
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS "AppConfig" (
        "ConfigKey" VARCHAR(255) PRIMARY KEY,
        "ConfigValue" TEXT
      )
    `);
    console.log('✅ Tables PostgreSQL créées / vérifiées');
  } finally {
    client.release();
  }
}

export async function syncAll(): Promise<{
  orders: any[];
  users: any[];
  messages: any[];
  settings: any;
  permissions: any;
  ignored_materials: any;
}> {
  const client = await getPool();
  try {
    const usersResult = await client.query('SELECT * FROM "Users" ORDER BY username');
    const users = usersResult.rows.map((u: any) => ({
      ...u,
      preferences: parseJsonField(u.preferences, undefined),
    }));

    // Single JOIN replaces the previous N+1 queries (one Materials SELECT per order),
    // which was the cause of syncAll taking ~2s and delaying SSE broadcasts.
    const rows = await client.query(`
      SELECT
        o.*,
        m.id AS "m_id",
        m."materialCode",
        m.designation,
        m.quantity,
        m."pickedQuantity",
        m.unit,
        m.location,
        m."historyJson",
        m."replenishedQuantity",
        m."replenishmentHistoryJson",
        m."abandonedQuantity",
        m."abandonmentHistoryJson",
        m."shortageStatus",
        m."isShortageResolved",
        m."receivedQuantity",
        m."packageNumber",
        m."isValidated"
      FROM "ManufacturingOrders" o
      LEFT JOIN "Materials" m ON m."orderId" = o.id
      ORDER BY o."createdAt" DESC, m."materialCode" ASC, m.id ASC
    `);

    const orders: any[] = [];
    const byOrder = new Map<string, any>();
    for (const row of rows.rows) {
      const oid = row.id;
      let order = byOrder.get(oid);
      if (!order) {
        order = {
          id: row.id,
          workOrderNumber: row.workOrderNumber,
          productCode: row.productCode,
          targetQuantity: row.targetQuantity,
          status: row.status,
          createdAt: row.createdAt,
          estimatedTimeMinutes: row.estimatedTimeMinutes,
          timer: parseJsonField(row.timerJson, { seconds: 0, status: 'idle' }),
          isBlocked: row.isBlocked,
          assignedToUserId: row.assignedToUserId,
          priority: row.priority,
          launchDate: row.launchDate,
          uap: row.uap,
          materials: [],
        };
        byOrder.set(oid, order);
        orders.push(order);
      }
      if (row.m_id) {
        order.materials.push({
          id: row.m_id,
          materialCode: row.materialCode,
          designation: row.designation,
          quantity: row.quantity,
          pickedQuantity: row.pickedQuantity,
          unit: row.unit,
          location: row.location,
          history: parseJsonField(row.historyJson, []),
          replenishedQuantity: row.replenishedQuantity,
          replenishmentHistory: parseJsonField(row.replenishmentHistoryJson, []),
          abandonedQuantity: row.abandonedQuantity,
          abandonmentHistory: parseJsonField(row.abandonmentHistoryJson, []),
          shortageStatus: row.shortageStatus,
          isShortageResolved: row.isShortageResolved,
          receivedQuantity: row.receivedQuantity,
          packageNumber: row.packageNumber,
          isValidated: row.isValidated,
        });
      }
    }

    const messagesResult = await client.query('SELECT * FROM "Messages" ORDER BY timestamp ASC');
    const messages = messagesResult.rows.map((m: any) => ({
      id: m.id,
      senderId: m.senderId,
      receiverId: m.receiverId,
      content: m.content,
      type: m.type,
      timestamp: m.timestamp,
      isRead: m.isRead,
    }));

    const settingsResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['settings']
    );
    const settings = settingsResult.rows.length > 0
      ? parseJsonField(settingsResult.rows[0].ConfigValue, {})
      : {};

    const permissionsResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['permissions']
    );
    const permissions = permissionsResult.rows.length > 0
      ? parseJsonField(permissionsResult.rows[0].ConfigValue, {})
      : {};

    const ignoredResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['ignored_materials']
    );
    const ignored_materials = ignoredResult.rows.length > 0
      ? parseJsonField(ignoredResult.rows[0].ConfigValue, [])
      : [];

    return { orders, users, messages, settings, permissions, ignored_materials };
  } finally {
    client.release();
  }
}

export async function syncAllForUser(userId: string): Promise<{
  orders: any[];
  users: any[];
  messages: any[];
  settings: any;
  permissions: any;
  ignored_materials: any;
}> {
  const client = await getPool();
  try {
    const usersResult = await client.query('SELECT * FROM "Users" ORDER BY username');
    const users = usersResult.rows.map((u: any) => ({
      ...u,
      preferences: parseJsonField(u.preferences, undefined),
    }));

    const rows = await client.query(`
      SELECT
        o.*,
        m.id AS "m_id",
        m."materialCode",
        m.designation,
        m.quantity,
        m."pickedQuantity",
        m.unit,
        m.location,
        m."historyJson",
        m."replenishedQuantity",
        m."replenishmentHistoryJson",
        m."abandonedQuantity",
        m."abandonmentHistoryJson",
        m."shortageStatus",
        m."isShortageResolved",
        m."receivedQuantity",
        m."packageNumber",
        m."isValidated"
      FROM "ManufacturingOrders" o
      LEFT JOIN "Materials" m ON m."orderId" = o.id
      WHERE o."assignedToUserId" = $1
      ORDER BY o."createdAt" DESC, m."materialCode" ASC, m.id ASC
    `, [userId]);

    const orders: any[] = [];
    const byOrder = new Map<string, any>();
    for (const row of rows.rows) {
      const oid = row.id;
      let order = byOrder.get(oid);
      if (!order) {
        order = {
          id: row.id,
          workOrderNumber: row.workOrderNumber,
          productCode: row.productCode,
          targetQuantity: row.targetQuantity,
          status: row.status,
          createdAt: row.createdAt,
          estimatedTimeMinutes: row.estimatedTimeMinutes,
          timer: parseJsonField(row.timerJson, { seconds: 0, status: 'idle' }),
          isBlocked: row.isBlocked,
          assignedToUserId: row.assignedToUserId,
          priority: row.priority,
          launchDate: row.launchDate,
          uap: row.uap,
          materials: [],
        };
        byOrder.set(oid, order);
        orders.push(order);
      }
      if (row.m_id) {
        order.materials.push({
          id: row.m_id,
          materialCode: row.materialCode,
          designation: row.designation,
          quantity: row.quantity,
          pickedQuantity: row.pickedQuantity,
          unit: row.unit,
          location: row.location,
          history: parseJsonField(row.historyJson, []),
          replenishedQuantity: row.replenishedQuantity,
          replenishmentHistory: parseJsonField(row.replenishmentHistoryJson, []),
          abandonedQuantity: row.abandonedQuantity,
          abandonmentHistory: parseJsonField(row.abandonmentHistoryJson, []),
          shortageStatus: row.shortageStatus,
          isShortageResolved: row.isShortageResolved,
          receivedQuantity: row.receivedQuantity,
          packageNumber: row.packageNumber,
          isValidated: row.isValidated,
        });
      }
    }

    const messagesResult = await client.query('SELECT * FROM "Messages" ORDER BY timestamp ASC');
    const messages = messagesResult.rows.map((m: any) => ({
      id: m.id,
      senderId: m.senderId,
      receiverId: m.receiverId,
      content: m.content,
      type: m.type,
      timestamp: m.timestamp,
      isRead: m.isRead,
    }));

    const settingsResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['settings']
    );
    const settings = settingsResult.rows.length > 0
      ? parseJsonField(settingsResult.rows[0].ConfigValue, {})
      : {};

    const permissionsResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['permissions']
    );
    const permissions = permissionsResult.rows.length > 0
      ? parseJsonField(permissionsResult.rows[0].ConfigValue, {})
      : {};

    const ignoredResult = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['ignored_materials']
    );
    const ignored_materials = ignoredResult.rows.length > 0
      ? parseJsonField(ignoredResult.rows[0].ConfigValue, [])
      : [];

    return { orders, users, messages, settings, permissions, ignored_materials };
  } finally {
    client.release();
  }
}

export async function syncAllForUserJson(userId: string): Promise<{
  orders: any[];
  users: any[];
  messages: any[];
  settings: any;
  permissions: any;
  ignored_materials: any;
}> {
  const allOrders = readLocal('orders');
  const filteredOrders = allOrders.filter((o: any) => o.assignedToUserId === userId);
  return {
    orders: filteredOrders,
    users: readLocal('users'),
    messages: readLocal('messages'),
    settings: readLocalObject('settings', {}),
    permissions: readLocalObject('permissions', {}),
    ignored_materials: readLocal('ignored_materials'),
  };
}


export async function upsertOrder(order: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "ManufacturingOrders" (id, "workOrderNumber", "productCode", "targetQuantity", status, "createdAt", "estimatedTimeMinutes", "timerJson", "isBlocked", "assignedToUserId", priority, "launchDate", uap)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (id) DO UPDATE SET
        "workOrderNumber" = EXCLUDED."workOrderNumber",
        "productCode" = EXCLUDED."productCode",
        "targetQuantity" = EXCLUDED."targetQuantity",
        status = EXCLUDED.status,
        "createdAt" = EXCLUDED."createdAt",
        "estimatedTimeMinutes" = EXCLUDED."estimatedTimeMinutes",
        "timerJson" = EXCLUDED."timerJson",
        "isBlocked" = EXCLUDED."isBlocked",
        "assignedToUserId" = EXCLUDED."assignedToUserId",
        priority = EXCLUDED.priority,
        "launchDate" = EXCLUDED."launchDate",
        uap = EXCLUDED.uap
    `, [
      order.id,
      order.workOrderNumber,
      order.productCode,
      order.targetQuantity,
      order.status,
      order.createdAt,
      order.estimatedTimeMinutes,
      JSON.stringify(order.timer || { seconds: 0, status: 'idle' }),
      order.isBlocked ? true : false,
      order.assignedToUserId,
      order.priority,
      order.launchDate,
      order.uap,
    ]);

    // Delete existing materials, re-insert
    await client.query('DELETE FROM "Materials" WHERE "orderId" = $1', [order.id]);

    if (order.materials && order.materials.length > 0) {
      for (const mat of order.materials) {
        // Use ON CONFLICT to handle duplicate material IDs gracefully
        const materialId = mat.id && mat.id.length > 0 ? mat.id : crypto.randomUUID();
        await client.query(`
          INSERT INTO "Materials" (id, "orderId", "materialCode", designation, quantity, "pickedQuantity", unit, location, "historyJson", "replenishedQuantity", "replenishmentHistoryJson", "abandonedQuantity", "abandonmentHistoryJson", "shortageStatus", "isShortageResolved", "receivedQuantity", "packageNumber", "isValidated")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
          ON CONFLICT (id) DO UPDATE SET
            "orderId" = EXCLUDED."orderId",
            "materialCode" = EXCLUDED."materialCode",
            designation = EXCLUDED.designation,
            quantity = EXCLUDED.quantity,
            "pickedQuantity" = EXCLUDED."pickedQuantity",
            unit = EXCLUDED.unit,
            location = EXCLUDED.location,
            "historyJson" = EXCLUDED."historyJson",
            "replenishedQuantity" = EXCLUDED."replenishedQuantity",
            "replenishmentHistoryJson" = EXCLUDED."replenishmentHistoryJson",
            "abandonedQuantity" = EXCLUDED."abandonedQuantity",
            "abandonmentHistoryJson" = EXCLUDED."abandonmentHistoryJson",
            "shortageStatus" = EXCLUDED."shortageStatus",
            "isShortageResolved" = EXCLUDED."isShortageResolved",
            "receivedQuantity" = EXCLUDED."receivedQuantity",
            "packageNumber" = EXCLUDED."packageNumber",
            "isValidated" = EXCLUDED."isValidated"
        `, [
          materialId,
          order.id,
          mat.materialCode,
          mat.designation,
          mat.quantity,
          mat.pickedQuantity || 0,
          mat.unit,
          mat.location,
          JSON.stringify(mat.history || []),
          mat.replenishedQuantity || 0,
          JSON.stringify(mat.replenishmentHistory || []),
          mat.abandonedQuantity || 0,
          JSON.stringify(mat.abandonmentHistory || []),
          mat.shortageStatus || null,
          mat.isShortageResolved ? true : false,
          mat.receivedQuantity || 0,
          mat.packageNumber || null,
          mat.isValidated ? true : false,
        ]);
      }
    }
  } finally {
    client.release();
  }
}

export async function upsertUser(user: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "Users" (id, username, password, role, "fullName", preferences)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        password = EXCLUDED.password,
        role = EXCLUDED.role,
        "fullName" = EXCLUDED."fullName",
        preferences = EXCLUDED.preferences
    `, [
      user.id,
      user.username,
      user.password,
      user.role,
      user.fullName,
      user.preferences ? JSON.stringify(user.preferences) : null,
    ]);
  } finally {
    client.release();
  }
}

export async function deleteUser(id: string): Promise<void> {
  const client = await getPool();
  try {
    await client.query('DELETE FROM "Users" WHERE id = $1', [id]);
  } finally {
    client.release();
  }
}

export async function deleteOrder(id: string): Promise<void> {
  const client = await getPool();
  try {
    // CASCADE should handle Materials, but explicit delete for safety
    await client.query('DELETE FROM "Materials" WHERE "orderId" = $1', [id]);
    await client.query('DELETE FROM "ManufacturingOrders" WHERE id = $1', [id]);
  } finally {
    client.release();
  }
}

export async function addMessage(msg: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "Messages" (id, "senderId", "receiverId", content, type, timestamp, "isRead")
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `, [
      msg.id,
      msg.senderId,
      msg.receiverId,
      msg.content,
      msg.type || 'text',
      msg.timestamp,
      msg.isRead ? true : false,
    ]);
  } finally {
    client.release();
  }
}

export async function markMessagesRead(senderId: string, receiverId: string): Promise<void> {
  const client = await getPool();
  try {
    await client.query(
      'UPDATE "Messages" SET "isRead" = true WHERE "senderId" = $1 AND "receiverId" = $2',
      [senderId, receiverId]
    );
  } finally {
    client.release();
  }
}

export async function saveSettings(data: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "AppConfig" ("ConfigKey", "ConfigValue")
      VALUES ('settings', $1)
      ON CONFLICT ("ConfigKey") DO UPDATE SET "ConfigValue" = EXCLUDED."ConfigValue"
    `, [JSON.stringify(data)]);
  } finally {
    client.release();
  }
}

export async function savePermissions(data: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "AppConfig" ("ConfigKey", "ConfigValue")
      VALUES ('permissions', $1)
      ON CONFLICT ("ConfigKey") DO UPDATE SET "ConfigValue" = EXCLUDED."ConfigValue"
    `, [JSON.stringify(data)]);
  } finally {
    client.release();
  }
}

export async function getIgnoredMaterials(): Promise<any[]> {
  const client = await getPool();
  try {
    const result = await client.query(
      'SELECT "ConfigValue" FROM "AppConfig" WHERE "ConfigKey" = $1',
      ['ignored_materials']
    );
    return result.rows.length > 0
      ? parseJsonField(result.rows[0].ConfigValue, [])
      : [];
  } finally {
    client.release();
  }
}

export async function saveIgnoredMaterials(data: any): Promise<void> {
  const client = await getPool();
  try {
    await client.query(`
      INSERT INTO "AppConfig" ("ConfigKey", "ConfigValue")
      VALUES ('ignored_materials', $1)
      ON CONFLICT ("ConfigKey") DO UPDATE SET "ConfigValue" = EXCLUDED."ConfigValue"
    `, [JSON.stringify(data)]);
  } finally {
    client.release();
  }
}

export async function seedAdminUser(): Promise<void> {
  const client = await getPool();
  try {
    const result = await client.query('SELECT COUNT(*) AS cnt FROM "Users"');
    if (parseInt(result.rows[0].cnt) === 0) {
      await client.query(`
        INSERT INTO "Users" (id, username, password, role, "fullName")
        VALUES ($1, $2, $3, $4, $5)
      `, [
        '00000000-0000-0000-0000-000000000001',
        'admin',
        '147852',
        'admin',
        'Administrateur',
      ]);
      console.log('👤 Utilisateur admin créé par défaut');
    }
  } finally {
    client.release();
  }
}


