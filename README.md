# Iraqi Character Bot

I built this to chat in Iraqi Arabic. The part I found interesting was memory. When the bot picks up a detail it could remember, you get to review it and choose what to save.

## Install

```
npm install
```

## Setup

Copy `.env.example` to `.env` and fill in your API key:

```
cp .env.example .env
```

### Required env vars

| Variable | Description | Default |
|---|---|---|
| `GOOGLE_API_KEY` | Your Google AI Studio / Gemini API key | - |
| `API_BASE_URL` | Base URL for the API provider | `https://generativelanguage.googleapis.com/v1beta/openai/` |
| `MODEL_NAME` | Model to use | `gemma-4-26b-a4b-it` |

### Using a different provider

This bot uses the OpenAI-compatible chat completions API. For Google Gemma 4, use:

```
GOOGLE_API_KEY=your_google_ai_studio_api_key
API_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
MODEL_NAME=gemma-4-26b-a4b-it
```

Google also supports `gemma-4-31b-it`, but `gemma-4-26b-a4b-it` was more reliable in this bot during testing. If you want to use a different provider that supports OpenAI-compatible chat completions (e.g., Together AI, OpenRouter, etc.), change `API_BASE_URL`, `MODEL_NAME`, and the API key accordingly. `GROQ_API_KEY` is still accepted as a backward-compatible fallback.

## Cloudflare R2 Markdown Database

The bot can load its personality from markdown files stored in Cloudflare R2.

## Vector Memory

Small memories are also embedded into a lightweight local vector store at `memory/vector-memory.json`. This helps the bot recall names, preferences, projects, and small facts semantically instead of only matching exact words.

```
ENABLE_VECTOR_MEMORY=true
VECTOR_MEMORY_LONG_TERM_ONLY=true
EMBEDDING_MODEL=gemini-embedding-001
EMBEDDING_DIMENSIONS=768
```

Only long-term memories are embedded by default: names, relationships, preferences, projects, stable context, important recurring situations, and explicit "remember/save this" facts. Temporary moods, one-off questions, private notes, and sensitive memories are skipped unless explicitly marked as long-term.

The readable markdown memory files remain the source of truth. The vector store is an index for better retrieval and can be rebuilt by saving memories again.

## Report Curse Mode

For adult/report testing of rough Iraqi wording, set:

```
DISABLE_CURSE_FILTER=true
```

This disables the small direct-curse phrase filter used by Direct Friend Roast Mode. Hard safety guards remain active for family, sexual, sectarian/religious, protected-identity, body/disability/poverty, and threat-style abuse.

### Setup

1. Create a Cloudflare R2 bucket (e.g. `iraqi-bot-knowledge`).
2. Create R2 API access keys (read/write).
3. Add these to your `.env`:

```
R2_ACCOUNT_ID=your_account_id
R2_ACCESS_KEY_ID=your_access_key
R2_SECRET_ACCESS_KEY=your_secret_key
R2_BUCKET_NAME=iraqi-bot-knowledge
ENABLE_R2_KNOWLEDGE=true
ADMIN_TOKEN=your_admin_password
```

4. Upload seed markdown files:

```
npm run upload:seed-md
```

5. Start the server:

```
node server.js
```

