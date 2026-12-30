# Watch Party: Technical Requirements (TRD)

## 1. Architecture
```
Host PC (runs everything)
┌──────────────────────────────────────────────┐
│ Node server (http + ws)                      │
│  ├─ POST /upload/:room ──► ffmpeg ──► media/<room>/index.m3u8 + seg*.ts
│  ├─ GET  /media/*  (HLS files over HTTP/TCP) │
│  ├─ WS   /ws       (room state, clock sync)  │
│  └─ GET  /*        (built React client)      │
└──────────────────────────────────────────────┘
        ▲ Tailscale (or tunnel)
Viewers: browser + hls.js, WebSocket to /ws
```
Everything is TCP. No UDP, no WebRTC, no peer-to-peer.

## 2. Stack
| Layer | Choice | Reason |
|---|---|---|
| Server | Node 20.11+, `ws`, built-in `http` | tiny, already scaffolded |
| Transcode | ffmpeg (host must install) | HLS output |
| Client | React 18, Vite, Tailwind CSS | per UI_UX.md |
| Player | hls.js, native HLS on Safari | |
| State | in-memory `Map` of rooms | no DB needed for a short-lived party |

## 3. Sync design
**Server state** (single source of truth per room):
`{ playing, position, updatedAt, status, held, locked }`
Expected position at any moment: `playing && !held ? position + (now - updatedAt)/1000 : position`.

**Clock offset**: client sends 5 pings 300 ms apart on connect, then one every 30 s. It keeps the sample with the lowest RTT: `offset = server + rtt/2 - clientNow`. `serverNow() = Date.now() + offset`.

**Drift loop** (client, every 1 s, only when `status = ready`):
- drift = `video.currentTime - expected()`
- |drift| over 0.5 s: hard seek, `playbackRate = 1`
- 0.05 s to 0.5 s: `playbackRate = 0.95` (ahead) or `1.05` (behind)
- under 0.05 s: `playbackRate = 1`
- Paused: if |drift| over 0.1 s, set `currentTime = position`.

**Echo suppression**: after applying a remote change, ignore local `play/pause/seeked` events for 500 ms.

**Buffer-aware sync (F8)**:
1. Client listens for `waiting` and `playing` on the video element (and `stalled`), sends `{type:"buffering", value:true|false}`.
2. Server keeps a `Set` of buffering client IDs per room.
3. If the set becomes non-empty while `playing`, server sets `held = true`, freezes `position = expected()`, `updatedAt = now`, and broadcasts state. Clients pause locally and show "Waiting for <n> viewer(s)".
4. When the set empties, server sets `held = false`, `updatedAt = now`, broadcasts. Clients resume.
5. Safety valve: if a client stays in the set for over 20 s, drop it from the set so one dead connection cannot freeze the room.

**Autoplay policy**: `video.play()` may reject until the user interacts. Catch and show the join button.

## 4. Transcoding
```
ffmpeg -y -i source.tmp \
  -vf "scale=-2:'min(720,ih)'" \
  -c:v libx264 -preset veryfast -crf 23 -maxrate 2500k -bufsize 5000k \
  -g 144 -sc_threshold 0 -force_key_frames "expr:gte(t,n_forced*6)" \
  -c:a aac -b:a 128k -ac 2 \
  -f hls -hls_time 6 -hls_playlist_type vod -hls_flags independent_segments \
  -hls_segment_filename media/<room>/seg%04d.ts media/<room>/index.m3u8
```
- Runs as a child process; status moves `processing` to `ready` on exit code 0, else `error`.
- Delete `source.tmp` after ffmpeg exits.
- Subtitles and extra audio tracks are dropped in v1.
- Fast option for already-compatible files (H.264 + AAC): `-c copy`, skipping re-encode. Add later.

## 5. Networking and access
- Server binds `0.0.0.0:3000`. Host shares `http://<tailscale-name>:3000/?room=<id>`.
- Upload happens on `http://localhost:3000` from the host's own browser, so tunnel body limits never apply.
- WebSocket URL is derived from `location` (`ws://` or `wss://`).

## 6. Security
- Room ID: 8+ random chars of `[a-z0-9-]`; validated by regex on every entry point.
- Host key (F9): `POST /api/rooms` returns `hostKey` (random 24 bytes, base64url). Upload and `lock` messages require it. Store only in server memory and the host's `sessionStorage`.
- Path traversal: resolve and verify the file path stays under the base directory (already implemented).
- Upload limits: reject non-`video/*` and files over a configurable max (default 20 GB).
- WebSocket: ignore unknown message types, cap message size, rate-limit control messages (10 per 2 s per client).
- No CORS headers; the client is served from the same origin.

## 7. Directory layout
```
watch-party/
├─ GEMINI.md
├─ docs/            PRD.md TRD.md UI_UX.md SCHEMA.md
├─ server/          index.js, package.json, media/ (git-ignored)
├─ client/          Vite + React + Tailwind (build to client/dist)
└─ scripts/         start.sh / start.ps1
```
Server serves `client/dist` in production. In dev, Vite proxies `/ws`, `/upload`, `/media` to `:3000`.

## 8. Testing
- **Unit**: position math, offset selection, drift decision function (pure functions, no DOM).
- **Integration**: two WebSocket clients against a test server; assert state fan-out, late join, buffer hold and release.
- **Manual**: three browser windows, throttle one to "Slow 3G" in devtools, confirm the room holds then resumes.
- **Transcode**: sample 1080p H.264, an MKV with HEVC, and a file with no audio.

## 9. Operations
- Start: `scripts/start.sh` checks for `ffmpeg` and `node`, runs the server, prints the share URL.
- Cleanup: deleting `server/media/<room>` removes a movie; the server must tolerate a missing folder.
- Logging: one line per upload, transcode result, and WebSocket join/leave. No movie names in logs.
