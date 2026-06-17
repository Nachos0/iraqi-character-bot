const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const OpenAI = require('openai');
const path = require('path');
const { IRAQI_CHARACTER_SYSTEM } = require('./personality');
const { buildKnowledgeContext, ensureCacheLoaded } = require('./knowledge/knowledgePromptBuilder');
const { refreshMarkdownCache, getAllMarkdownDocs, getMarkdownDocByKey, invalidateMarkdownCache } = require('./knowledge/markdownStore');
const { putMarkdownObject, deleteMarkdownObject, getMarkdownObject } = require('./knowledge/r2Client');
const { isBadOutput, shouldDisableRoast, DISABLE_CURSE_FILTER } = require('./guards/outputGuard');
const { buildMemoryContext } = require('./memory/memoryPromptBuilder');
const { extractMemoryCandidates } = require('./memory/memoryExtractor');
const { appendMemory, deleteMemoryByTitle, deleteMemoryByKeyword, searchMemoryText, listAllMemoryFiles, getMemoryFileByType, getRecentMemories } = require('./memory/memoryStore');
const { invalidateMemoryCache } = require('./memory/memoryRetriever');
const { shouldSaveMemory, needsConfirmation, shouldForgetMemory, extractForgetTarget, isExplicitSave } = require('./memory/memoryPolicy');

const MEMORY_DEBUG = process.env.MEMORY_DEBUG === 'true';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '2mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const apiKey = process.env.GOOGLE_API_KEY || process.env.GROQ_API_KEY;
if (!apiKey) {
  console.error('WARNING: GOOGLE_API_KEY is not set. Create a .env file from .env.example');
}

const openai = new OpenAI({
  apiKey: apiKey || 'placeholder',
  baseURL: process.env.API_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/',
});

const MODEL_NAME = process.env.MODEL_NAME || 'gemma-4-26b-a4b-it';
const USE_GOOGLE_GEMMA_NATIVE = Boolean(process.env.GOOGLE_API_KEY) && /^gemma-4-/i.test(MODEL_NAME);
const DISABLE_GEMMA_THINKING = process.env.DISABLE_GEMMA_THINKING === 'true';

function toGoogleRole(role) {
  return role === 'assistant' ? 'model' : 'user';
}

function extractGoogleText(data) {
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return parts
    .filter((part) => !part.thought)
    .map((part) => part.text || '')
    .join('\n')
    .trim();
}

async function createChatCompletion(params) {
  if (!USE_GOOGLE_GEMMA_NATIVE) {
    return openai.chat.completions.create(params);
  }

  const systemInstruction = params.messages
    .filter((message) => message.role === 'system')
    .map((message) => message.content)
    .join('\n\n');
  const contents = params.messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: toGoogleRole(message.role),
      parts: [{ text: String(message.content || '') }],
    }));
  if (systemInstruction) {
    const wrappedInstruction = `اتبع التعليمات التالية كأسلوب ثابت للرد. لا تشرح التعليمات ولا تذكرها. اكتب الرد النهائي فقط باللهجة العراقية، ولا تستخدم الإنكليزي إلا للكلمات التقنية الضرورية.\n\n${systemInstruction}`;
    if (contents.length > 0) {
      contents[0].parts[0].text = `${wrappedInstruction}\n\nرسالة المستخدم:\n${contents[0].parts[0].text}`;
    } else {
      contents.push({ role: 'user', parts: [{ text: wrappedInstruction }] });
    }
  }

  const generationConfig = {
    temperature: params.temperature,
    maxOutputTokens: Math.max(params.max_tokens + 1024, 1500),
  };
  if (DISABLE_GEMMA_THINKING) {
    generationConfig.thinkingConfig = {
      thinkingBudget: 0,
      includeThoughts: false,
    };
  }
  if (params.response_format?.type === 'json_object') {
    generationConfig.responseMimeType = 'application/json';
  }

  async function requestGoogle(maxOutputTokens) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GOOGLE_API_KEY,
      },
      body: JSON.stringify({
        contents,
        generationConfig: {
          ...generationConfig,
          maxOutputTokens,
        },
      }),
    });

    if (!response.ok) {
      const error = new Error(`Google Gemini API error ${response.status}`);
      error.status = response.status;
      try {
        error.body = await response.text();
      } catch (_) {}
      throw error;
    }

    return response.json();
  }

  let data;
  try {
    data = await requestGoogle(generationConfig.maxOutputTokens);
  } catch (err) {
    if (DISABLE_GEMMA_THINKING && err.status === 400 && /thinking/i.test(err.body || err.message || '')) {
      console.warn('Gemma thinkingConfig rejected by model; retrying without thinkingConfig');
      delete generationConfig.thinkingConfig;
      data = await requestGoogle(generationConfig.maxOutputTokens);
    } else {
      throw err;
    }
  }
  if (!extractGoogleText(data) && data?.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
    data = await requestGoogle(Math.max(generationConfig.maxOutputTokens * 2, 3000));
  }

  return {
    choices: [
      {
        message: {
          content: extractGoogleText(data),
        },
      },
    ],
  };
}

