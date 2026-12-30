# Watch Party

Private watch-party web app. A host uploads a movie from their own PC; friends open a link and watch it in sync. TCP only (HLS over HTTP, WebSocket for sync). No voice, no chat, no accounts.

## Read first
- `docs/PRD.md` what and why
- `docs/TRD.md` architecture, sync algorithm, ffmpeg command
- `docs/UI_UX.md` screens, states, design tokens
- `docs/SCHEMA.md` room state, HTTP API, WebSocket protocol

## Setup
```
cd server && npm install && node index.js      # needs Node 20.11+ and ffmpeg on PATH
```
Client (once created): `cd client && npm install && npm run dev`.

Design skills for the UI work (run once in the repo):
```
npx skills add https://github.com/anthropics/skills --skill frontend-design
npx skills add https://github.com/leonxlnx/taste-skill --skill design-taste-frontend
```

## Stack
- Server: Node, `ws`, built-in `http`, ffmpeg child process
- Client: React 18, Vite, Tailwind CSS, hls.js, lucide-react
- State: in-memory rooms; media on disk under `server/media/` (git-ignored)

## Rules
- Server owns playback state. Clients send intents (`play`, `pause`, `seek`) and apply `state` messages. Never trust client clocks; use the offset from ping/pong.
- Keep sync logic in pure functions (position math, drift decision) so it can be unit tested.
- Do not add chat, voice, WebRTC, UDP, accounts, or a database unless the PRD changes.
- Keep dependencies minimal. Ask before adding a server dependency.
- Validate room IDs with `/^[a-z0-9-]{3,32}$/` everywhere; never build file paths from unvalidated input.
- Render user-provided strings with `textContent` or React escaping only.
- Match the visual spec in `docs/UI_UX.md`: dark liquid-glass, movie area stays clean, all states from section 4 implemented.
- Use typographic apostrophes and real copy in the UI; no lorem ipsum.

## Conventions
- JavaScript for the server (ESM), TypeScript for the client.
- Small files, one concern each. Comments explain why, not what.
- Commit messages: imperative, under 72 chars.

## Definition of done
- Two browser windows stay within 0.5 s of each other for 10 minutes of playback.
- A throttled third window causes a hold and then a clean resume (once F8 exists).
- Upload, processing, ready, and error states all render correctly.
- No console errors; `node --check` and the client build pass.

## Build order
1. 720p transcode cap and `scripts/start.sh`
2. React + Tailwind client with all UI states
3. Buffer-aware sync
4. Host key and controls lock
