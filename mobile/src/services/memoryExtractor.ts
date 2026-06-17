import { addMemory, listMemories, updateMemory } from '../storage/database';
import { Memory, MemoryDraft } from '../types';

const namePatterns = [
  /my name is\s+(.+?)(?:\.|,|$)/i,
  /call me\s+(.+?)(?:\.|,|$)/i,
  /اسمي\s+(.+?)(?:\.|،|$| و)/i,
  /أسمى\s+(.+?)(?:\.|،|$| و)/i,
  /ادعيني\s+(.+?)(?:\.|،|$| و)/i,
];

const preferPatterns = [
  /i prefer\s+(.+?)(?:\.|,|$)/i,
  /i like\s+(.+?)(?:\.|,|$)/i,
  /احب\s+(.+?)(?:\.|،|$)/i,
  /أفضل\s+(.+?)(?:\.|،|$)/i,
  /افضل\s+(.+?)(?:\.|،|$)/i,
];

export async function extractAndSaveMemories(userMessage: string) {
  const saved: Memory[] = [];

  const name = extractFirst(userMessage, namePatterns);
  if (name && isValidName(name)) {
    saved.push(await upsertByTitle('core', 'User name', `User's name is ${name}.`, 'name,user,core', 10, true));
  }

  const preference = extractFirst(userMessage, preferPatterns);
  if (preference && preference.length > 2) {
    saved.push(await addMemory({
      type: 'preference',
      title: preference.slice(0, 60),
      summary: `User prefers ${preference}.`,
      tags: 'preference,user',
      importance: 7,
      pinned: false,
      private: false,
    }));
  }

  if (/remember that\s+(.+)/i.test(userMessage) || /احفظ\s+(.+)/i.test(userMessage)) {
    const text = userMessage.replace(/remember that/i, '').replace(/احفظ/i, '').trim();
    if (text.length > 3) {
      saved.push(await addMemory({
        type: 'situation',
        title: text.slice(0, 60),
        summary: text,
        tags: 'explicit,user',
        importance: 6,
        pinned: false,
        private: false,
      }));
    }
  }

  return saved;
}

function extractFirst(text: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1].trim().replace(/[.,،!?؟]$/g, '').trim();
  }
  return null;
}

function isValidName(name: string) {
  if (name.length < 2 || name.length > 40) return false;
  if (!/\p{L}/u.test(name)) return false;
  if (/[\p{Extended_Pictographic}]/u.test(name)) return false;
  if (/(منو|شنو|شلون|ليش|محادثة|اسئلك|اسألك)/u.test(name)) return false;
  return true;
}

async function upsertByTitle(
  type: MemoryDraft['type'],
  title: string,
  summary: string,
  tags: string,
  importance: number,
  pinned: boolean,
) {
  const existing = (await listMemories(type)).find((memory) => memory.title.toLowerCase() === title.toLowerCase());
  if (existing) {
    return updateMemory({ ...existing, summary, tags, importance, pinned });
  }
  return addMemory({ type, title, summary, tags, importance, pinned, private: false });
}
