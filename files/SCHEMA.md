# Watch Party: Backend Schema

There is no database in v1. State lives in server memory plus the filesystem. "Planned" marks what does not exist in the code yet.

## 1. Room (in memory)
```ts
type Status = 'empty' | 'uploading' | 'processing' | 'ready' | 'error';

interface Room {
  id: string;               // /^[a-z0-9-]{3,32}$/
  hostKeyHash?: string;     // planned: sha256 of hostKey
  clients: Set<WebSocket>;
  buffering: Set<string>;   // planned: client IDs currently stalled
  state: RoomState;
}

interface RoomState {
  playing: boolean;         // what people asked for
  position: number;         // seconds, valid at updatedAt
  updatedAt: number;        // server epoch ms
  status: Status;
  held?: boolean;           // planned: true while waiting for a stalled viewer
  locked?: boolean;         // planned: only host may play/pause/seek
  holdCount?: number;       // planned: how many viewers are stalled
}
```
Expected position: `playing && !held ? position + (now - updatedAt)/1000 : position`.

## 2. Status machine
```
empty ──upload starts──► uploading ──body done──► processing ──ffmpeg 0──► ready
                              │                        └──ffmpeg ≠0──► error
                              └──connection lost──► error
ready/error ──new upload──► uploading
```
On server restart, a room whose `media/<id>/index.m3u8` exists starts as `ready`; otherwise `empty`.

## 3. Filesystem
```
server/media/<roomId>/
  source.tmp        # raw upload, deleted after ffmpeg exits
  index.m3u8        # HLS playlist (VOD)
  seg0000.ts ...    # 6 s segments
```
A new upload deletes the whole room folder first.

## 4. HTTP API
| Method | Path | Body / Headers | Response |
|---|---|---|---|
| POST | `/api/rooms` (planned) | none | `201 {roomId, hostKey}` |
| POST | `/upload/:roomId` | raw file body; `x-host-key` (planned) | `202` after upload; `400/403/500` |
| GET | `/media/:roomId/index.m3u8` | | HLS playlist, `application/vnd.apple.mpegurl` |
| GET | `/media/:roomId/segNNNN.ts` | | `video/mp2t` |
| GET | `/*` | | static client files |

Errors return JSON `{ "error": "<code>" }` with codes `bad_room`, `forbidden`, `too_large`, `not_video`, `server_error` (planned).

## 5. WebSocket protocol (`/ws`)
All messages are JSON text frames with a `type` field. Unknown types are ignored.

**Client to server**
```json
{ "type": "join", "room": "abc123-xyz" }
{ "type": "ping", "t": 1760000000000 }
{ "type": "play",  "position": 12.5 }
{ "type": "pause", "position": 12.5 }
{ "type": "seek",  "position": 300.0 }
{ "type": "buffering", "value": true }          // planned
{ "type": "lock", "value": true, "hostKey": "…" } // planned
```

**Server to client**
```json
{ "type": "state", "state": { "playing": true, "position": 12.5, "updatedAt": 1760000000500, "status": "ready" } }
{ "type": "pong", "t": 1760000000000, "server": 1760000000040 }
{ "type": "error", "code": "forbidden" }          // planned
```

**Rules**
- `join` must be first; any other message before it is dropped.
- `position` is clamped to `>= 0`; missing or non-finite means "use the current expected position".
- A new `state` is broadcast to every client in the room (including the sender) on `play`, `pause`, `seek`, status changes, and hold/release.
- When `locked`, `play/pause/seek` from clients without the host key are dropped.
- Rate limit: 10 control messages per 2 s per client (planned).

## 6. Optional persistence (not v1)
If rooms ever need to survive restarts or be listed, add SQLite:
```sql
CREATE TABLE rooms (
  id            TEXT PRIMARY KEY,
  host_key_hash TEXT NOT NULL,
  created_at    INTEGER NOT NULL,
  duration_s    REAL,
  status        TEXT NOT NULL DEFAULT 'empty'
);
```
Playback position stays in memory; it is not worth persisting.
