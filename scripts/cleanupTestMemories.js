const dotenv = require('dotenv');
dotenv.config();
const { deleteMemoryByTitle } = require('../memory/memoryStore');
const titles = ['مصطفى', "User's name", 'Mustafa', 'User Introduction', 'TestUser', 'User', 'Test'];
(async () => {
  for (const t of titles) {
    const r = await deleteMemoryByTitle(t);
    if (r.success) console.log('Deleted:', t);
  }
  console.log('Cleanup done');
})();