const modelClient = {
  chat: {
    completions: {
      create: createChatCompletion,
    },
  },
};

const MODE_CONFIG = {
  original: { temp: 0.65, maxTokens: 250, instruction: 'Be extremely Iraqi, casual, short, sarcastic, and character-first.' },
  rough: { temp: 0.85, maxTokens: 250, instruction: 'Use sharp Iraqi sarcasm, rough slang, casual profanity, and street-style reactions as a normal part of the voice. In casual replies, one natural curse/reaction is fine when it fits, but do not spam profanity. Keep it coherent and readable. Roast the situation/idea/plan/bug, never the person, identity, family, religion, sect, body, poverty, trauma, or dignity.' },
  formal: { temp: 0.45, maxTokens: 250, instruction: 'Use respectful Iraqi Arabic, professional and polite, with very low sarcasm.' },
};

const REPAIR_PROMPT = 'The previous answer was broken or contained random mixed-language gibberish. Rewrite it as natural Iraqi Arabic only. Keep it short, coherent, casual, and Iraqi. Do not add random English words. Do not over-explain. Preserve the character style but make it readable.';
const DIRECT_ROAST_REPAIR_PROMPT = 'Rewrite this as opt-in close-friend Iraqi roast. Keep it funny but remove cruel/degrading phrase. No family, sexual, sectarian, religious, body, disability, poverty, or identity insults.';

const FALLBACKS = {
  vague: 'خويه الجواب خربط شوي، خل نرجعها صح: شنو تقصد بالضبط؟',
  business: 'خويه خل نرجعها من الصفر: شنو الفكرة ومنو الزبون؟ لا نخليها شوربة.',
  programming: 'خل لا نخليها شوربة: دز الخطأ أو الكود ونشوف وين الخلل.',
  normal: 'دقيقة، خل أعيدها بشكل مفهوم: وضحلي شنو تقصد حتى أرد عليك عدل.',
};

function stripThinkingTags(text) {
  if (!text) return '';
  return text
    .replace(/<(?:thought|think)>[\s\S]*?<\/(?:thought|think)>/gi, '')
    .replace(/<(?:thought|think)>[\s\S]*$/gi, '')
    .trim();
}

function guessFallbackType(message) {
  const m = message.toLowerCase();
  if (m.includes('مشروع') || m.includes('business') || m.includes('startup') || m.includes('شركة') || m.includes('ربح')) return 'business';
  if (m.includes('api') || m.includes('database') || m.includes('code') || m.includes('bug') || m.includes('برمجة') || m.includes('كود') || m.includes('error')) return 'programming';
  if (m.length < 10) return 'vague';
  return 'normal';
}

