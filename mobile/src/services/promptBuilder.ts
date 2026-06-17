import { getCoreMemories, listRecentMessages, searchMemories } from '../storage/database';
import { IRAQI_PERSONALITY_PROMPT } from './personality';
import { DirectRoastSettings, shouldDisableDirectRoast } from './roastSettings';

export async function buildPrompt(userMessage: string, roastSettings?: DirectRoastSettings) {
  const [core, relevant, recent] = await Promise.all([
    getCoreMemories(),
    searchMemories(userMessage).catch(() => []),
    listRecentMessages(16),
  ]);

  const seen = new Set<string>();
  const memories = [...core, ...relevant].filter((memory) => {
    const key = memory.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const coreText = memories
    .filter((memory) => memory.type === 'core' || memory.pinned)
    .map((memory) => `- ${memory.title}: ${memory.summary}`)
    .join('\n');

  const relevantText = memories
    .filter((memory) => memory.type !== 'core' && !memory.pinned)
    .slice(0, 6)
    .map((memory) => `- ${memory.type}/${memory.title}: ${memory.summary}`)
    .join('\n');

  const recentText = recent
    .slice(-12)
    .map((message) => `${message.role.toUpperCase()}: ${message.content}`)
    .join('\n');

  const directRoast = buildDirectRoastPrompt(userMessage, roastSettings);

  return `${IRAQI_PERSONALITY_PROMPT}

${directRoast}

CORE MEMORY:
${coreText || '- none saved yet'}

RELEVANT MEMORY:
${relevantText || '- none relevant'}

RECENT CHAT:
${recentText || '- no recent messages'}

USER MESSAGE:
${userMessage}`;
}

function buildDirectRoastPrompt(userMessage: string, roastSettings?: DirectRoastSettings) {
  const enabled = Boolean(roastSettings?.directRoastMode) && !shouldDisableDirectRoast(userMessage);
  const level = enabled ? roastSettings?.directRoastLevel || 0 : 0;
  if (!enabled || level <= 0) {
    return 'Direct Friend Roast Mode: OFF. Roast the idea, situation, code, plan, bug, or confusion only. Do not roast the user directly.';
  }

  const label = level === 1 ? 'Light' : level === 2 ? 'Medium' : 'Strong';
  return `Direct Friend Roast Mode: ON (${label}). This is opt-in close Iraqi friend banter.
- You may roast the user directly, but only as funny close-friend teasing.
- Maximum one direct rough phrase per short reply.
- Do not use it constantly.
- Never use family, sexual, sectarian, religious, body, disability, poverty, threat, or identity insults.
- Never attack the user's worth as a human.
- Allowed style: "اكل تبن وركز شوي", "لا تصير نوب", "انت داخلها بالمقلوب", "شبيك اليوم؟", "دماغك فاتح سوق الجمعة".
- If the user is sad, serious, tired, or asks to stop, do not roast.`;
}
