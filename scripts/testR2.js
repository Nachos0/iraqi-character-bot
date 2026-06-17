const dotenv = require('dotenv');
dotenv.config();
const { listMarkdownObjects } = require('../knowledge/r2Client');

(async () => {
  try {
    const keys = await listMarkdownObjects('');
    console.log('Success! Keys found:', keys.length);
    keys.forEach(k => console.log(' -', k));
  } catch (err) {
    console.error('R2 Error name:', err.name);
    console.error('R2 Error message:', err.message);
    console.error('R2 Error code:', err.Code || err.code);
    if (err.$metadata) console.error('HTTP Status:', err.$metadata.httpStatusCode);
    if (err.Code === 'NoSuchBucket') {
      console.error('>>> Bucket does not exist. Create "iraqi-bot-knowledge" in Cloudflare dashboard.');
    }
    if (err.code === 'ENOTFOUND' || err.code === 'ECONNREFUSED') {
      console.error('>>> Network error. Check your internet or R2_ACCOUNT_ID.');
    }
    if (err.name === 'CredentialsProviderError') {
      console.error('>>> Credential error. Check R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.');
    }
  }
})();