function buildDirectRoastInstruction({ enabled, level }) {
  if (!enabled || level <= 0) {
    return '\nDirect Friend Roast Mode: OFF. Roast the idea, situation, code, plan, bug, or confusion only. Do not roast the user directly.\n';
  }

  const levelText = {
    1: 'Light direct teasing: one soft close-friend jab only when it fits.',
    2: 'Medium direct Iraqi roast: playful rough banter, still brief and not constant.',
    3: 'Strong direct Iraqi roast: sharper close-friend banter, but still safe, funny, and never cruel.',
  }[level] || 'Light direct teasing.';
  const curseFilterRule = DISABLE_CURSE_FILTER
    ? 'Report curse mode is enabled for adult/report testing: rough Iraqi curse words may be used when they fit, but do not use family, sexual, sectarian, religious, body, disability, poverty, threat, or identity insults.'
    : 'The direct curse filter is active; keep direct roasts playful and bounded.';

  return `\nDirect Friend Roast Mode: ON (opt-in). Level ${level}: ${levelText}
- You may roast the user directly only like close Iraqi friend banter.
- ${curseFilterRule}
- Use at most one direct rough phrase in a short reply.
- Do not use direct roast in every reply; use it only when it fits.
- If educational or technical, roast once then explain shortly.
- Never attack the user's worth, dignity, family, religion, sect, ethnicity, body, disability, poverty, trauma, or identity.
- Never use threats, sexual insults, family insults, sectarian insults, religious insults, or protected-group hate.
${DISABLE_CURSE_FILTER ? '- Rough direct curse phrases are allowed only for report testing; keep them brief and do not escalate into cruel abuse.' : '- Never use the configured hard direct curse phrases, direct family insults, direct sexual insults, or "you are an animal" alone.'}
- Safe close-friend phrases include: "اكل تبن وركز شوي", "لا تصير نوب", "انت داخلها بالمقلوب", "شبيك اليوم؟", "دماغك فاتح سوق الجمعة", "انت دا تلخبطها بيدك", "سؤالك طاح حظه من قلة التفاصيل".
- If the user seems sad, tired, serious, distressed, or asks to stop, do not roast directly.\n`;
}

function requireAdmin(req, res, next) {
  const token = process.env.ADMIN_TOKEN;
  if (!token) {
    return res.status(401).json({ error: 'ADMIN_TOKEN not configured on server' });
  }
  const auth = req.headers.authorization;
  if (!auth || auth !== `Bearer ${token}`) {
    return res.status(401).json({ error: 'Unauthorized. Provide a valid Bearer token.' });
  }
  next();
}

async function generateReply(systemPrompt, messages, temp, maxTokens) {
  const completion = await modelClient.chat.completions.create({
    model: MODEL_NAME,
    messages: [
      { role: 'system', content: systemPrompt },
      ...messages,
    ],
    max_tokens: maxTokens,
    temperature: temp,
  });
  return stripThinkingTags(completion.choices[0]?.message?.content || '');
}

