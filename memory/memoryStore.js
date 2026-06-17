const { getMarkdownObject, putMarkdownObject, deleteMarkdownObject, listMarkdownObjects } = require('../knowledge/r2Client');
const { upsertVectorMemory, deleteVectorMemoryByTitle, deleteVectorMemoryByKeyword } = require('./vectorMemoryStore');

const FILE_MAP = {
  person: '/memory/people.md',
  situation: '/memory/situations.md',
  timeline: '/memory/timeline.md',
  preference: '/memory/preferences.md',
  project: '/memory/projects.md',
  open_thread: '/memory/open_threads.md',
  private_note: '/memory/private_notes.md',
};

const DEFAULT_HEADERS = {
  person: '# People\n\nPeople the user has mentioned.\n\n',
  situation: '# Situations\n\nOngoing situations and circumstances.\n\n',
  timeline: '# Timeline\n\nImportant past events in chronological order.\n\n',
  preference: '# Preferences\n\nUser preferences and style choices.\n\n',
  project: '# Projects\n\nUser projects.\n\n',
  open_thread: '# Open Threads\n\nUnresolved topics to return to.\n\n',
  private_note: '# Private Notes\n\nSensitive personal memories saved only on explicit request.\n\n',
};

function formatCardBlock(memory, now) {
  const typeLabel = memory.type.charAt(0).toUpperCase() + memory.type.slice(1);
  return `## ${typeLabel}: ${memory.title}

- Type: ${memory.type}
- Summary: ${memory.summary}
- Sensitivity: ${memory.sensitivity || 'normal'}
- Source: ${memory.source || 'user'}
- Created: ${memory.created || now}
- Updated: ${now}
- Tags: ${(memory.tags || []).join(', ')}`;
}

function formatMemoryCard(memory) {
  const now = new Date().toISOString();
  return `\n---\n\n${formatCardBlock(memory, now)}\n`;
}

function getFileKey(type) {
  return FILE_MAP[type] || null;
}

async function readOrInitFile(key, defaultContent) {
  try {
    const obj = await getMarkdownObject(key);
    return obj.content;
  } catch (_) {
    return defaultContent || '# Memories\n\n';
  }
}

function splitBlocks(content) {
  const parts = content.split(/\n---\n/);
  return { header: parts[0], blocks: parts.slice(1) };
}

