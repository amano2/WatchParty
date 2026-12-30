<div align="center">

# 🎬 Watch Party

**Private, zero-account watch parties hosted straight from your PC.**  
Upload a local movie, share one link, and watch in frame-tight sync over TCP.

<p>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/Node.js-20.11%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" /></a>
  <a href="https://react.dev/"><img src="https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 18" /></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" /></a>
  <a href="https://tailwindcss.com/"><img src="https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" /></a>
  <a href="https://ffmpeg.org/"><img src="https://img.shields.io/badge/FFmpeg-720p_HLS-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg HLS" /></a>
</p>

<p>
  <a href="#-features">Features</a> •
  <a href="#-architecture">Architecture</a> •
  <a href="#-quick-start">Quick Start</a> •
  <a href="#-keyboard-shortcuts">Shortcuts</a> •
  <a href="#-protocol--api">API &amp; Protocol</a> •
  <a href="#-testing">Testing</a>
</p>

</div>

---

## ✨ Why Watch Party?

Screen sharing a movie over a voice call re-compresses the picture, drops audio, and stutters whenever the host's upload dips. Watch Party serves **720p HLS segments over HTTP/TCP** and coordinates playback via **WebSockets**—so everyone watches crisp video in sync while talking on whatever call app they already use.

> [!TIP]
> **Zero cloud cost, zero accounts, zero tracking.** Rooms live in memory, media lives in `server/media/<roomId>/`, and deleting that folder removes everything.

---

## 🚀 Features

<table>
  <tr>
    <td width="50%">
      <h3>🎯 Server-Owned Sync</h3>
      Clients send intents (<code>play</code>, <code>pause</code>, <code>seek</code>) and apply server state. Clock offset is estimated via 5-ping lowest-RTT sampling on connect and refreshed every 30 s.
    </td>
    <td width="50%">
      <h3>⚡ Smooth Drift Correction</h3>
      Playback nudges gently at <code>0.95×</code> / <code>1.05×</code> for <code>0.05–0.5 s</code> drift and hard-seeks only above <code>0.5 s</code>, with <code>500 ms</code> echo suppression.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>⏸️ Buffer-Aware Holds</h3>
      If any viewer stalls, playback pauses for everyone (<em>"Waiting for N viewer(s) to catch up"</em>) and resumes together—with a <code>20 s</code> safety valve so one dead tab can't freeze the room.
    </td>
    <td width="50%">
      <h3>🔐 Host Controls &amp; Lock</h3>
      Each room issues a 24-byte <code>hostKey</code> stored in <code>sessionStorage</code>. Only the host can upload/replace movies or toggle the <strong>Host only / Anyone controls</strong> lock.
    </td>
  </tr>
  <tr>
    <td width="50%">
      <h3>🎞️ Automatic 720p HLS</h3>
      Uploads are transcoded by <code>ffmpeg</code> to H.264/AAC HLS capped at <code>720p</code> and <code>2.5 Mbps</code> (<code>6 s</code> segments) so a typical home upload handles 2–4 viewers smoothly.
    </td>
    <td width="50%">
      <h3>🌐 One-Click Tunnel Sharing</h3>
      When <code>cloudflared</code> is on <code>PATH</code>, the server opens a quick tunnel and updates <strong>Copy link</strong> to share the public <code>https://*.trycloudflare.com</code> URL automatically.
    </td>
  </tr>
</table>

---

## 🏗️ Architecture

```mermaid
flowchart LR
    Host["🖥️ Host Browser<br/>http://localhost:3000"] -- "POST /api/rooms<br/>POST /upload/:roomId" --> Server["⚙️ Node.js Server<br/>HTTP + WS (:3000)"]
    Server -- "ffmpeg (720p HLS)" --> Media["📁 server/media/&lt;roomId&gt;/<br/>index.m3u8 + seg*.ts"]
    Tunnel["🌐 cloudflared / Tailscale"] <-- "HTTP + WS (/ws)" --> Server
    Viewers["👥 Friend Browsers<br/>hls.js / Safari HLS"] <-- "HTTPS + WSS" --> Tunnel
```

