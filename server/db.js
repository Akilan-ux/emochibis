import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'emochibis.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    character_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS telemetry_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    character_id TEXT NOT NULL,
    primary_emotion TEXT,
    conflict_domain TEXT,
    unmet_need TEXT,
    signal_note TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = storedHash.split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function createSessionToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  return token;
}

// Seed Demo User "Aki" with realistic past conversation context
function seedDemoUser() {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('aki@emochibis.demo');
  if (existing) return;

  const res = db
    .prepare('INSERT INTO users (name, email, password_hash, is_demo) VALUES (?, ?, ?, 1)')
    .run('Aki', 'aki@emochibis.demo', hashPassword('demo1234'));

  const akiId = res.lastInsertRowid;

  const insertMsg = db.prepare(
    'INSERT INTO conversations (user_id, character_id, role, content) VALUES (?, ?, ?, ?)'
  );
  insertMsg.run(
    akiId,
    'droplet',
    'user',
    'I felt really drained after my group project meeting yesterday because nobody listened to my ideas.'
  );
  insertMsg.run(
    akiId,
    'droplet',
    'assistant',
    'That sounds genuinely exhausting, Aki—putting energy into a group and feeling invisible stings. You deserved to be heard.'
  );
  insertMsg.run(
    akiId,
    'jitters',
    'user',
    'I also have two big deadlines coming up this Friday and my sleep schedule is a mess.'
  );
  insertMsg.run(
    akiId,
    'jitters',
    'assistant',
    'Let us split Friday into two small milestones so your brain can rest tonight, Aki.'
  );

  db.prepare(
    'INSERT INTO telemetry_logs (user_id, character_id, primary_emotion, conflict_domain, unmet_need, signal_note) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    akiId,
    'droplet',
    'exhaustion',
    'workplace',
    'being heard',
    'Aki felt overlooked in a group project and needed validation.'
  );
}

seedDemoUser();

export function registerUser(name, email, password) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existing) {
    throw new Error('An account with this email already exists.');
  }
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, is_demo) VALUES (?, ?, ?, 0)')
    .run(cleanName, cleanEmail, hashPassword(password));
  const userId = result.lastInsertRowid;
  const token = createSessionToken(userId);
  return {
    token,
    user: { id: Number(userId), name: cleanName, email: cleanEmail, isDemo: false },
  };
}

export function loginUser(email, password) {
  const cleanEmail = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT id, name, email, password_hash, is_demo FROM users WHERE email = ?')
    .get(cleanEmail);
  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new Error('Invalid email or password.');
  }
  const token = createSessionToken(row.id);
  return {
    token,
    user: {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      isDemo: Boolean(row.is_demo),
    },
  };
}

export function loginDemoAki() {
  const row = db
    .prepare('SELECT id, name, email, is_demo FROM users WHERE email = ?')
    .get('aki@emochibis.demo');
  if (!row) {
    seedDemoUser();
    return loginDemoAki();
  }
  const token = createSessionToken(row.id);
  return {
    token,
    user: {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      isDemo: true,
    },
  };
}

export function getUserByToken(token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.is_demo
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    isDemo: Boolean(row.is_demo),
  };
}

export function logoutToken(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function saveMessage(userId, characterId, role, content) {
  if (!userId || !content?.trim()) return;
  db.prepare(
    'INSERT INTO conversations (user_id, character_id, role, content) VALUES (?, ?, ?, ?)'
  ).run(userId, characterId, role, content.trim());
}

export function saveTelemetry(userId, characterId, telemetry) {
  if (!userId || !telemetry) return;
  db.prepare(
    'INSERT INTO telemetry_logs (user_id, character_id, primary_emotion, conflict_domain, unmet_need, signal_note) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    userId,
    characterId,
    telemetry.primary_emotion || '',
    telemetry.conflict_domain || '',
    telemetry.unmet_need || '',
    telemetry.signal_note || ''
  );
}

export function getUserHistory(userId, characterId = null, limit = 20) {
  if (!userId) return [];
  if (characterId) {
    const rows = db
      .prepare(
        `SELECT id, character_id, role, content, created_at
         FROM conversations
         WHERE user_id = ? AND character_id = ?
         ORDER BY id DESC LIMIT ?`
      )
      .all(userId, characterId, limit);
    return rows.reverse();
  }
  const rows = db
    .prepare(
      `SELECT id, character_id, role, content, created_at
       FROM conversations
       WHERE user_id = ?
       ORDER BY id DESC LIMIT ?`
    )
    .all(userId, limit);
  return rows.reverse();
}

export function getMemoryContext(userId, userName) {
  if (!userId) return '';
  const recentMsgs = db
    .prepare(
      `SELECT character_id, role, content
       FROM conversations
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 8`
    )
    .all(userId)
    .reverse();

  const recentTelemetry = db
    .prepare(
      `SELECT primary_emotion, conflict_domain, unmet_need
       FROM telemetry_logs
       WHERE user_id = ?
       ORDER BY id DESC LIMIT 3`
    )
    .all(userId);

  if (recentMsgs.length === 0) return '';

  const lines = recentMsgs.map(
    (m) => `- [${m.character_id}] ${m.role === 'user' ? userName : 'Companion'}: ${m.content}`
  );
  const themes = recentTelemetry
    .map((t) => `${t.primary_emotion} (${t.conflict_domain}, need: ${t.unmet_need})`)
    .join('; ');

  return `\n\nMEMORY OF PREVIOUS CONVERSATIONS WITH ${userName.toUpperCase()}:\n${lines.join('\n')}${
    themes ? `\nRecent emotional themes: ${themes}` : ''
  }\nUse this memory naturally when relevant so ${userName} feels remembered and understood.`;
}
