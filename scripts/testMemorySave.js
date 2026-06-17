const dotenv = require('dotenv');
dotenv.config();
const { appendMemory, deleteMemoryByTitle } = require('../memory/memoryStore');

(async () => {
  console.log('Testing memory save...');
  try {
    const result = await appendMemory({
      type: 'person',
      title: 'TestUser',
      summary: 'Test user for debugging.',
      tags: ['test'],
      sensitivity: 'normal',
      source: 'test',
    });
    console.log('Save result:', JSON.stringify(result, null, 2));

    const result2 = await appendMemory({
      type: 'person',
      title: 'TestUser',
      summary: 'Test user with updated info.',
      tags: ['test', 'updated'],
      sensitivity: 'normal',
      source: 'test',
    });
    console.log('Update result:', JSON.stringify(result2, null, 2));

    const del = await deleteMemoryByTitle('TestUser');
    console.log('Delete result:', JSON.stringify(del, null, 2));
  } catch (err) {
    console.error('ERROR:', err.message);
    console.error(err.stack);
  }
})();
