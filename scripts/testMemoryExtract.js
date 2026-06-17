const dotenv = require('dotenv');
dotenv.config();
const OpenAI = require('openai');
const { extractMemoryCandidates } = require('../memory/memoryExtractor');
const { extractDirectMemory } = require('../memory/memoryPolicy');

const openai = new OpenAI({
  apiKey: process.env.GOOGLE_API_KEY || process.env.GROQ_API_KEY || 'placeholder',
  baseURL: process.env.API_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta/openai/',
});

const tests = [
  'my name is John',
  'I am Ahmed',
  'call me Ali',
  'اسمي حسين',
  'ادعي كريم',
  "i'm Sarah",
  'remember that my name is Omar',
  'my name is محمد',
];

(async () => {
  console.log('=== Direct Extraction Test ===');
  for (const msg of tests) {
    const direct = extractDirectMemory(msg);
    if (direct.length > 0) {
      console.log('OK:  ', msg, '->', direct[0].title, '(' + direct[0].type + ')');
    } else {
      console.log('FAIL:', msg, '-> no match');
    }
  }

  console.log('\n=== LLM Extraction Test (one message) ===');
  const candidates = await extractMemoryCandidates(
    'my name is Ahmed',
    'شلونك احمد!',
    openai,
    process.env.MODEL_NAME || 'gemma-4-26b-a4b-it'
  );
  console.log('Candidates:', candidates.length);
  candidates.forEach(c => console.log(' -', c.type, c.title, '| action:', c.action || 'pending'));
})();
