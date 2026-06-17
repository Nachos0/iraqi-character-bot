const SAVE_TRIGGERS = [
  'remember', 'save this', 'note this', 'from now on', 'going forward',
  'my name', 'i am', "i'm ", 'my name is', 'call me', 'you can call me',
  'my brother', 'my friend', 'my teacher', 'my client', 'my boss',
  'this happened', 'last time', 'my project', 'i prefer', 'i want the bot to',
  'the situation is', 'keep in mind', 'dont forget', 'take note',
  'اسمي', 'ادعي', 'اتصل', 'اخوي', 'صديقي', 'استاذي', 'زبوني',
  'احفظ', 'تذكر', 'لا تنسى', 'خل ببالك', 'من اليوم', 'هذا مشروعي',
  'هذا صار',
];

const FORGET_TRIGGERS = [
  'forget', 'delete memory', 'remove memory', 'erase memory',
  'انسى', 'احذف', 'امسح', 'نحي', 'ازيل',
];

const FORBIDDEN_PATTERNS = [
  /password/i, /api.?key/i, /secret.?key/i, /token/i,
  /^\d{16}$/, /credit.?card/i, /cvv/i,
  /address.*\d{3,}/i, /ssn/i, /social.?security/i,
];

const SENSITIVE_PATTERNS = [
  /illness|مرض|diagnosis|تشخيص/i,
  /divorce|طلاق/i,
  /financial.?trouble/i,
  /mental.?health|نفسي/i,
  /trauma|صدمة/i,
  /legal|قانوني|محام/i,
];

const MEMORY_TYPES = ['person', 'situation', 'timeline', 'preference', 'project', 'open_thread', 'private_note'];

function classifyMemoryType(text) {
  const t = text.toLowerCase();
  if (/\b(my )?(brother|sister|friend|teacher|client|boss|mother|father|wife|husband|son|daughter|colleague|partner)\b/i.test(text)) return 'person';
  if (t.includes('my project') || t.includes('مشروعي') || t.includes('project name') || t.includes('tech stack')) return 'project';
  if (t.includes('i prefer') || t.includes('i like') || t.includes('i want the bot') || t.includes('best way') || t.includes('احب') || t.includes('افضل')) return 'preference';
  if (t.includes('this happened') || t.includes('last time') || t.includes('صار') || t.includes('حدث')) return 'timeline';
  if (t.includes('situation') || t.includes('الموقف') || t.includes('problem') || t.includes('مشكلة') || t.includes('issue')) return 'situation';
  if (t.includes('remember') || t.includes('تذكر') || t.includes('ببال')) return 'open_thread';
  return 'situation';
}

function shouldSaveMemory(userMessage, botReply) {
  const text = `${userMessage} ${botReply || ''}`.toLowerCase();
  const matched = SAVE_TRIGGERS.find((t) => text.includes(t));
  return !!matched;
}

function isForbiddenMemory(text) {
  return FORBIDDEN_PATTERNS.some((p) => p.test(text));
}

function isSensitiveMemory(text) {
  return SENSITIVE_PATTERNS.some((p) => p.test(text));
}

function needsConfirmation(userMessage) {
  const sensitive = isSensitiveMemory(userMessage);
  const forbidden = isForbiddenMemory(userMessage);
  if (forbidden) return false;
  if (sensitive) {
    const explicit = /remember|save|احفظ|تذكر|save this/i.test(userMessage);
    return !explicit;
  }
  return false;
}

function generateMemoryId() {
  return 'mem_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
}

function isValidPersonName(name) {
  const trimmed = (name || '').trim();
  if (trimmed.length < 2 || trimmed.length > 50) return false;
  if (!/\p{L}/u.test(trimmed)) return false;
  if (/[\p{Extended_Pictographic}]/u.test(trimmed)) return false;

  const lowered = trimmed.toLowerCase();
  if (['this', 'that', 'it', 'me', 'who', 'what', 'how', 'why'].includes(lowered)) return false;
  if (/\b(who|what|how|why|question|chat|conversation)\b/i.test(trimmed)) return false;
  if (/(منو|شنو|شلون|ليش|هاي|محادثة|اسئلك|اسألك)/u.test(trimmed)) return false;

  return true;
}

const EXPLICIT_SAVE = /remember|save|احفظ|save this|note this/i;

function shouldForgetMemory(userMessage) {
  const m = userMessage.toLowerCase();
  return FORGET_TRIGGERS.some((t) => m.includes(t));
}

function extractForgetTarget(userMessage) {
  const patterns = [
    /forget\s+(.+?)(?:\s*$|\.|,)/i,
    /delete\s+(?:memory\s+(?:about\s+)?)?(.+?)(?:\s*$|\.|,)/i,
    /remove\s+(?:memory\s+(?:about\s+)?)?(.+?)(?:\s*$|\.|,)/i,
    /erase\s+(?:memory\s+(?:about\s+)?)?(.+?)(?:\s*$|\.|,)/i,
    /انسى\s+(.+)/i,
    /احذف\s+(.+)/i,
    /امسح\s+(.+)/i,
    /نحي\s+(.+)/i,
    /ازيل\s+(.+)/i,
  ];
  for (const p of patterns) {
    const m = userMessage.match(p);
    if (m && m[1] && m[1].trim().length > 0) {
      return m[1].trim().replace(/^memory\s+(about\s+)?/i, '').replace(/[.,!?;]$/g, '').trim();
    }
  }
  return null;
}

