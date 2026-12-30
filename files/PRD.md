# Watch Party: Product Requirements (PRD)

## 1. Summary
A small web app for watching a movie together. The host uploads a file from their own PC, friends open a link, and the movie plays in sync for everyone. No accounts, no chat, no voice. Friends talk on whatever call app they already use.

## 2. Problem
Screen sharing a movie over a call is lossy (re-compressed video, flaky audio capture) and breaks when the host's upload dips. Existing watch-party services need accounts, only support streaming sites, or cost money.

## 3. Goals
- Host uploads a local file and shares one link.
- Everyone sees the same frame within about half a second, with play/pause/seek shared.
- Runs on the host's own PC, only while a party is happening. Zero hosting cost.
- All traffic is TCP (HTTP for video, WebSocket for sync).

## 4. Non-goals (v1)
- Voice or video calls, text chat.
- Accounts, payments, public discovery, or hosting many rooms for strangers.
- DRM content or streaming-service integration.
- Mobile native apps.

## 5. Users
- **Host**: runs the server, uploads the movie, shares the link. Usually the project owner.
- **Viewer**: opens the link on a laptop or phone. Technical skill: none.
Typical party size: 2 to 4 people.

## 6. User stories
1. As a host, I create a room and get a shareable link.
2. As a host, I upload a movie and see clear progress (uploading, preparing, ready).
3. As a viewer, I open the link and the movie starts where everyone else is.
4. As anyone in the room, I can play, pause, or seek, and everyone follows.
5. As a viewer on a slow connection, I do not get left behind: the room waits for me, or I catch up quietly.
6. As a host, I can lock controls so only I can play, pause, or seek.

## 7. Functional requirements
| ID | Requirement | Status |
|---|---|---|
| F1 | Create a room; room ID is a random slug in the URL | partial (rooms are created on first visit) |
| F2 | Host-only upload of one video file per room; a new upload replaces the old one | partial (no host check yet) |
| F3 | Server converts upload to HLS, capped at 720p and about 2.5 Mbps | planned (currently source resolution) |
| F4 | Room status visible to all: empty, uploading, processing, ready, error | done |
| F5 | Shared play, pause, seek through server-owned state | done |
| F6 | Clock offset estimate and drift correction (hard seek over 0.5 s, rate nudge under that) | done |
| F7 | Late joiners start at the current position | done |
| F8 | Buffer-aware sync: if anyone stalls, playback holds for all and resumes together | planned |
| F9 | Host key and an optional "host-only controls" lock | planned |
| F10 | One-command start script that launches the server and prints the share URL | planned |
| F11 | Autoplay-blocked fallback ("Tap to join playback") | done |

## 8. Non-functional requirements
- **Sync**: drift under 0.5 s for 95% of playback time on a normal home or tailnet connection.
- **Startup**: first frame within 5 s of the room being ready.
- **Bandwidth**: about 2.7 Mbps per viewer; 4 viewers need about 11 Mbps upload from the host.
- **Browsers**: current Chrome, Edge, Firefox, Safari (iOS plays HLS natively).
- **Cost**: free to run. No cloud service required.
- **Privacy**: rooms are private by link; nothing is stored after the host deletes the media folder.

## 9. Milestones
1. M1: Sync server and plain HTML player (done, untested end to end).
2. M2: React and Tailwind client (see UI_UX.md).
3. M3: 720p transcode cap and start script.
4. M4: Buffer-aware sync.
5. M5: Host key and controls lock.

## 10. Success metrics
- A full movie with 3 friends without anyone needing to manually resync.
- Second viewer joins mid-movie and is within 1 s of the others after joining.
- Host setup from clone to a shared link takes under 10 minutes.

## 11. Risks and open questions
- **Upload bandwidth** is the hard limit. Mitigation: 720p cap; fall back to screen share for larger groups.
- **Reaching the host's PC**: Tailscale (preferred) or a tunnel. Cloudflare Tunnel restricts large video on its CDN, so use it only for short tests.
- **Copyright**: personal-use watch parties only; rooms are private and invite-only. No public hosting of movies.
- **Open**: should viewers be allowed to control playback by default, or should the lock default to on?
