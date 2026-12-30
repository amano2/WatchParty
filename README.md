# Watch Party

[![Node.js](https://img.shields.io/badge/Node.js-20.11%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![HLS](https://img.shields.io/badge/Video-720p_HLS-8B7CFF)](https://developer.apple.com/streaming/)

A private, self-hosted watch-party web app. The host uploads a movie from their PC, the server transcodes it to 720p HLS, and friends open a single link to watch in sync over TCP—no accounts, no chat, no voice, no database.

---

## Highlights

- **Server-owned playback state**: Play, pause, and seek intents go through a single WebSocket source of truth (`/ws`).
- **Clock-offset & drift correction**: 5-ping lowest-RTT clock sync on connect (refreshed every 30 s), smooth `0.95x`/`1.05x` rate nudging for small drift, and hard seek when drift exceeds `0.5 s`.
- **Buffer-aware holds**: If a viewer stalls, playback pauses for everyone (`Waiting for N viewer(s) to catch up`) and resumes together once buffered, with a `20 s` safety valve so a dead connection cannot freeze the room.
- **Host controls**: Per-room `hostKey` (stored in `sessionStorage`) gates video uploads and an optional **Host only / Anyone controls** lock.
- **720p HLS transcoding**: `ffmpeg` caps output at `720p` / `2500 kbps` (`6 s` segments) for smooth streaming from a home connection.
- **Cloudflare Quick Tunnel support**: Automatically spawns `cloudflared tunnel --url http://localhost:3000` when available so **Copy link** shares the public `https://*.trycloudflare.com` URL while the host uploads from `http://localhost:3000`.
- **Dark liquid-glass UI**: Built with React, Vite, Tailwind CSS, `hls.js`, and `lucide-react` with full keyboard shortcuts and accessibility support.

---

## Architecture

```mermaid
flowchart LR
    Host["Host Browser (http://localhost:3000)"] -- "POST /api/rooms\nPOST /upload/:roomId" --> Server["Node Server (:3000)"]
    Server -- "ffmpeg (720p HLS)" --> Media["server/media/&lt;roomId&gt;/\nindex.m3u8 + seg*.ts"]
    Tunnel["cloudflared / Tailscale"] <-- "HTTP + WS (/ws)" --> Server
    Viewers["Friend Browsers"] <-- "HTTPS / WSS" --> Tunnel
```

---

## Prerequisites

| Tool | Required | Purpose |
|---|---|---|
| [Node.js](https://nodejs.org/) `20.11+` | Yes | Runs the HTTP/WebSocket server and client build |
| [ffmpeg](https://ffmpeg.org/) on `PATH` | Yes (for uploads) | Transcodes uploaded video files to 720p HLS |
| [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) on `PATH` | Optional | Exposes a public `https://*.trycloudflare.com` share link |

---

## Quick Start

### Windows (PowerShell)

```powershell
.\scripts\start.ps1
```

### macOS / Linux

```bash
chmod +x scripts/start.sh
./scripts/start.sh
```

Or run manually:

```bash
cd server && npm install
cd ../client && npm install && npm run build
cd ../server && node index.js
```

1. Open `http://localhost:3000` on the host PC and click **Create room**.
2. Drop or select a video file to upload and transcode (always upload from `http://localhost:3000` to avoid tunnel body-size limits).
3. Click **Copy link** and send the URL to friends.

> [!NOTE]
> **Cloudflare Quick Tunnels**: Set `ENABLE_TUNNEL=0` to disable automatic `cloudflared` startup, or `PUBLIC_URL=https://...` if running a tunnel separately. Note that Cloudflare's CDN restricts serving large video payloads inconsistently; for the most reliable streaming, use [Tailscale](https://tailscale.com/).

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `Space` | Play / Pause |
| `←` / `→` | Seek `-5 s` / `+5 s` |
| `F` | Toggle fullscreen |
| `M` | Mute / Unmute (local only) |

---

## Project Structure

```text
WatchParty/
├─ server/
│  ├─ index.js            # HTTP API, HLS media serving, WebSocket /ws server
│  ├─ lib/
│  │  ├─ rooms.js         # In-memory rooms, disk recovery, buffer-hold state
│  │  ├─ sync.js          # Pure position math, room ID & hostKey helpers
│  │  ├─ transcode.js     # ffmpeg 720p HLS child process
│  │  └─ tunnel.js        # Optional cloudflared quick tunnel runner
│  └─ test/               # Unit & WebSocket integration tests
├─ client/
│  └─ src/
│     ├─ App.tsx          # Home & Room screens
│     ├─ components/      # TopBar, PlayerStage, ControlBar, UploadDropzone, ProgressRing
│     ├─ hooks/           # useRoomSocket, useClockOffset, useSyncedPlayer
│     └─ lib/sync.ts      # Pure clock-offset & drift decision math
├─ scripts/               # start.ps1 and start.sh
└─ files/                 # Product, technical, schema, and UI/UX specs
```

---

## Testing

```bash
# Server syntax check & unit/integration tests
node --check server/index.js
cd server && npm test

# Client unit tests & production build
cd client && npm test && npm run build
```
