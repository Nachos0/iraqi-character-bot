const fs = require('fs/promises');
const path = require('path');

const VECTOR_DB_PATH = process.env.VECTOR_MEMORY_PATH || path.join(__dirname, 'vector-memory.json');
const EMBEDDING_MODEL = process.env.EMBEDDING_MODEL || 'gemini-embedding-001';
const EMBEDDING_DIMENSIONS = Number(process.env.EMBEDDING_DIMENSIONS || 768);
const VECTOR_MEMORY_ENABLED = process.env.ENABLE_VECTOR_MEMORY !== 'false';
const LONG_TERM_ONLY = process.env.VECTOR_MEMORY_LONG_TERM_ONLY !== 'false';

let vectorCache = null;

function memoryKey(memory) {
  return `${memory.type}:${memory.title}`.toLowerCase();
}

function memoryText(memory) {
  return [
    `Type: ${memory.type}`,
    `Title: ${memory.title}`,
    `Summary: ${memory.summary}`,
    `Tags: ${(memory.tags || []).join(', ')}`,
  ].join('\n');
}

function shouldStoreLongTermVector(memory) {
  if (!memory || !memory.type || !memory.title || !memory.summary) return false;
  if (memory.type === 'private_note') return false;
  if (memory.sensitivity === 'sensitive' && memory.longTerm !== true) return false;
  if (memory.longTerm === false) return false;
  if (!LONG_TERM_ONLY) return true;

  const tags = (memory.tags || []).map((tag) => String(tag).toLowerCase());
  if (memory.longTerm === true) return true;
  if (['person', 'preference', 'project'].includes(memory.type)) return true;
  if (tags.some((tag) => ['name', 'user', 'relationship', 'preference', 'project', 'long_term', 'important'].includes(tag))) return true;
  if (memory.type === 'timeline' && tags.some((tag) => ['milestone', 'important', 'life_event'].includes(tag))) return true;
  if (memory.type === 'situation' && tags.some((tag) => ['ongoing', 'recurring', 'important'].includes(tag))) return true;
  return false;
}

function cosineSimilarity(a, b) {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function readVectorDb() {
  if (vectorCache) return vectorCache;
  try {
    const raw = await fs.readFile(VECTOR_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    vectorCache = {
      version: parsed.version || 1,
      model: parsed.model || EMBEDDING_MODEL,
      dimensions: parsed.dimensions || EMBEDDING_DIMENSIONS,
      items: Array.isArray(parsed.items) ? parsed.items : [],
    };
  } catch (_) {
    vectorCache = {
      version: 1,
      model: EMBEDDING_MODEL,
      dimensions: EMBEDDING_DIMENSIONS,
      items: [],
    };
  }
  return vectorCache;
}

async function writeVectorDb(db) {
  await fs.mkdir(path.dirname(VECTOR_DB_PATH), { recursive: true });
  await fs.writeFile(VECTOR_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  vectorCache = db;
}

async function embedText(text, taskType = 'RETRIEVAL_DOCUMENT') {
  if (!VECTOR_MEMORY_ENABLED || !process.env.GOOGLE_API_KEY) return null;

  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GOOGLE_API_KEY,
    },
    body: JSON.stringify({
      content: { parts: [{ text }] },
      taskType,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    }),
  });

  if (!response.ok) {
    const error = new Error(`Google embedding API error ${response.status}`);
    error.status = response.status;
    try {
      error.body = await response.text();
    } catch (_) {}
    throw error;
  }

  const data = await response.json();
  return data?.embedding?.values || null;
}

async function upsertVectorMemory(memory) {
  try {
    if (!shouldStoreLongTermVector(memory)) {
      return { enabled: true, action: 'skipped', reason: 'not_long_term' };
    }

    const embedding = await embedText(memoryText(memory));
    if (!embedding) return { enabled: false };

    const db = await readVectorDb();
    if (db.model !== EMBEDDING_MODEL || db.dimensions !== EMBEDDING_DIMENSIONS) {
      db.model = EMBEDDING_MODEL;
      db.dimensions = EMBEDDING_DIMENSIONS;
      db.items = [];
    }

    const item = {
      id: memory.id || memoryKey(memory),
      key: memoryKey(memory),
      type: memory.type,
      title: memory.title,
      summary: memory.summary,
      tags: memory.tags || [],
      sensitivity: memory.sensitivity || 'normal',
      source: memory.source || 'user',
      created: memory.created || new Date().toISOString(),
      updated: memory.updated || new Date().toISOString(),
      longTerm: true,
      text: memoryText(memory),
      embedding,
    };

    const idx = db.items.findIndex((existing) => existing.key === item.key);
    if (idx >= 0) db.items[idx] = item;
    else db.items.push(item);

    await writeVectorDb(db);
    return { enabled: true, action: idx >= 0 ? 'updated' : 'saved' };
  } catch (err) {
    console.warn('Vector memory upsert error:', err.message);
    return { enabled: true, error: err.message };
  }
}

async function deleteVectorMemoryByTitle(title) {
  const db = await readVectorDb();
  const before = db.items.length;
  db.items = db.items.filter((item) => item.title.toLowerCase() !== title.toLowerCase());
  if (db.items.length !== before) await writeVectorDb(db);
  return before - db.items.length;
}

async function deleteVectorMemoryByKeyword(keyword) {
  const kw = String(keyword || '').toLowerCase();
  if (!kw) return 0;
  const db = await readVectorDb();
  const before = db.items.length;
  db.items = db.items.filter((item) => {
    const haystack = `${item.title} ${item.summary} ${(item.tags || []).join(' ')}`.toLowerCase();
    return !haystack.includes(kw);
  });
  if (db.items.length !== before) await writeVectorDb(db);
  return before - db.items.length;
}

async function searchVectorMemories(query, limit = 5) {
  try {
    const db = await readVectorDb();
    if (!db.items.length) return [];

    const embedding = await embedText(query, 'RETRIEVAL_QUERY');
    if (!embedding) return [];

    return db.items
      .map((item) => ({
        ...item,
        score: cosineSimilarity(embedding, item.embedding),
      }))
      .filter((item) => item.score >= 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ embedding: _embedding, text: _text, ...item }) => item);
  } catch (err) {
    console.warn('Vector memory search error:', err.message);
    return [];
  }
}

async function getVectorStats() {
  const db = await readVectorDb();
  return {
    enabled: VECTOR_MEMORY_ENABLED && Boolean(process.env.GOOGLE_API_KEY),
    model: db.model,
    dimensions: db.dimensions,
    count: db.items.length,
    path: VECTOR_DB_PATH,
  };
}

module.exports = {
  upsertVectorMemory,
  deleteVectorMemoryByTitle,
  deleteVectorMemoryByKeyword,
  searchVectorMemories,
  getVectorStats,
  shouldStoreLongTermVector,
};