function isExplicitSave(userMessage) {
  return EXPLICIT_SAVE.test(userMessage);
}

const DIRECT_NAME_PATTERNS = [
  /my name is\s+(.+?)(?:\.|,|$| and)/i,
  /my name's\s+(.+?)(?:\.|,|$| and)/i,
  /call me\s+(.+?)(?:\.|,|$| and)/i,
  /you can call me\s+(.+?)(?:\.|,|$| and)/i,
  /i am\s+(.+?)(?:\.|,|$| and)/i,
  /i'm\s+(.+?)(?:\.|,|$| and)/i,
  /remember.*(?:that )?(?:my name is|i am|i'm)\s+(.+?)(?:\.|,|$| and)/i,
  /اسمي\s+(.+?)(?:\.|,|$| و| او)/i,
  /أسمي\s+(.+?)(?:\.|,|$| و| او)/i,
  /ادعي\s+(.+?)(?:\.|,|$| و| او)/i,
  /اتصل\s+(.+?)(?:\.|,|$| و| او)/i,
];

const DIRECT_PROJECT_PATTERNS = [
  /my project is\s+(.+?)(?:\.|,|$| and)/i,
  /i (?:am )?working on\s+(.+?)(?:\.|,|$| and)/i,
  /i (?:am )?building\s+(.+?)(?:\.|,|$| and)/i,
  /مشروعي\s+(.+?)(?:\.|,|$| و)/i,
  /اشتغل\s+(.+?)(?:\.|,|$| و)/i,
];

const DIRECT_PREFERENCE_PATTERNS = [
  /i prefer\s+(.+?)(?:\.|,|$| and)/i,
  /i like\s+(.+?)(?:\.|,|$| and)/i,
  /i love\s+(.+?)(?:\.|,|$| and)/i,
  /احب\s+(.+?)(?:\.|,|$| و)/i,
  /افضل\s+(.+?)(?:\.|,|$| و)/i,
];

function extractDirectMemory(userMessage) {
  const now = new Date().toISOString();
  const memId = generateMemoryId();

  for (const p of DIRECT_NAME_PATTERNS) {
    const m = userMessage.match(p);
    if (m && m[1] && m[1].trim().length > 0 && m[1].trim().length < 50) {
      let name = m[1].trim().replace(/[.,!?;]$/g, '').trim();
      if (isForbiddenMemory(name) || !isValidPersonName(name)) continue;
      const wordCount = name.split(/\s+/).length;
      if (wordCount > 4) continue;
      const lowered = name.toLowerCase();
      if (lowered === 'this' || lowered === 'that' || lowered === 'it') continue;
      if (lowered.includes('my')) continue;
      const isArabicIntro = /^[اأإآ]/u.test(m[0]) && /^(أنا|انا)/.test(m[0]);
      if (isArabicIntro && wordCount > 1) continue;
      return [{
        type: 'person',
        title: name,
        summary: `User's name is ${name}.`,
        tags: ['name', 'user'],
        sensitivity: 'normal',
        shouldSave: true,
        needsConfirmation: false,
        longTerm: true,
        id: memId,
        created: now,
        updated: now,
        source: 'direct_extract',
      }];
    }
  }

  for (const p of DIRECT_PROJECT_PATTERNS) {
    const m = userMessage.match(p);
    if (m && m[1] && m[1].trim().length > 0) {
      const project = m[1].trim().replace(/[.,!?;]$/g, '').trim();
      if (isForbiddenMemory(project)) continue;
      return [{
        type: 'project',
        title: project,
        summary: `User is working on ${project}.`,
        tags: ['project', 'user'],
        sensitivity: 'normal',
        shouldSave: true,
        needsConfirmation: false,
        longTerm: true,
        id: generateMemoryId(),
        created: now,
        updated: now,
        source: 'direct_extract',
      }];
    }
  }

  for (const p of DIRECT_PREFERENCE_PATTERNS) {
    const m = userMessage.match(p);
    if (m && m[1] && m[1].trim().length > 0) {
      const pref = m[1].trim().replace(/[.,!?;]$/g, '').trim();
      if (isForbiddenMemory(pref)) continue;
      return [{
        type: 'preference',
        title: pref,
        summary: `User prefers ${pref}.`,
        tags: ['preference', 'user'],
        sensitivity: 'normal',
        shouldSave: true,
        needsConfirmation: false,
        longTerm: true,
        id: generateMemoryId(),
        created: now,
        updated: now,
        source: 'direct_extract',
      }];
    }
  }

  return [];
}

module.exports = {
  shouldSaveMemory,
  classifyMemoryType,
  isSensitiveMemory,
  isForbiddenMemory,
  isValidPersonName,
  needsConfirmation,
  shouldForgetMemory,
  extractForgetTarget,
  isExplicitSave,
  extractDirectMemory,
  generateMemoryId,
  MEMORY_TYPES,
  SAVE_TRIGGERS,
  FORGET_TRIGGERS,
};
