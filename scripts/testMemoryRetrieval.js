const dotenv = require('dotenv');
dotenv.config();
const { appendMemory, deleteMemoryByTitle } = require('../memory/memoryStore');
const { getRelevantMemories, invalidateMemoryCache } = require('../memory/memoryRetriever');

(async () => {
  /* Save a test person memory */
  await appendMemory({
    type: 'person', title: 'TestUser', summary: "User's name is TestUser.",
    tags: ['name', 'user'], sensitivity: 'normal', source: 'test',
  });

  /* Wait for R2 write to propagate */
  await new Promise(r => setTimeout(r, 500));

  /* Invalidate retriever cache so it re-fetches from R2 */
  invalidateMemoryCache();

  console.log('=== Test 1: Greeting (no keyword overlap) ===');
  const r1 = await getRelevantMemories('شلونك', 5);
  console.log('Results:', r1.length);
  r1.forEach(c => console.log(' -', c.type, c.title, '(score:', c.score.toFixed(2), ')'));

  const hasPerson = r1.some(c => c.type === 'person' && c.title === 'TestUser');
  console.log('Person included:', hasPerson ? 'YES' : 'FAIL');

  console.log('\n=== Test 2: Name keyword overlap ===');
  const r2 = await getRelevantMemories('what is my name', 5);
  console.log('Results:', r2.length);
  r2.forEach(c => console.log(' -', c.type, c.title, '(score:', c.score.toFixed(2), ')'));

  /* Cleanup */
  await deleteMemoryByTitle('TestUser');
  invalidateMemoryCache();

  console.log('\n' + (hasPerson ? 'PASS: Person memory always included' : 'FAIL: Person memory missing'));
})();
