# Local Iraqi Gemma Android App Plan

## Goal
Build a fully local Android app that runs a Gemma model on the phone, uses a rough Iraqi personality, and has visible, editable, reliable memory. The APK should stay small and install the model after the app is already on the phone.

## Hard Requirements
- No cloud chat API.
- No cloud memory storage.
- Model file is downloaded or side-loaded onto the phone after APK install.
- Chat, memory extraction, memory search, and memory editing work offline.
- User can view, add, edit, pin, and delete memories.
- Core memories like name and preferred personality are always injected into prompts.

## Recommended Stack
- React Native with Expo for the app shell and fast APK iteration.
- Kotlin native module for LiteRT-LM/Gemma inference.
- Expo SQLite for local memory storage.
- Expo FileSystem for model install/download/storage.
- Jetpack/Android native code only where model runtime requires it.

## App Screens
1. Chat
   - Message list.
   - Rough Iraqi bot personality.
   - Memory event chips under replies.
   - Works only after local model is installed.

2. Memory
   - Core Profile, People, Preferences, Projects, Situations, Timeline, Private Notes.
   - Add/edit/delete/pin/private controls.
   - Search and filter.
   - Shows exactly what the bot can remember.

3. Model
   - Shows model install status.
   - Lets user install model after APK install.
   - Shows file size, storage path, version, progress, and errors.
   - Supports side-loaded model path later.

4. Settings
   - Roughness level.
   - Max memories injected.
   - Reset local model.
   - Export/delete all memories.

## Model Install Flow
```text
APK installed
App opens
Check local model metadata
If missing, show Model screen
User taps Install Model
Download or side-load model files
Verify checksum
Save metadata locally
Initialize native Gemma runtime
Enable Chat screen
```

## Local Storage
Model files:
```text
<app documents>/models/gemma/
```

Metadata:
```json
{
  "id": "gemma-local",
  "displayName": "Gemma Local",
  "version": "1.0.0",
  "installedAt": 1781690000000,
  "modelPath": "...",
  "checksum": "..."
}
```

## Memory Layers
1. Core memory
   - Always injected.
   - User name, nickname, style preferences, pinned facts.

2. Relevant memory
   - Top memories from local search.
   - Projects, people, situations, preferences.

3. Recent chat
   - Last 10 to 20 turns.

4. Conversation summaries
   - Old chats compressed into local summaries.

## Prompt Builder
```text
IRAQI PERSONALITY
You are a rough Iraqi character. Speak natural Iraqi Arabic when the user does.
Use casual curse words and rough slang when it fits.
Do not use hate, threats, sectarian insults, family insults, or sexual harassment.
Roast the situation, bug, or plan, not the user's dignity.

CORE MEMORY
{always injected pinned/core memories}

RELEVANT MEMORY
{top local memories}

RECENT CHAT
{recent messages}

USER MESSAGE
{message}
```

## Memory Rules
- `type = core` and `pinned = true` memories always go into prompt.
- User name must be saved as core memory, not only as search memory.
- Memory extraction starts rule-based for reliability.
- Local LLM extraction can be added after the native model bridge is stable.
- Sensitive memories require confirmation.
- User can edit or delete anything in the Memory screen.

## Implementation Phases
1. React Native shell
   - Chat, Memory, Model screens.
   - Local SQLite schema.
   - Prompt builder.
   - Rule-based memory extraction.

2. Model installer
   - Download/side-load UI.
   - Metadata.
   - Checksum verification.
   - Local file management.

3. Native Gemma runtime
   - Kotlin LiteRT-LM bridge.
   - Streaming token callbacks.
   - Runtime warm-up and unload.

4. APK build
   - EAS or Gradle build.
   - Test on physical Android device.
   - Verify offline operation.

5. Polish
   - Memory editing UX.
   - Export/import local memories.
   - Better retrieval ranking.
   - Performance tuning.

## Current Code Status
The `mobile/` folder contains the React Native app shell, local SQLite memory layer, model install screen, prompt builder, and runtime interface. The actual Gemma inference bridge is intentionally isolated in `src/services/localGemmaRuntime.ts` so it can be replaced by the Kotlin LiteRT-LM bridge without rewriting the app.