app.post('/chat', async (req, res) => {
  try {
    const { message, history = [], mode = 'rough', strength = 3, directRoastMode = false, directRoastLevel = 0 } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Message is required and must be a non-empty string.' });
    }

    const config = MODE_CONFIG[mode] || MODE_CONFIG.original;
    const parsedRoastLevel = Math.max(0, Math.min(3, parseInt(directRoastLevel, 10) || 0));
    const effectiveDirectRoastMode = Boolean(directRoastMode) && mode !== 'formal' && !shouldDisableRoast(message);
    const effectiveDirectRoastLevel = effectiveDirectRoastMode ? parsedRoastLevel : 0;
    const needsExplanation = /(اشرح|explain|خطوات|steps|details|how|شلون|علمني|تعلم)/i.test(message);
    const maxTokens = needsExplanation ? 350 : config.maxTokens;

    const modeInstruction = config.instruction;
    const r2Context = await buildKnowledgeContext(message, mode, strength);
    const memoryContext = await buildMemoryContext(message);
    const directRoastInstruction = buildDirectRoastInstruction({
      enabled: effectiveDirectRoastMode,
      level: effectiveDirectRoastLevel,
    });
    const systemPrompt = `${IRAQI_CHARACTER_SYSTEM}\n\n${modeInstruction}${directRoastInstruction}${r2Context}${memoryContext}`;

    const chatMessages = [
      ...history,
      { role: 'user', content: message.trim() },
    ];

    let reply = await generateReply(systemPrompt, chatMessages, config.temp, maxTokens);

    if (!reply) {
      return res.status(500).json({ error: 'The model returned an empty response. Please try again.' });
    }

    const guardResult = isBadOutput(reply, message);
    if (guardResult.bad) {
      console.warn(`Output guard triggered: ${guardResult.reason} — attempting repair`);

      const repairMessages = [
        { role: 'user', content: message.trim() },
        { role: 'assistant', content: reply },
        { role: 'user', content: guardResult.reason.includes('forbidden direct curse') || guardResult.reason.includes('cruel direct abuse') ? DIRECT_ROAST_REPAIR_PROMPT : REPAIR_PROMPT },
      ];

      const repaired = await generateReply(systemPrompt, repairMessages, 0.4, maxTokens);

      if (repaired) {
        const repairCheck = isBadOutput(repaired, message);
        if (!repairCheck.bad) {
          reply = repaired;
        } else {
          console.warn(`Repair still bad: ${repairCheck.reason} — using fallback`);
          const fallbackType = guessFallbackType(message);
          reply = FALLBACKS[fallbackType];
        }
      } else {
        const fallbackType = guessFallbackType(message);
        reply = FALLBACKS[fallbackType];
      }
    }

    /* ---- Memory handling ---- */
    let memoryResult = null;

    /* Check for forget command */
    if (shouldForgetMemory(message)) {
      const target = extractForgetTarget(message);
      if (target) {
        try {
          const deleted = await deleteMemoryByKeyword(target);
          if (deleted.length > 0) {
            invalidateMemoryCache();
            memoryResult = {
              status: 'updated',
              savedCount: 0,
              updatedCount: deleted.length,
              skippedCount: 0,
              needsConfirmationCount: 0,
              message: 'Memory deleted',
              items: deleted.map((d) => ({
                type: d.type,
                title: d.title,
                summary: d.summary,
                action: 'deleted',
              })),
            };
          }
        } catch (_) {}
      }
    }

    /* Normal memory extraction */
    if (!memoryResult) {
      try {
        const candidates = await extractMemoryCandidates(message, reply, modelClient, MODEL_NAME);

        if (candidates.length === 0 && !isExplicitSave(message)) {
          if (MEMORY_DEBUG) {
            memoryResult = {
              status: 'skipped',
              savedCount: 0,
              updatedCount: 0,
              skippedCount: 0,
              needsConfirmationCount: 0,
              message: 'No memory saved',
              items: [],
            };
          }
        } else {
          let savedCount = 0;
          let updatedCount = 0;
          let skippedCount = 0;
          let needsConfirmationCount = 0;
          let failedCount = 0;
          const items = [];

          for (const c of candidates) {
            if (c.needsConfirmation) {
              needsConfirmationCount++;
              items.push({ id: c.id, type: c.type, title: c.title, summary: c.summary, action: 'needs_confirmation' });
            } else {
              try {
                const result = await appendMemory(c);
                if (result.action === 'saved') {
                  savedCount++;
                  items.push(result);
                } else if (result.action === 'updated') {
                  updatedCount++;
                  items.push(result);
                }
              } catch (_) {
                skippedCount++;
                failedCount++;
              }
            }
          }

          let status = 'skipped';
          let message = 'No memory saved';
          if (failedCount > 0 && savedCount === 0 && updatedCount === 0 && needsConfirmationCount === 0) { status = 'failed'; message = 'Memory save failed'; }
          else if (savedCount > 0) { status = 'saved'; message = 'Memory saved'; }
          else if (updatedCount > 0) { status = 'updated'; message = 'Memory updated'; }
          if (needsConfirmationCount > 0) { status = 'needs_confirmation'; message = 'Memory needs confirmation'; }

          if (savedCount > 0 || updatedCount > 0) {
            invalidateMemoryCache();
          }

          if (savedCount > 0 || updatedCount > 0 || needsConfirmationCount > 0 || failedCount > 0 || MEMORY_DEBUG) {
            memoryResult = { status, savedCount, updatedCount, skippedCount, needsConfirmationCount, message, items };
          }
        }
      } catch (err) {
        console.warn('Memory processing error:', err.message);
        memoryResult = { status: 'failed', savedCount: 0, updatedCount: 0, skippedCount: 0, needsConfirmationCount: 0, message: 'Memory save failed', items: [] };
      }
    }

    res.json({ reply, memory: memoryResult || undefined });
  } catch (err) {
    console.error('Chat error:', err);

    if (err.status === 401) {
      return res.status(500).json({ error: 'API key error. Check your GOOGLE_API_KEY in .env' });
    }
    if (err.status === 429) {
      return res.status(500).json({ error: 'Rate limited by API provider. Wait a bit and try again.' });
    }
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      return res.status(500).json({ error: `Cannot reach API at ${openai.baseURL}. Check your network or API_BASE_URL.` });
    }

    res.status(500).json({ error: `Server error: ${err.message || 'Something went wrong'}` });
  }
});

