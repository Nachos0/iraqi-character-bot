# Iraqi Local Mobile

React Native Android app shell for a fully local Iraqi Gemma bot.

## What Works Now
- Expo React Native app with Chat, Memory, Model, and Settings tabs.
- Local SQLite memory database.
- Visible memory manager with add/edit/delete/pin/private controls.
- Core memories are always injected into prompts.
- Rule-based memory extraction for names, preferences, and explicit remember commands.
- Model install/download metadata flow.
- Local Gemma runtime interface isolated in `src/services/localGemmaRuntime.ts`.

## What Still Needs Native Work
The app does not yet run Gemma inference. The placeholder in `src/services/localGemmaRuntime.ts` must be replaced with a Kotlin native bridge for LiteRT-LM/Gemma.

## Run
```bash
npm install
npm start
```

Then open on a physical Android device or emulator.

## Build APK
```bash
npm run build:apk
```

The APK should not bundle model weights. The Model tab installs or records the local model after app install.

## Key Files
- `../docs/LOCAL_ANDROID_APP_PLAN.md`
- `App.tsx`
- `src/screens/ChatScreen.tsx`
- `src/screens/MemoryScreen.tsx`
- `src/screens/ModelScreen.tsx`
- `src/storage/database.ts`
- `src/services/promptBuilder.ts`
- `src/services/localGemmaRuntime.ts`
