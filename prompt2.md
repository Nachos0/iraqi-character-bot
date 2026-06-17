Modify the current Iraqi Character Bot to show visible memory save/update status inside the chat UI.

Do not rebuild from zero. Extend the existing personal memory system.

Goal:
When the bot saves, updates, skips, or fails to save a memory, the user must see a small visible status in the chat, like:

* “Memory updated”
* “Memory saved”
* “Memory skipped”
* “Memory needs confirmation”
* “Memory save failed”

This should prove to the user that the memory system actually worked.

Backend changes:

Update POST `/chat`.

Currently the flow is:
user message → bot reply → memory extraction → save memories → return reply

Change the response JSON to include memory metadata:

```json
{
  "reply": "bot reply",
  "memory": {
    "status": "saved|updated|skipped|needs_confirmation|failed",
    "savedCount": 1,
    "updatedCount": 0,
    "skippedCount": 0,
    "needsConfirmationCount": 0,
    "message": "Memory updated",
    "items": [
      {
        "type": "person",
        "title": "Ali",
        "summary": "User’s brother Ali is a senior backend developer.",
        "action": "saved"
      }
    ]
  }
}
```

Memory status rules:

1. If one or more new memories are saved:

```js
status = "saved"
message = "Memory saved"
```

2. If an existing memory is updated:

```js
status = "updated"
message = "Memory updated"
```

3. If no memory is worth saving:

```js
status = "skipped"
message = "No memory saved"
```

4. If a sensitive memory needs user confirmation:

```js
status = "needs_confirmation"
message = "Memory needs confirmation"
```

5. If memory extraction or R2 save fails:

```js
status = "failed"
message = "Memory save failed"
```

Important:
Memory failure must not break the chat reply. The user should still receive the bot answer.

Update memory saving logic:

* `extractMemoryCandidates()` should return candidates.
* `appendMemory()` should return saved memory item with type/title/summary/action.
* If memory already exists and is updated, return action `"updated"`.
* If skipped, include reason if useful.
* If sensitive and needs confirmation, return pending item.

Add memory action detection:
If user says:

* “remember that...”
* “save this...”
* “note that...”
  Then memory status should almost always be `saved` unless forbidden.

If user says:

* “forget...”
* “delete memory about...”
  Then response should include:

```json
{
  "memory": {
    "status": "updated",
    "message": "Memory deleted",
    "items": [
      {
        "title": "...",
        "action": "deleted"
      }
    ]
  }
}
```

Frontend changes:

In `public/app.js`, after receiving `/chat` response:

1. Render the bot reply as usual.
2. If `response.memory` exists, render a small memory status chip/message under the bot reply.

Memory UI examples:

For saved:

```text
🧠 Memory saved: Ali — User’s brother Ali is a senior backend developer.
```

For updated:

```text
🧠 Memory updated: Iraqi Character Bot — Added R2 markdown database decision.
```

For skipped:

```text
🧠 No memory saved.
```

But only show skipped if user explicitly asked to remember something or debug mode is enabled. Do not spam “No memory saved” after every casual chat.

For needs confirmation:

```text
🧠 Save this memory?
[Memory summary]
[Save] [Don’t save]
```

For failed:

```text
⚠️ Memory save failed. Chat still worked.
```

Add CSS:

* `.memory-chip`
* `.memory-chip.saved`
* `.memory-chip.updated`
* `.memory-chip.skipped`
* `.memory-chip.failed`
* `.memory-chip.confirmation`

Design:
Small, subtle, under the bot message.
Not huge.
Not mixed into the bot’s personality reply.
It should look like system metadata.

Add setting:
In frontend, add a toggle:
“Show memory events”
Default: ON

Store in localStorage:
`showMemoryEvents=true`

When off, do not show skipped/saved chips, except confirmation prompts.

Backend debug:
Add env var:

```env
MEMORY_DEBUG=true
```

If `MEMORY_DEBUG=true`, always return detailed memory metadata.
If false, still return memory metadata, but frontend can choose how much to show.

Add endpoint:
`GET /memory/recent?limit=10`

Return recent saved memories:

```json
{
  "items": [
    {
      "type": "project",
      "title": "Iraqi Character Bot",
      "summary": "...",
      "updated": "..."
    }
  ]
}
```

Add frontend admin/debug button:
“Show recent memories”
This calls `/memory/recent?limit=10` and displays the last saved memories.

Important UX:
The memory status should not be spoken by the Iraqi bot as part of the reply.
Bad:
Bot says: “خويه تمام حفظت الذاكرة...”

Good:
Bot reply:
“تمام خويه، ثبتت.”
Below it, system chip:
“🧠 Memory saved: Bot preference — User wants Iraqi authenticity over usefulness.”

Testing:

Test 1:
User:
“Remember that my brother Ali is a senior backend developer.”

Expected bot reply:
Short Iraqi reply.

Expected chip:
“🧠 Memory saved: Ali — User’s brother Ali is a senior backend developer.”

Test 2:
User:
“What do you remember about Ali?”

Expected:
Bot uses saved memory.

Test 3:
User:
“Forget Ali.”

Expected chip:
“🧠 Memory updated: deleted Ali memory.”

Test 4:
User:
“شلونك؟”

Expected:
No memory chip unless debug mode is on.

Implement this cleanly without breaking the chat, R2 markdown database, learning corrections, output guard, or Iraqi behavior engine.
