const MAX_CHUNK_LENGTH = 1800;

function chunkMarkdownDoc(doc) {
  const lines = doc.content.split('\n');
  const chunks = [];
  let currentHeading = null;
  let currentLines = [];

  function flush() {
    const text = currentLines.join('\n').trim();
    if (!text) return;

    if (text.length <= MAX_CHUNK_LENGTH) {
      chunks.push({
        key: doc.key,
        heading: currentHeading,
        content: text,
        tags: doc.tags,
      });
      return;
    }

    const paras = text.split(/\n\n+/);
    let subChunk = '';
    for (const para of paras) {
      if ((subChunk + '\n\n' + para).trim().length > MAX_CHUNK_LENGTH && subChunk) {
        chunks.push({
          key: doc.key,
          heading: currentHeading,
          content: subChunk.trim(),
          tags: doc.tags,
        });
        subChunk = para;
      } else {
        subChunk = subChunk ? subChunk + '\n\n' + para : para;
      }
    }
    if (subChunk.trim()) {
      chunks.push({
        key: doc.key,
        heading: currentHeading,
        content: subChunk.trim(),
        tags: doc.tags,
      });
    }
  }

  for (const line of lines) {
    const headingMatch = line.match(/^(#{1,3})\s+(.+)/);
    if (headingMatch) {
      flush();
      currentLines = [line];
      currentHeading = headingMatch[2].trim();
    } else {
      currentLines.push(line);
    }
  }
  flush();

  return chunks;
}

module.exports = { chunkMarkdownDoc };
