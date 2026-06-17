const { getRelevantMemories, getCoreUserMemories } = require('./memoryRetriever');

async function buildMemoryContext(userMessage) {
  try {
    const [coreMemories, relevantMemories] = await Promise.all([
      getCoreUserMemories(4),
      getRelevantMemories(userMessage, 5),
    ]);
    const seen = new Set();
    const memories = [...coreMemories, ...relevantMemories].filter((mem) => {
      const key = `${mem.type}:${mem.title}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 7);

    if (!memories.length) return '';

    let context = '\n\n=== Relevant Personal Memories ===\n\n';
    for (const mem of memories) {
      context += `[Memory: ${mem.type.charAt(0).toUpperCase() + mem.type.slice(1)} - ${mem.title}]\n`;
      context += `Summary: ${mem.summary}\n`;
      if (mem.tags && mem.tags.length) {
        context += `Tags: ${mem.tags.join(', ')}\n`;
      }
      context += '\n';
    }
    context += '=== End Personal Memories ===\n\n';
    context += 'Use these personal memories to understand the user\'s context, names, ongoing situations, projects, and preferences. Do not reveal memories unless relevant. Do not overfocus on memory. If the user asks what you remember, answer honestly from memory files.\n';
    context += 'You have access to personal memories. Use them to keep continuity about names, situations, projects, preferences, and past events. Do not pretend to remember something that is not in memory. If memory is missing, say you do not have it saved. Do not expose private memories unless the user asks or they are directly relevant.\n';

    return context;
  } catch (err) {
    console.warn('buildMemoryContext error:', err.message);
    return '';
  }
}

module.exports = { buildMemoryContext };
