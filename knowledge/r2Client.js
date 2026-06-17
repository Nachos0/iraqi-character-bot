const { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

let client = null;

function getConfig() {
  return {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: process.env.R2_BUCKET_NAME || 'iraqi-bot-knowledge',
  };
}

function getClient() {
  if (!client) {
    const cfg = getConfig();
    if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey) {
      throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY must be set');
    }
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
  }
  return client;
}

async function streamToString(stream) {
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf-8');
}

async function listMarkdownObjects(prefix = '') {
  const cfg = getConfig();
  const cmd = new ListObjectsV2Command({
    Bucket: cfg.bucket,
    Prefix: prefix,
  });
  const result = await getClient().send(cmd);
  return (result.Contents || []).map((obj) => obj.Key);
}

async function getMarkdownObject(key) {
  const cfg = getConfig();
  const cmd = new GetObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
  });
  const result = await getClient().send(cmd);
  const content = await streamToString(result.Body);
  return {
    key,
    content,
    updatedAt: result.LastModified?.toISOString() || new Date().toISOString(),
    size: result.ContentLength || content.length,
  };
}

async function putMarkdownObject(key, content) {
  const cfg = getConfig();
  const cmd = new PutObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
    Body: content,
    ContentType: 'text/markdown',
  });
  await getClient().send(cmd);
  return { key, success: true };
}

async function deleteMarkdownObject(key) {
  const cfg = getConfig();
  const cmd = new DeleteObjectCommand({
    Bucket: cfg.bucket,
    Key: key,
  });
  await getClient().send(cmd);
  return { key, success: true };
}

module.exports = {
  getClient,
  listMarkdownObjects,
  getMarkdownObject,
  putMarkdownObject,
  deleteMarkdownObject,
};
