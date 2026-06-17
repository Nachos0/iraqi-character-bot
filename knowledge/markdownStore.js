const { listMarkdownObjects, getMarkdownObject } = require('./r2Client');

let cache = [];
let lastRefresh = null;
let refreshTimer = null;

const DEFAULT_TTL_SECONDS = 300;
const MD_EXT = '.md';

function tagsFromKey(key) {
  const parts = key.replace(/^\//, '').split('/');
  parts.pop();
  return parts;
}

async function refreshMarkdownCache() {
  const ttl = parseInt(process.env.R2_CACHE_TTL_SECONDS, 10) || DEFAULT_TTL_SECONDS;

  try {
    const allKeys = await listMarkdownObjects('');
    const mdKeys = allKeys.filter((k) => k.endsWith(MD_EXT) || k.endsWith('/index/files.json'));

    const docs = [];
    for (const key of mdKeys) {
      try {
        const obj = await getMarkdownObject(key);
        docs.push({
          key: obj.key,
          content: obj.content,
          updatedAt: obj.updatedAt,
          size: obj.size,
          tags: tagsFromKey(obj.key),
        });
      } catch (err) {
        console.warn(`Failed to fetch ${key}:`, err.message);
      }
    }

    cache = docs;
    lastRefresh = new Date().toISOString();
    console.log(`R2 cache refreshed: ${docs.length} docs`);

    if (refreshTimer) clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refreshMarkdownCache().catch(() => {}), ttl * 1000);
    refreshTimer.unref();

    return docs;
  } catch (err) {
    console.warn('R2 knowledge unavailable, using local personality only.');
    if (cache.length === 0) {
      console.warn('No cached markdown available either.');
    }
    return cache;
  }
}

function getAllMarkdownDocs() {
  return cache;
}

function getMarkdownDocByKey(key) {
  return cache.find((d) => d.key === key) || null;
}

function invalidateMarkdownCache() {
  cache = [];
  lastRefresh = null;
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
}

module.exports = {
  refreshMarkdownCache,
  getAllMarkdownDocs,
  getMarkdownDocByKey,
  invalidateMarkdownCache,
};
