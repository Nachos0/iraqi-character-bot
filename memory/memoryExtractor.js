const { classifyMemoryType, isForbiddenMemory, isValidPersonName, isSensitiveMemory, needsConfirmation, generateMemoryId, extractDirectMemory } = require('./memoryPolicy');

const EXTRACTION_PROMPT = `You are a memory extraction assistant. Extract important personal facts from conversations to help the bot remember the user across sessions.

EXTRACTION IS MANDATORY when the user introduces themselves, gives their name, mentions a project, states a preference, or shares personal context. Do NOT skip these.

Return ONLY valid JSON. No markdown, no explanation.

{
  "memories": [
    {
      "type": "person|situation|timeline|preference|project|open_thread|private_note",
      "title": "short title",
      "summary": "one sentence summary",
      "tags": ["tag1", "tag2"],
      "sensitivity": "normal|sensitive",
      "shouldSave": true,
      "needsConfirmation": false,
      "longTerm": true
    }
  ]
}

Rules (in priority order):
1. ALWAYS extract names, titles, roles, and relationships when the user introduces themselves or someone else. Type: "person".
2. ALWAYS extract project names when mentioned. Type: "project".
3. ALWAYS extract preferences, likes, dislikes. Type: "preference".
4. Extract ongoing situations and circumstances. Type: "situation".
5. Extract past events that shaped context. Type: "timeline".
6. Extract unresolved topics. Type: "open_thread".
7. Only type "private_note" if user explicitly asks for private saving.
8. Sensitivity "sensitive" for health, legal, financial, relationship, or deeply personal info — but still extract if user volunteers it.
9. Do NOT save passwords, API keys, tokens, credit cards, or SSNs.
10. Do NOT save random temporary details like "today is sunny".
11. If user says "remember", "save", "note this" — always save it.
12. If nothing important to save at all, return { "memories": [] }.
13. Set "longTerm": true only for durable facts worth semantic recall across sessions: names, relationships, preferences, projects, roles, stable context, important recurring situations, and explicit remember/save requests.
14. Set "longTerm": false for temporary moods, one-off questions, transient tasks, vague open loops, or facts that will not matter later.

CRITICAL: If the user says things like "my name is", "I'm", "call me", "this is my project", "I prefer", "I like", "my brother/friend/teacher/client" — that MUST be extracted. Do not skip these.`;

function stripThinkingTags(text) {
  if (!text) return '';
  return text
    .replace(/<(?:thought|think)>[\s\S]*?<\/(?:thought|think)>/gi, '')
    .replace(/<(?:thought|think)>[\s\S]*$/gi, '')
    .trim();
}

function normalizeCandidate(m, userMessage) {
  if (!m.type || !m.title || !m.summary) return null;
  if (m.type === 'person') {
    const nameMatch = m.summary.match(/(?:user'?s name is|the user'?s name is)\s+(.+?)(?:\.|$)/i);
    if (nameMatch && /^user'?s name$/i.test(m.title.trim())) {
      m.title = nameMatch[1].trim();
      m.tags = Array.from(new Set([...(m.tags || []), 'name', 'user']));
    }
    if ((m.tags || []).some((tag) => ['name', 'user', 'user_name'].includes(String(tag).toLowerCase())) && !isValidPersonName(m.title)) {
      return null;
    }
  }
  if (isForbiddenMemory(m.summary) || isForbiddenMemory(m.title)) return null;
  if (m.shouldSave === false) return null;
  if (m.needsConfirmation === undefined) {
    m.needsConfirmation = needsConfirmation(userMessage);
  }
  if (!m.id) m.id = generateMemoryId();
  if (!m.tags) m.tags = [];
  if (!m.sensitivity) m.sensitivity = 'normal';
  if (m.longTerm === undefined) {
    m.longTerm = inferLongTermMemory(m, userMessage);
  }
  const now = new Date().toISOString();
  if (!m.created) m.created = now;
  m.updated = now;
  if (!m.source) m.source = 'auto_extract';
  return m;
}

function inferLongTermMemory(memory, userMessage) {
  const tags = (memory.tags || []).map((tag) => String(tag).toLowerCase());
  const text = `${userMessage} ${memory.title} ${memory.summary}`.toLowerCase();
  if (/(remember|save|note this|from now on|going forward|keep in mind|dont forget)/i.test(text)) return true;
  if (/(Ø§Ø­ÙØ¸|ØªØ°ÙƒØ±|Ù„Ø§ ØªÙ†Ø³Ù‰|Ø®Ù„ Ø¨Ø¨Ø§Ù„Ùƒ|Ù…Ù† Ø§Ù„ÙŠÙˆÙ…)/i.test(text)) return true;
  if (['person', 'preference', 'project'].includes(memory.type)) return true;
  if (tags.some((tag) => ['name', 'user', 'relationship', 'preference', 'project', 'long_term', 'important'].includes(tag))) return true;
  if (memory.type === 'timeline' && /(important|milestone|launched|moved|started|finished|Ø¨Ø¯ÙŠØª|Ø®Ù„ØµØª|Ù…Ù‡Ù…)/i.test(text)) return true;
  if (memory.type === 'situation' && /(ongoing|recurring|always|every time|Ø¯Ø§Ø¦Ù…Ø§|Ù…Ø³ØªÙ…Ø±|ÙƒÙ„ Ù…Ø±Ø©)/i.test(text)) return true;
  return false;
}

async function extractMemoryCandidates(userMessage, botReply, openaiClient, modelName) {
  const candidates = [];

  /* Step 1: Direct rule-based extraction (fast, reliable for names/projects/preferences) */
  try {
    const direct = extractDirectMemory(userMessage);
    for (const m of direct) {
      const n = normalizeCandidate(m, userMessage);
      if (n) candidates.push(n);
    }
  } catch (_) {}

  /* Step 2: LLM extraction (catches complex cases) */
  try {
    const messages = [
      { role: 'system', content: EXTRACTION_PROMPT },
      { role: 'user', content: `User message: ${userMessage}\n\nBot reply: ${botReply || '(none)'}` },
    ];

    let raw = null;
    try {
      const completion = await openaiClient.chat.completions.create({
        model: modelName,
        messages,
        max_tokens: 500,
        temperature: 0.2,
        response_format: { type: 'json_object' },
      });
      raw = stripThinkingTags(completion.choices[0]?.message?.content || '');
    } catch (formatErr) {
      console.warn('response_format not supported, retrying without:', formatErr.message);
      const completion = await openaiClient.chat.completions.create({
        model: modelName,
        messages,
        max_tokens: 500,
        temperature: 0.2,
      });
      raw = stripThinkingTags(completion.choices[0]?.message?.content || '');
    }

    if (raw) {
      let parsed;
      try {
        parsed = JSON.parse(raw);
      } catch (_) {
        const jsonMatch = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
        if (jsonMatch) {
          try { parsed = JSON.parse(jsonMatch[1].trim()); } catch (__) { parsed = null; }
        }
      }
      const llmMemories = parsed && Array.isArray(parsed.memories) ? parsed.memories : [];
      for (const m of llmMemories) {
        const n = normalizeCandidate(m, userMessage);
        if (n) {
          const dup = candidates.some((c) => c.type === n.type && c.title.toLowerCase() === n.title.toLowerCase());
          if (!dup) candidates.push(n);
        }
      }
    }
  } catch (err) {
    console.warn('LLM memory extraction error:', err.message);
  }

  return candidates;
}

module.exports = { extractMemoryCandidates };
