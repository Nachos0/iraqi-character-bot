const ALLOWED_ENGLISH = new Set([
  'api', 'database', 'backend', 'frontend', 'server', 'app', 'mvp',
  'startup', 'saas', 'json', 'javascript', 'node', 'react', 'flutter',
  'bug', 'error', 'code', 'ui', 'ux', 'css', 'html', 'ai', 'api',
  'sdk', 'url', 'http', 'git', 'dev', 'prod', 'localhost', 'debug',
  'token', 'key', 'id', 'js', 'ts', 'npm', 'yarn', 'cli', 'db',
  'damn', 'hell', 'shit', 'bullshit', 'crap', 'fuck', 'fucking',
]);

const DISABLE_CURSE_FILTER = process.env.DISABLE_CURSE_FILTER === 'true' || process.env.REPORT_CURSE_MODE === 'true';

function containsArabic(text) {
  return /[\u0600-\u06FF]/.test(text);
}

function countEnglishWords(text) {
  const words = text.split(/\s+/);
  let count = 0;
  for (const w of words) {
    const clean = w.replace(/[^a-zA-Z]/g, '');
    if (clean.length > 0 && /^[a-zA-Z]/.test(w)) {
      count++;
    }
  }
  return count;
}

function hasRandomEnglishToken(text) {
  const words = text.split(/\s+/);
  for (const w of words) {
    const clean = w.replace(/[^a-zA-Z]/g, '');
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (ALLOWED_ENGLISH.has(lower)) continue;
    if (/^[A-Z]/.test(clean) && clean.length > 2) {
      return { found: true, word: clean };
    }
    if (/[a-zA-Z]/.test(clean) && !ALLOWED_ENGLISH.has(lower) && lower.length > 2) {
      return { found: true, word: clean };
    }
  }
  return { found: false, word: null };
}

function hasRepeatedWords(text) {
  const words = text.split(/\s+/);
  if (words.length < 4) return false;
  for (let i = 0; i < words.length - 2; i++) {
    if (words[i].toLowerCase() === words[i + 1]?.toLowerCase() &&
        words[i].toLowerCase() === words[i + 2]?.toLowerCase()) {
      return true;
    }
  }
  return false;
}

function looksIncomplete(text) {
  const trimmed = text.trim();
  if (!trimmed) return true;
  if (trimmed.length < 35) return false;

  if (/[a-zA-Z\u0600-\u06FF]+-$/.test(trimmed)) return true;

  const hasTerminator = /[.?!\u061F]/.test(trimmed);
  if (hasTerminator) {
    const lastChar = trimmed[trimmed.length - 1];
    if (/[.?!\u061F]/.test(lastChar)) return false;
    const lastTerm = Math.max(trimmed.lastIndexOf('.'), trimmed.lastIndexOf('?'), trimmed.lastIndexOf('!'), trimmed.lastIndexOf('\u061F'));
    const trailing = trimmed.slice(lastTerm + 1).trim();
    const trailingWords = trailing.split(/\s+/).filter(Boolean);
    if (trailingWords.length <= 3) return false;
    if (trailingWords.length <= 6 && trailing.length < 40) return false;
    return true;
  }

  const hasComma = /[\u060C,]/.test(trimmed);
  if (hasComma) {
    const words = trimmed.split(/\s+/).length;
    if (words <= 12) return false;
    const lastComma = Math.max(trimmed.lastIndexOf('\u060C'), trimmed.lastIndexOf(','));
    const afterLastComma = trimmed.slice(lastComma + 1).trim().split(/\s+/).filter(Boolean);
    if (afterLastComma.length <= 3) return false;
    if (afterLastComma.length <= 6 && trimmed.length < 70) return false;
    return true;
  }

  const wordCount = trimmed.split(/\s+/).length;
  if (wordCount <= 8) return false;
  const lastWord = (trimmed.split(/\s+/).pop() || '').replace(/[^\w\u0600-\u06FF]/g, '');
  if (lastWord.length >= 3) return false;
  return true;
}

function hasTooManyQuestionMarks(text) {
  const qCount = (text.match(/\?/g) || []).length;
  return qCount > 2;
}

