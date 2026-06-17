const fs = require('fs');
const path = require('path');
require('dotenv').config();
const { putMarkdownObject } = require('../knowledge/r2Client');

const SEED_DIR = path.join(__dirname, '..', 'seed-md');

async function getAllMdFiles(dir, baseDir = '') {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const nested = await getAllMdFiles(fullPath, path.join(baseDir, entry.name));
      files.push(...nested);
    } else if (entry.name.endsWith('.md')) {
      files.push({
        absolutePath: fullPath,
        r2Key: path.join(baseDir, entry.name).replace(/\\/g, '/'),
      });
    }
  }

  return files;
}

async function uploadSeedMd() {
  const files = await getAllMdFiles(SEED_DIR);

  if (!files.length) {
    console.log('No .md files found in seed-md/');
    process.exit(0);
  }

  console.log(`Found ${files.length} markdown files to upload:\n`);

  for (const file of files) {
    const content = fs.readFileSync(file.absolutePath, 'utf-8');
    try {
      await putMarkdownObject(file.r2Key, content);
      console.log(`  Uploaded: ${file.r2Key}`);
    } catch (err) {
      console.error(`  FAILED: ${file.r2Key} - ${err.message}`);
    }
  }

  console.log('\nDone.');
}

uploadSeedMd().catch((err) => {
  console.error('Upload failed:', err.message);
  process.exit(1);
});
