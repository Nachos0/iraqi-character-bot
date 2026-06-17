const { getAllMarkdownDocs, refreshMarkdownCache } = require('./markdownStore');
const { getRelevantMarkdownChunks } = require('./markdownRetriever');

let cacheInitialized = false;

async function ensureCacheLoaded() {
  const docs = getAllMarkdownDocs();
  if (!cacheInitialized || docs.length === 0) {
    cacheInitialized = true;
    if (docs.length === 0) {
      await refreshMarkdownCache();
    }
  }
}

async function buildKnowledgeContext(userMessage, mode, strength) {
  const enabled = process.env.ENABLE_R2_KNOWLEDGE === 'true';
  if (!enabled) return '';

  try {
    await ensureCacheLoaded();
    const docs = getAllMarkdownDocs();
    if (!docs.length) return '';

    const chunks = getRelevantMarkdownChunks(userMessage, { docs, mode, strength, maxChunks: 8 });

    if (!chunks.length) return '';

    const hasLearningChunks = chunks.some((c) => c.key.includes('learning_examples'));
    const hasWordChunks = chunks.some((c) => c.key.includes('learned_words'));

    let context = '\n\n=== Relevant R2 Markdown Personality Database ===\n\n';
    for (const chunk of chunks) {
      context += `[File: ${chunk.key}]\n`;
      if (chunk.heading) {
        context += `[Heading: ${chunk.heading}]\n`;
      }
      context += chunk.content + '\n\n';
    }
    context += '=== End R2 Context ===\n\n';
    context += 'These R2 markdown files are high-priority personality context. Use them to shape tone, rhythm, dialect, sarcasm, and examples. Do not copy them blindly. Imitate the style. If they conflict with generic assistant behavior, the R2 files win, except safety rules always win.\n';
    context += 'The R2 markdown database is your personality memory. Use it before answering. It decides your Iraqi dialect, humor, reaction style, sarcasm, examples, banned phrases, and response rhythm.\n';

    if (hasLearningChunks) {
      context += '\nLEARNING CORRECTIONS INSTRUCTIONS (high priority):\n';
      context += '- The "Better Iraqi Reply" sections below show how you SHOULD respond to similar questions.\n';
      context += '- The "Bad Bot Reply" sections show mistakes to avoid — do not repeat them.\n';
      context += '- Imitate the style, tone, and Iraqi flavor of the "Better Iraqi Reply" examples.\n';
      context += '- If a correction matches the current conversation, the "Better Iraqi Reply" overrides your default response.\n';
      context += '- Your goal is to sound like the corrected version, not the bad version.\n';
    }

    if (hasWordChunks) {
      context += '\nLEARNED WORD/PHRASE CORRECTIONS (high priority):\n';
      context += '- These are learned Iraqi word and phrase corrections.\n';
      context += '- Never use the "Bad Expression" in a similar context.\n';
      context += '- Always prefer the "Better Iraqi Expression" instead.\n';
      context += '- Apply these corrections to your vocabulary and phrasing.\n';
    }

    return context;
  } catch (err) {
    console.warn('buildKnowledgeContext error:', err.message);
    return '';
  }
}

module.exports = { buildKnowledgeContext, ensureCacheLoaded };