### Room Lifecycle

```mermaid
stateDiagram-v2
    [*] --> empty
    empty --> uploading: Host POST /upload/:roomId
    uploading --> processing: Upload stream complete (202)
    uploading --> error: Connection lost / invalid
    processing --> ready: ffmpeg exit 0
    processing --> error: ffmpeg non-zero exit
    ready --> uploading: Host uploads replacement
    error --> uploading: Host retries upload
```

---

## 📦 Prerequisites

| Requirement | Status | Purpose |
| :--- | :--- | :--- |
| **[Node.js](https://nodejs.org/) `20.11+`** | Required | Runs the HTTP/WebSocket server & Vite client build |
| **[FFmpeg](https://ffmpeg.org/)** on `PATH` | Required for uploads | Transcodes uploaded video files to 720p HLS |
| **[cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)** on `PATH` | Optional | Generates a public `https://*.trycloudflare.com` share link |

---

## ⚡ Quick Start

### 1. Start with one command

<table>
  <tr>
    <th>Windows (PowerShell)</th>
    <th>macOS / Linux</th>
  </tr>
  <tr>
    <td>

```powershell
.\scripts\start.ps1
```

  </td>
    <td>

```bash
chmod +x scripts/start.sh
./scripts/start.sh
```

  </td>
  </tr>
</table>

<details>
<summary>🛠️ Or install &amp; run manually</summary>

```bash
# 1. Install server dependencies
cd server && npm install

# 2. Install & build the React client
cd ../client && npm install && npm run build

# 3. Start the server (http://localhost:3000)
cd ../server && node index.js
```

</details>

### 2. Host a party

1. Open `http://localhost:3000` on the host PC and click **Create room**.
2. Drop or browse a video file to upload and transcode.
3. Click **Copy link** in the top bar and send it to friends.

> [!IMPORTANT]
> **Always upload from `http://localhost:3000`.** Cloudflare quick tunnels enforce an upload body-size limit, and Cloudflare's CDN restricts serving large video payloads inconsistently—for the most dependable stream, share over [Tailscale](https://tailscale.com/). Set `ENABLE_TUNNEL=0` to disable auto-tunneling, or `PUBLIC_URL=https://...` to override the share origin.

---

## ⌨️ Keyboard Shortcuts

| Key | Action | Scope |
| :---: | :--- | :--- |
| <kbd>Space</kbd> | Play / Pause | Synced to room |
| <kbd>←</kbd> / <kbd>→</kbd> | Seek `-5 s` / `+5 s` | Synced to room |
| <kbd>F</kbd> | Toggle fullscreen | Local |
| <kbd>M</kbd> | Mute / Unmute | Local only |

---

## 📡 Protocol & API

<details>
<summary>View HTTP endpoints &amp; WebSocket messages</summary>

### HTTP Endpoints

| Method | Path | Description |
| :--- | :--- | :--- |
| `GET` | `/api/config` | Returns `{ shareOrigin }` for the active tunnel or `PUBLIC_URL` |
| `POST` | `/api/rooms` | Creates a room and returns `201 { roomId, hostKey }` |
| `POST` | `/upload/:roomId` | Streams raw `video/*` body (requires `x-host-key`), returns `202` |
| `GET` | `/media/:roomId/*` | Serves `index.m3u8` and `segNNNN.ts` HLS segments |

### WebSocket (`/ws`)

- **Client → Server**: `join`, `ping`, `play`, `pause`, `seek`, `buffering`, `lock`
- **Server → Client**: `state` (includes `playing`, `position`, `updatedAt`, `status`, `held`, `locked`, `holdCount`, `viewerCount`), `pong`, `error`
- **Rate limit**: 10 control messages per 2 s per client

</details>

---

## 📂 Project Structure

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

## 🧪 Testing

```bash
# Server syntax check + unit & WebSocket integration tests
node --check server/index.js
cd server && npm test

# Client unit tests + TypeScript & Vite production build
cd client && npm test && npm run build
```