6. Open [http://localhost:3000/admin.html](http://localhost:3000/admin.html)
7. Enter your admin token.
8. Click **List Files** to verify files loaded.
9. Click **Refresh Cache** after changes.
10. The chatbot will use R2 markdown files as personality memory.

### How it works

- Markdown files in R2 are cached in memory (default TTL: 300 seconds).
- For each chat message, relevant chunks are retrieved by keyword overlap.
- Chunks from personality, phrase bank, slang, examples, and rules files are injected into the system prompt.
- The bot treats R2 markdown as personality memory — it shapes tone, dialect, sarcasm, and response style.

## Run

```
node server.js
```

Open [http://localhost:3000](http://localhost:3000)

## Project structure

```
├── package.json
├── server.js
├── personality.js
├── knowledge/
│   ├── r2Client.js
│   ├── markdownStore.js
│   ├── markdownChunker.js
│   ├── markdownRetriever.js
│   └── knowledgePromptBuilder.js
├── memory/
│   ├── memoryPolicy.js
│   ├── memoryExtractor.js
│   ├── memoryStore.js
│   ├── memoryRetriever.js
│   └── memoryPromptBuilder.js
├── seed-md/
│   ├── personality/
│   │   ├── core.md
│   │   ├── phrase_bank.md
│   │   └── rough_slang_bank.md
│   ├── rules/
│   │   └── banned_phrases.md
│   └── examples/
│       └── character_examples.md
├── scripts/
│   └── uploadSeedMdToR2.js
├── public/
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── admin.html
├── .env.example
└── README.md
```

## Modes

- **Original** — Iraqi casual character, sarcastic and funny.
- **Rough** — default, stronger Iraqi street sarcasm with casual profanity when it fits (roasts the idea, not the person).
- **Formal** — respectful Iraqi Arabic, professional and polite.

## Learning

When a user clicks "Bad reply" (visible when admin token is stored in localStorage), the correction is sent to `POST /admin/learning/md` and appended to `/learned/learning_examples.md` in R2. After refreshing the cache, the bot will use that correction as context.

## Preventing Gibberish

The bot uses several layers to ensure it produces coherent Iraqi Arabic:

**Lower temperature by mode:**
- Original: 0.65
- Rough: 0.8
- Formal: 0.45

**Max tokens:**
- Normal replies: 250 tokens
- Explanations/plans: 350 tokens

**Strict language rules in system prompt:**
- If user writes Arabic, reply only in natural Iraqi Arabic
- No random English words unless they are allowed technical terms (API, database, code, etc.)
- Coherence rules: no word salad, no broken grammar, no invented phrases

**Output guard (`guards/outputGuard.js`):**
Every reply is validated before sending. Checks:
- Random capitalized English tokens (e.g. "Walters")
- Excessive English in Arabic replies
- Repeated words
- Incomplete/mid-sentence endings
- Too many question marks
- Nonsense phrases

**Auto-retry with repair:**
If the output guard flags a reply, the server calls the model again with a repair prompt asking it to rewrite as clean Iraqi Arabic. If the repaired reply is still bad, it returns a safe fallback response based on the conversation context.

Test the guard:
```
node scripts/testOutputGuard.js
```

## API

### POST /chat

Request:
```json
{
  "message": "user message",
  "history": [],
  "mode": "rough",
  "strength": 3
}
```

Response:
```json
{
  "reply": "bot reply",
  "pendingMemoryConfirms": []
}
```

### Admin endpoints

All admin endpoints require `Authorization: Bearer <ADMIN_TOKEN>` header.

| Method | Path | Description |
|---|---|---|
| GET | `/admin/knowledge/files` | List cached files |
| POST | `/admin/knowledge/refresh` | Refresh cache from R2 |
| GET | `/admin/knowledge/file?key=...` | Get file content |
| POST | `/admin/knowledge/file` | Upload/update file |
| DELETE | `/admin/knowledge/file` | Delete file |
| POST | `/admin/learning/md` | Append learned correction |
| POST | `/admin/memory/save` | Save a personal memory |
| POST | `/admin/memory/delete` | Delete a memory by title |
| POST | `/admin/memory/search` | Search memories by text |
| GET | `/admin/memory/list` | List all memory files |
| GET | `/admin/memory/file?type=...` | Get a memory file by type |
| POST | `/memory/confirm` | Confirm or discard a pending memory |

## Personal Memory System

The bot can learn and recall personal facts about the user across sessions, stored in `/memory/*.md` files in R2.

### Memory types

- **person** — family, friends, colleagues, roles
- **situation** — ongoing circumstances
- **timeline** — past events
- **preference** — likes, dislikes, style choices
- **project** — named projects with goals
- **open_thread** — unresolved topics to return to
- **private_note** — sensitive info saved on explicit request

### How it works

1. **Auto-extraction:** After each chat reply, the server calls the LLM to extract memory candidates from the conversation.
2. **Policy filtering:** `memoryPolicy.js` checks for forbidden patterns, sensitive content, and save triggers.
3. **Confirmation:** Sensitive memories (health, legal, relationship) require user confirmation before saving.
4. **Automatic save:** Non-sensitive memories triggered by keywords like "remember", "save this", "from now on" are saved automatically.
5. **Retrieval:** Before each chat reply, relevant memories are retrieved by keyword overlap (with type-based boosting) and injected into the system prompt.
6. **Frontend confirmation:** The chat UI shows a modal for pending memory confirmations.

### Chat response format

When memories are extracted, the response includes pending confirmations:

```json
{
  "reply": "bot reply",
  "pendingMemoryConfirms": [
    { "id": "mem_...", "title": "...", "summary": "...", "type": "person" }
  ]
}
```

### Confirmation flow

- The frontend shows a checkbox modal for each pending memory.
- The user selects what to save and clicks "Save Selected" (calls `POST /memory/confirm`).
- Skipped memories are discarded via `POST /memory/confirm` with `confirmed: false`.

### Memory in admin panel

The admin page (`/admin.html`) includes a **Personal Memory Manager** section where you can:
- List all memory files by type
- View memory file contents (opens in the markdown editor)
- Search memories by keyword
- Add new memories manually