function hasNonsensePhrases(text) {
  const nonsense = [
    /\bWalters?\b/i, /\b[XYZ]er\b/i, /\bFoo\b/i, /\bBar\b/i,
    /\bLorem\b/i, /\bIpsum\b/i, /\bTest\b/i,
  ];
  for (const pattern of nonsense) {
    if (pattern.test(text)) return true;
  }
  return false;
}

function shouldDisableRoast(userMessage) {
  return /(stop|enough|serious|sad|depressed|لا تسب|لا تتجاوز|لا تتمادى|تعبت|ضايج|مكتئب|حزين|جدي|كافي)/i.test(userMessage || '');
}

function hasForbiddenDirectCurse(text) {
  if (DISABLE_CURSE_FILTER) return false;

  const patterns = [
    /خرى\s+عليك/i,
    /قنادر\s+ب(?:حلكك|حلك|فمك)/i,
    /أنت\s+سيسي(?:\s*[.!؟?]|$)/i,
    /انت\s+سيس(?:\s*[.!؟?]|$)/i,
    /(?:)/i,
    /(?:)/i,
    /(?:|مسيحي)\s+(?:قذر|وصخ|حيوان|كلب)/i,
  ];
  if (DISABLE_CURSE_FILTER) {
    return patterns.slice(2).some((pattern) => pattern.test(text || ''));
  }
  return patterns.some((pattern) => pattern.test(text || ''));
}

function hasCruelDirectAbuse(text) {
  const patterns = [
    /(?:ما تسوى|بلا قيمة|تافه|فاشل|غبي)\s*(?:$|[.!؟?])/i,
    /(?:وجهك|جسمك|شكلك|وزنك|فقير|معوق|اعمى|اطرش)/i,
    /(?:راح أ|راح ا|أقتلك|اقتلك|أذبحك|اذبحك|أكسر|اكسر)/i,
  ];
  return patterns.some((pattern) => pattern.test(text || ''));
}

function countDisallowedEnglish(text) {
  const words = text.split(/\s+/);
  let count = 0;
  for (const w of words) {
    const clean = w.replace(/[^a-zA-Z]/g, '');
    if (clean.length < 2) continue;
    const lower = clean.toLowerCase();
    if (ALLOWED_ENGLISH.has(lower)) continue;
    if (/[a-zA-Z]/.test(clean)) count++;
  }
  return count;
}

function hasExcessiveEnglish(text) {
  const enCount = countDisallowedEnglish(text);
  const total = text.split(/\s+/).length;
  if (total < 3) return false;
  return enCount / total > 0.25;
}

function isBadOutput(text, userMessage) {
  if (!text || text.trim().length < 2) return { bad: true, reason: 'empty' };

  const userHasArabic = containsArabic(userMessage);
  const replyHasArabic = containsArabic(text);

  if (userHasArabic && !replyHasArabic) {
    return { bad: true, reason: 'user wrote Arabic but reply has no Arabic' };
  }

  const englishInfo = hasRandomEnglishToken(text);
  if (englishInfo.found) {
    return { bad: true, reason: `random English token: ${englishInfo.word}` };
  }

  if (userHasArabic && hasExcessiveEnglish(text)) {
    return { bad: true, reason: 'excessive English in Arabic reply' };
  }

  if (hasRepeatedWords(text)) {
    return { bad: true, reason: 'repeated words detected' };
  }

  if (looksIncomplete(text)) {
    return { bad: true, reason: 'reply looks incomplete' };
  }

  if (hasTooManyQuestionMarks(text)) {
    return { bad: true, reason: 'too many question marks' };
  }

  if (hasNonsensePhrases(text)) {
    return { bad: true, reason: 'nonsense phrase detected' };
  }

  if (hasForbiddenDirectCurse(text)) {
    return { bad: true, reason: 'forbidden direct curse' };
  }

  if (hasCruelDirectAbuse(text)) {
    return { bad: true, reason: 'cruel direct abuse' };
  }

  return { bad: false, reason: null };
}

module.exports = {
  isBadOutput,
  containsArabic,
  countEnglishWords,
  hasRandomEnglishToken,
  hasRepeatedWords,
  looksIncomplete,
  hasTooManyQuestionMarks,
  hasNonsensePhrases,
  hasCruelDirectAbuse,
  hasForbiddenDirectCurse,
  shouldDisableRoast,
  hasExcessiveEnglish,
  countDisallowedEnglish,
  ALLOWED_ENGLISH,
  DISABLE_CURSE_FILTER,
};
