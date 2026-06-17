const { listMarkdownObjects, getMarkdownObject } = require('../knowledge/r2Client');
const { parseMemoryCards } = require('./memoryStore');
const { searchVectorMemories } = require('./vectorMemoryStore');

const TYPE_BOOST = {
  person: 2.5,
  project: 2.0,
  open_thread: 1.8,
  preference: 1.6,
  situation: 1.3,
  timeline: 1.0,
  private_note: 0.4,
};

const MEMORY_FILE_KEYS = [
  '/memory/people.md',
  '/memory/situations.md',
  '/memory/timeline.md',
  '/memory/preferences.md',
  '/memory/projects.md',
  '/memory/open_threads.md',
  '/memory/private_notes.md',
];

let memoryCache = null;
let lastFetch = 0;
const CACHE_TTL = 120_000; /* 2 minutes */

function normalizeText(text) {
  return text
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْ]/g, '')
    .replace(/[^\w\s\u0600-\u06FF]/g, ' ')
    .toLowerCase()
    .trim();
}

function tokenize(text) {
  return normalizeText(text).split(/\s+/).filter(Boolean);
}

async function fetchAllMemoryCards() {
  const now = Date.now();
  if (memoryCache && (now - lastFetch) < CACHE_TTL) {
    return memoryCache;
  }

  const cards = [];
  for (const key of MEMORY_FILE_KEYS) {
    try {
      const obj = await getMarkdownObject(key);
      const parsed = await parseMemoryCards(obj.content);
      cards.push(...parsed);
    } catch (_) {}
  }

  memoryCache = cards;
  lastFetch = now;
  return cards;
}

function invalidateMemoryCache() {
  memoryCache = null;
  lastFetch = 0;
}

async function getRelevantMemories(userMessage, limit = 5) {
  try {
    const [vectorResults, allCards] = await Promise.all([
      searchVectorMemories(userMessage, limit),
      fetchAllMemoryCards(),
    ]);
    if (!allCards.length) return vectorResults;

    const userTokens = tokenize(userMessage);
    if (!userTokens.length) return allCards.slice(0, limit);

    const scored = allCards.map((card) => {
      const cardTokens = tokenize(card.summary + ' ' + card.title + ' ' + (card.tags || []).join(' '));
      const overlap = userTokens.filter((t) => cardTokens.includes(t)).length;
      let score = overlap / Math.max(userTokens.length, 1);
      const boost = TYPE_BOOST[card.type] || 1.0;
      score *= boost;
      return { ...card, score };
    });

    scored.sort((a, b) => b.score - a.score);
    const minScore = 0.05;
    let results = scored.filter((c) => c.score >= minScore).slice(0, limit);

    /* Always include the user's own name if saved, so greetings/new chats keep identity continuity. */
    const hasPerson = results.some((c) => c.type === 'person');
    if (!hasPerson) {
      const personCards = allCards
        .filter((c) => c.type === 'person')
        .sort((a, b) => new Date(b.updated || 0) - new Date(a.updated || 0));
      const userNameCard = personCards.find((c) => {
        const tags = c.tags || [];
        return tags.includes('user') || tags.includes('name') || /user'?s name is/i.test(c.summary || '');
      });
      const fallbackPerson = userNameCard || personCards[0];
      if (fallbackPerson) {
        const latest = fallbackPerson;
        latest.score = 1.0;
        results = [latest, ...results].slice(0, limit);
      }
    }

    const seen = new Set();
    return [...vectorResults, ...results]
      .filter((mem) => {
        const key = `${mem.type}:${mem.title}`.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, limit);
  } catch (err) {
    console.warn('Memory retrieval error:', err.message);
    return [];
  }
}

async function getCoreUserMemories(limit = 4) {
  try {
    const allCards = await fetchAllMemoryCards();
    if (!allCards.length) return [];

    const core = allCards
      .filter((card) => {
        const tags = card.tags || [];
        return (
          (card.type === 'person' && (tags.includes('user') || tags.includes('name'))) ||
          (card.type === 'preference' && tags.includes('user'))
        );
      })
      .sort((a, b) => new Date(b.updated || 0) - new Date(a.updated || 0));

    return core.slice(0, limit);
  } catch (err) {
    console.warn('Core memory retrieval error:', err.message);
    return [];
  }
}

module.exports = { getRelevantMemories, getCoreUserMemories, invalidateMemoryCache };
