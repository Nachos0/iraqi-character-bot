import * as SQLite from 'expo-sqlite';
import { ChatMessage, Memory, MemoryDraft } from '../types';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDb() {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync('iraqi_local.db');
  return dbPromise;
}

export async function initDatabase() {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS memories (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '',
      importance INTEGER NOT NULL DEFAULT 5,
      pinned INTEGER NOT NULL DEFAULT 0,
      private INTEGER NOT NULL DEFAULT 0,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL,
      lastUsedAt INTEGER
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS memory_fts USING fts5(
      id UNINDEXED,
      title,
      summary,
      tags
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS model_metadata (
      id TEXT PRIMARY KEY NOT NULL,
      displayName TEXT NOT NULL,
      version TEXT NOT NULL,
      installedAt INTEGER NOT NULL,
      modelPath TEXT NOT NULL,
      checksum TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
  `);
}

function id(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function addMemory(draft: MemoryDraft) {
  const db = await getDb();
  const now = Date.now();
  const memory: Memory = {
    ...draft,
    id: id('mem'),
    createdAt: now,
    updatedAt: now,
    lastUsedAt: null,
  };

  await db.runAsync(
    `INSERT INTO memories (id, type, title, summary, tags, importance, pinned, private, createdAt, updatedAt, lastUsedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      memory.id,
      memory.type,
      memory.title,
      memory.summary,
      memory.tags,
      memory.importance,
      memory.pinned ? 1 : 0,
      memory.private ? 1 : 0,
      memory.createdAt,
      memory.updatedAt,
      memory.lastUsedAt,
    ],
  );
  await db.runAsync('INSERT INTO memory_fts (id, title, summary, tags) VALUES (?, ?, ?, ?)', [
    memory.id,
    memory.title,
    memory.summary,
    memory.tags,
  ]);
  return memory;
}

export async function updateMemory(memory: Memory) {
  const db = await getDb();
  const updated = { ...memory, updatedAt: Date.now() };
  await db.runAsync(
    `UPDATE memories
     SET type = ?, title = ?, summary = ?, tags = ?, importance = ?, pinned = ?, private = ?, updatedAt = ?
     WHERE id = ?`,
    [
      updated.type,
      updated.title,
      updated.summary,
      updated.tags,
      updated.importance,
      updated.pinned ? 1 : 0,
      updated.private ? 1 : 0,
      updated.updatedAt,
      updated.id,
    ],
  );
  await db.runAsync('DELETE FROM memory_fts WHERE id = ?', [updated.id]);
  await db.runAsync('INSERT INTO memory_fts (id, title, summary, tags) VALUES (?, ?, ?, ?)', [
    updated.id,
    updated.title,
    updated.summary,
    updated.tags,
  ]);
  return updated;
}

export async function deleteMemory(memoryId: string) {
  const db = await getDb();
  await db.runAsync('DELETE FROM memory_fts WHERE id = ?', [memoryId]);
  await db.runAsync('DELETE FROM memories WHERE id = ?', [memoryId]);
}

export async function listMemories(type?: string) {
  const db = await getDb();
  const rows = type
    ? await db.getAllAsync<MemoryRow>('SELECT * FROM memories WHERE type = ? ORDER BY pinned DESC, importance DESC, updatedAt DESC', [type])
    : await db.getAllAsync<MemoryRow>('SELECT * FROM memories ORDER BY pinned DESC, importance DESC, updatedAt DESC');
  return rows.map(rowToMemory);
}

export async function getCoreMemories() {
  const db = await getDb();
  const rows = await db.getAllAsync<MemoryRow>(
    `SELECT * FROM memories
     WHERE type = 'core' OR pinned = 1 OR tags LIKE '%user%' OR tags LIKE '%name%'
     ORDER BY pinned DESC, importance DESC, updatedAt DESC
     LIMIT 8`,
  );
  return rows.map(rowToMemory);
}

export async function searchMemories(query: string, limit = 8) {
  const db = await getDb();
  const clean = query.trim();
  if (!clean) return [];

  const rows = await db.getAllAsync<MemoryRow>(
    `SELECT m.*
     FROM memory_fts f
     JOIN memories m ON m.id = f.id
     WHERE memory_fts MATCH ?
     ORDER BY m.pinned DESC, m.importance DESC, m.updatedAt DESC
     LIMIT ?`,
    [clean.replace(/['"]/g, ' '), limit],
  );
  return rows.map(rowToMemory);
}

export async function addMessage(role: ChatMessage['role'], content: string) {
  const db = await getDb();
  const message: ChatMessage = {
    id: id('msg'),
    role,
    content,
    createdAt: Date.now(),
  };
  await db.runAsync('INSERT INTO messages (id, role, content, createdAt) VALUES (?, ?, ?, ?)', [
    message.id,
    message.role,
    message.content,
    message.createdAt,
  ]);
  return message;
}

export async function listRecentMessages(limit = 20) {
  const db = await getDb();
  const rows = await db.getAllAsync<ChatMessage>(
    'SELECT * FROM messages ORDER BY createdAt DESC LIMIT ?',
    [limit],
  );
  return rows.reverse();
}

export async function getSetting(key: string, fallback = '') {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM settings WHERE key = ?', [key]);
  return row?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}

type MemoryRow = Omit<Memory, 'pinned' | 'private'> & {
  pinned: number;
  private: number;
};

function rowToMemory(row: MemoryRow): Memory {
  return {
    ...row,
    pinned: row.pinned === 1,
    private: row.private === 1,
  };
}