function parseCardFromBlock(block) {
  const titleMatch = block.match(/^##\s+(.+?):\s+(.+)/m);
  if (!titleMatch) return null;
  const summaryMatch = block.match(/- Summary:\s*(.+)/);
  const tagsMatch = block.match(/- Tags:\s*(.+)/);
  const sensitivityMatch = block.match(/- Sensitivity:\s*(.+)/);
  const sourceMatch = block.match(/- Source:\s*(.+)/);
  const createdMatch = block.match(/- Created:\s*(.+)/);
  const updatedMatch = block.match(/- Updated:\s*(.+)/);
  return {
    type: titleMatch[1].toLowerCase().replace(/ /g, '_'),
    title: titleMatch[2].trim(),
    summary: summaryMatch ? summaryMatch[1].trim() : '',
    tags: tagsMatch ? tagsMatch[1].split(',').map((t) => t.trim()) : [],
    sensitivity: sensitivityMatch ? sensitivityMatch[1].trim() : 'normal',
    source: sourceMatch ? sourceMatch[1].trim() : 'unknown',
    created: createdMatch ? createdMatch[1].trim() : '',
    updated: updatedMatch ? updatedMatch[1].trim() : '',
  };
}

async function appendMemory(memory) {
  const key = getFileKey(memory.type);
  if (!key) throw new Error(`Unknown memory type: ${memory.type}`);

  if (!memory.created) memory.created = new Date().toISOString();
  const now = new Date().toISOString();
  memory.updated = now;
  if (!memory.id) memory.id = 'mem_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);

  const existing = await readOrInitFile(key, DEFAULT_HEADERS[memory.type]);
  const { header, blocks } = splitBlocks(existing);

  let found = false;
  const newBlocks = [];

  for (const block of blocks) {
    const card = parseCardFromBlock(block);
    if (card && card.title.toLowerCase() === memory.title.toLowerCase() && card.type === memory.type) {
      newBlocks.push(formatCardBlock(memory, now));
      found = true;
    } else {
      newBlocks.push(block.trim());
    }
  }

  if (!found) {
    newBlocks.push(formatCardBlock(memory, now));
  }

  const newContent = [header, ...newBlocks].join('\n---\n');
  await putMarkdownObject(key, newContent);
  await upsertVectorMemory(memory);

  return {
    type: memory.type,
    title: memory.title,
    summary: memory.summary,
    action: found ? 'updated' : 'saved',
  };
}

async function deleteMemoryByTitle(title) {
  for (const [type, key] of Object.entries(FILE_MAP)) {
    try {
      const existing = await getMarkdownObject(key);
      const { header, blocks } = splitBlocks(existing.content);
      const newBlocks = [];
      let deleted = false;

      for (const block of blocks) {
        const card = parseCardFromBlock(block);
        if (card && card.title.toLowerCase() === title.toLowerCase()) {
          deleted = true;
        } else {
          newBlocks.push(block.trim());
        }
      }

      if (deleted) {
        const newContent = [header, ...newBlocks].join('\n---\n');
        await putMarkdownObject(key, newContent);
        await deleteVectorMemoryByTitle(title);
        return { success: true, type, title };
      }
    } catch (_) {}
  }
  return { success: false, reason: 'not found' };
}

async function deleteMemoryByKeyword(keyword) {
  const kw = keyword.toLowerCase();
  const deleted = [];

  for (const [type, key] of Object.entries(FILE_MAP)) {
    try {
      const existing = await getMarkdownObject(key);
      const { header, blocks } = splitBlocks(existing.content);
      const newBlocks = [];
      let changed = false;

      for (const block of blocks) {
        const card = parseCardFromBlock(block);
        if (card && (card.title.toLowerCase().includes(kw) || card.summary.toLowerCase().includes(kw))) {
          deleted.push({ type, title: card.title, summary: card.summary });
          changed = true;
        } else {
          newBlocks.push(block.trim());
        }
      }

      if (changed) {
        const newContent = [header, ...newBlocks].join('\n---\n');
        await putMarkdownObject(key, newContent);
      }
    } catch (_) {}
  }

  if (deleted.length > 0) {
    await deleteVectorMemoryByKeyword(keyword);
  }

  return deleted;
}

async function getMemoryFileByType(type) {
  const key = getFileKey(type);
  if (!key) return null;
  try {
    return await getMarkdownObject(key);
  } catch (_) {
    return null;
  }
}

async function listAllMemoryFiles() {
  try {
    const allKeys = await listMarkdownObjects('/memory/');
    return allKeys.filter((k) => k.replace(/^\/+/, '').startsWith('memory/') && k.endsWith('.md'));
  } catch (_) {
    return [];
  }
}

async function parseMemoryCards(content) {
  const { blocks } = splitBlocks(content);
  const cards = [];
  for (const block of blocks) {
    const card = parseCardFromBlock(block);
    if (card) cards.push(card);
  }
  return cards;
}

async function searchMemoryText(query) {
  const q = query.toLowerCase();
  const results = [];

  for (const key of Object.values(FILE_MAP)) {
    try {
      const obj = await getMarkdownObject(key);
      const cards = await parseMemoryCards(obj.content);
      for (const card of cards) {
        if (
          card.title.toLowerCase().includes(q) ||
          card.summary.toLowerCase().includes(q) ||
          (card.tags || []).some((t) => t.toLowerCase().includes(q))
        ) {
          results.push(card);
        }
      }
    } catch (_) {}
  }

  return results;
}

async function getRecentMemories(limit = 10) {
  const all = [];
  for (const key of Object.values(FILE_MAP)) {
    try {
      const obj = await getMarkdownObject(key);
      const cards = await parseMemoryCards(obj.content);
      all.push(...cards);
    } catch (_) {}
  }
  all.sort((a, b) => new Date(b.updated || 0) - new Date(a.updated || 0));
  return all.slice(0, limit);
}

module.exports = {
  appendMemory,
  deleteMemoryByTitle,
  deleteMemoryByKeyword,
  getMemoryFileByType,
  listAllMemoryFiles,
  parseMemoryCards,
  searchMemoryText,
  getRecentMemories,
  FILE_MAP,
};