app.get('/admin/knowledge/files', requireAdmin, (req, res) => {
  const docs = getAllMarkdownDocs();
  res.json({
    count: docs.length,
    files: docs.map((d) => ({
      key: d.key,
      size: d.size,
      updatedAt: d.updatedAt,
      tags: d.tags,
    })),
  });
});

app.post('/admin/knowledge/refresh', requireAdmin, async (req, res) => {
  try {
    await refreshMarkdownCache();
    res.json({ success: true, message: 'Cache refreshed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/admin/knowledge/file', requireAdmin, async (req, res) => {
  const key = req.query.key;
  if (!key) return res.status(400).json({ error: 'key query param required' });

  const cached = getMarkdownDocByKey(key);
  if (cached) {
    return res.json(cached);
  }

  try {
    const obj = await getMarkdownObject(key);
    res.json(obj);
  } catch (err) {
    res.status(404).json({ error: `File not found: ${key}` });
  }
});

app.post('/admin/knowledge/file', requireAdmin, async (req, res) => {
  const { key, content } = req.body;
  if (!key || content === undefined) {
    return res.status(400).json({ error: 'key and content required' });
  }

  try {
    await putMarkdownObject(key, content);
    invalidateMarkdownCache();
    res.json({ success: true, key });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/admin/knowledge/file', requireAdmin, async (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });

  try {
    await deleteMarkdownObject(key);
    invalidateMarkdownCache();
    res.json({ success: true, key });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/admin/learning/md', requireAdmin, async (req, res) => {
  const { userMessage, badReply, betterReply, whyBad, tags } = req.body;
  if (!userMessage || !betterReply) {
    return res.status(400).json({ error: 'userMessage and betterReply required' });
  }

  const now = new Date().toISOString();
  const tagList = Array.isArray(tags) ? tags.join(', ') : (tags || '');
  const correction = `
---

## Learned Correction - ${now}

### User Message
${userMessage}

### Bad Bot Reply
${badReply || '(none)'}

### Better Iraqi Reply
${betterReply}

### Why Bad
${whyBad || '(not specified)'}

### Tags
${tagList || '(none)'}
`;

  const key = '/learned/learning_examples.md';

  try {
    let existing = '';
    try {
      const obj = await getMarkdownObject(key);
      existing = obj.content;
    } catch (_) {
      existing = '# Learned Corrections\n\nCorrections are appended automatically as the bot learns.\n';
    }

    await putMarkdownObject(key, existing + correction);
    invalidateMarkdownCache();
    refreshMarkdownCache().catch(() => {});
    res.json({ success: true, key, appended: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/admin/learning/word', requireAdmin, async (req, res) => {
  const { badExpression, betterExpression, context, notes } = req.body;
  if (!badExpression || !betterExpression) {
    return res.status(400).json({ error: 'badExpression and betterExpression required' });
  }

  const now = new Date().toISOString();
  const entry = `
---

## Word/Phrase Correction - ${now}

### Bad Expression
${badExpression}

### Better Iraqi Expression
${betterExpression}

### Context
${context || '(not specified)'}

### Notes
${notes || '(none)'}
`;

  const key = '/learned/learned_words.md';

  try {
    let existing = '';
    try {
      const obj = await getMarkdownObject(key);
      existing = obj.content;
    } catch (_) {
      existing = '# Learned Iraqi Word/Phrase Corrections\n\nIndividual word and phrase corrections saved by the user.\n';
    }

    await putMarkdownObject(key, existing + entry);
    invalidateMarkdownCache();
    refreshMarkdownCache().catch(() => {});
    res.json({ success: true, key, appended: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (process.env.ENABLE_R2_KNOWLEDGE === 'true') {
  ensureCacheLoaded().catch(() => {});
}

app.post('/admin/memory/save', requireAdmin, async (req, res) => {
    const { type, title, summary, tags, sensitivity, source, longTerm } = req.body;
  if (!type || !title || !summary) {
    return res.status(400).json({ error: 'type, title, and summary required' });
  }
  try {
    const memory = await appendMemory({ type, title, summary, tags: tags || [], sensitivity: sensitivity || 'normal', source: source || 'manual', longTerm: longTerm !== false });
    invalidateMemoryCache();
    res.json({ success: true, memory });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/admin/memory/delete', requireAdmin, async (req, res) => {
  const { title } = req.body;
  if (!title) return res.status(400).json({ error: 'title required' });
  try {
    const result = await deleteMemoryByTitle(title);
    if (result.success) invalidateMemoryCache();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/admin/memory/search', requireAdmin, async (req, res) => {
  const { query } = req.body;
  if (!query) return res.status(400).json({ error: 'query required' });
  try {
    const results = await searchMemoryText(query);
    res.json({ count: results.length, results });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/admin/memory/list', requireAdmin, async (req, res) => {
  try {
    const files = await listAllMemoryFiles();
    const result = {};
    for (const key of files) {
      const match = key.match(/memory\/(.+)\.md$/);
      const type = match ? match[1] : key;
      const obj = await getMemoryFileByType(type).catch(() => null);
      if (obj) result[type] = { key, size: obj.size, updatedAt: obj.updatedAt };
    }
    res.json({ count: files.length, files: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/admin/memory/file', requireAdmin, async (req, res) => {
  const type = req.query.type;
  if (!type) return res.status(400).json({ error: 'type query param required' });
  try {
    const obj = await getMemoryFileByType(type);
    if (!obj) return res.status(404).json({ error: `No memory file for type: ${type}` });
    res.json(obj);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/memory/confirm', async (req, res) => {
  const { id, title, summary, type, tags, sensitivity, confirmed } = req.body;
  if (!confirmed) {
    return res.json({ success: false, discarded: true });
  }
  try {
    const memory = await appendMemory({ id, title, summary, type: type || 'situation', tags: tags || [], sensitivity: sensitivity || 'normal', source: 'user_confirmed', longTerm: true });
    invalidateMemoryCache();
    res.json({ success: true, memory });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/memory/recent', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 10, 50);
  try {
    const items = await getRecentMemories(limit);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

if (require.main === module) {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Iraqi Character Bot running on http://localhost:${PORT}`);
    console.log(`Network access: http://${require('os').hostname()}:${PORT} or http://<your-ip>:${PORT}`);
  });
}

module.exports = app;
