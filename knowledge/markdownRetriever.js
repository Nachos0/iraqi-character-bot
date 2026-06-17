const { chunkMarkdownDoc } = require('./markdownChunker');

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
  const normalized = normalizeText(text);
  return normalized.split(/\s+/).filter(Boolean);
}

const KEYWORD_BOOSTS = {
  phrase_bank: 2.5,
  rough_slang: 2.0,
  examples: 1.5,
  rules: 1.2,
  core: 1.0,
  learning_examples: 1.3,
  learned_words: 2.0,
};

const BUSINESS_WORDS = ['مشروع', 'business', 'startup', 'شركة', 'ريادة', 'مبيعات', 'سوق', 'profit', 'ربح', 'استثمار', 'fund', 'funding', 'تمويل', 'عملاء', 'customers'];
const CODE_WORDS = ['api', 'database', 'code', 'برمجة', 'برنامج', 'software', 'app', 'تطبيق', 'developer', 'مطور', 'server', 'سيرفر', 'frontend', 'backend', 'function', 'variable'];

function extractUserMessageFromChunk(content) {
  const match = content.match(/### User Message\s*\n(.+)/);
  return match ? match[1].trim() : '';
}

function scoreChunk(userMessage, chunk, mode, strength) {
  const userTokens = tokenize(userMessage);
  const chunkTokens = tokenize(chunk.content);
  const headingTokens = tokenize(chunk.heading || '');

  if (userTokens.length === 0 || chunkTokens.length === 0) return 0;

  const overlap = userTokens.filter((t) => chunkTokens.includes(t)).length;
  const headingOverlap = userTokens.filter((t) => headingTokens.includes(t)).length;

  let score = overlap / Math.max(userTokens.length, 1);
  score += headingOverlap * 0.3;

  const key = chunk.key || '';
  for (const [kw, boost] of Object.entries(KEYWORD_BOOSTS)) {
    if (key.includes(kw)) score *= boost;
  }

  if (mode === 'rough' && (key.includes('rough_slang') || key.includes('rough_mode'))) {
    score *= 1.8;
  }
  if (mode === 'formal' && key.includes('formal_mode')) {
    score *= 1.8;
  }

  const userWords = userMessage.toLowerCase().split(/\s+/);
  if (BUSINESS_WORDS.some((w) => userWords.includes(w)) && key.includes('business_examples')) {
    score *= 1.6;
  }
  if (CODE_WORDS.some((w) => userWords.includes(w)) && key.includes('programming_examples')) {
    score *= 1.6;
  }

  if (parseInt(strength, 10) >= 4 && key.includes('rough_slang')) {
    score *= 1.4;
  }

  if (key.includes('learning_examples')) {
    const correctionUserMsg = extractUserMessageFromChunk(chunk.content);
    if (correctionUserMsg) {
      const correctionTokens = tokenize(correctionUserMsg);
      const correctionOverlap = userTokens.filter((t) => correctionTokens.includes(t)).length;
      const correctionRatio = correctionOverlap / Math.max(correctionTokens.length, 1);
      if (correctionRatio > 0.3) {
        score *= 2.5;
      } else if (correctionOverlap > 0) {
        score *= 1.4;
      }
    }
  }

  return score;
}

function getRelevantMarkdownChunks(userMessage, options = {}) {
  const { docs = [], mode = 'original', strength = 3, maxChunks = 7 } = options;

  if (!docs.length) return [];

  const allChunks = [];
  for (const doc of docs) {
    const chunks = chunkMarkdownDoc(doc);
    allChunks.push(...chunks);
  }

  const scored = allChunks.map((chunk) => ({
    ...chunk,
    score: scoreChunk(userMessage, chunk, mode, strength),
  }));

  scored.sort((a, b) => b.score - a.score);

  const minScore = 0.05;
  return scored.filter((c) => c.score >= minScore).slice(0, maxChunks);
}

module.exports = { normalizeText, tokenize, scoreChunk, getRelevantMarkdownChunks };
