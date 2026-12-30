# Watch Party: UI/UX Spec

## 1. Setup (run once, in the repo)
```
npx skills add https://github.com/anthropics/skills --skill frontend-design
npx skills add https://github.com/leonxlnx/taste-skill --skill design-taste-frontend
```
Follow both skills when building the client: pick a clear aesthetic direction, avoid templated defaults, and keep type, spacing and colour decisions deliberate.

Stack: React 18, Vite, Tailwind CSS. No component library required; icons from `lucide-react`.

## 2. Look and feel
Dark "liquid glass": a deep gradient backdrop, frosted translucent panels, thin light borders, soft glow on the primary action. The movie is the star, so the player area stays near-black and panels never sit on top of the picture while it plays.

**Tokens** (Tailwind `theme.extend`)
| Token | Value |
|---|---|
| `bg` | `#0b0a10` with a slow radial gradient of violet `#2a1b4d` and teal `#0f3b43` |
| `glass` | `rgba(255,255,255,0.06)` fill, `backdrop-blur-xl`, 1px border `rgba(255,255,255,0.12)` |
| `ink` | `#f2eefb` primary, `#a79fbd` secondary |
| `accent` | `#8b7cff` (focus rings, primary button, progress) |
| `ok / warn / err` | `#4fd1a5` / `#f2c14e` / `#ff6b81` |
| radius | 16px panels, 12px buttons, 9999px pills |
| type | one sans family for UI (tight tracking on headings), tabular numerals for timecodes |

**Readability on glass**: text on glass must meet 4.5:1 contrast. If `backdrop-filter` is unsupported or the user prefers reduced transparency, fall back to solid `#17141f` panels.
**Motion**: 150 to 250 ms ease-out for state changes; no looping animation except the processing indicator. Respect `prefers-reduced-motion`.

## 3. Screens

### 3.1 Home (`/`)
Centered glass card: title, one line of copy, a single "Create room" button. Creating a room calls `POST /api/rooms` and navigates to `/?room=<id>`. Below it, an "Have a link? Paste it" input.

### 3.2 Room (`/?room=<id>`)
```
┌───────────────────────────────────────────────┐
│ Room name/ID        [ Copy link ]  [● 3 here ] │  glass top bar
├───────────────────────────────────────────────┤
│                                               │
│               VIDEO (16:9)                    │
│                                               │
├───────────────────────────────────────────────┤
│  ▶  seek bar  ──────────────●────  1:12:04  │  glass control bar
│  Status chip      [ Upload movie ] (host)     │
└───────────────────────────────────────────────┘
```
No side panel (no chat). Viewer count shows a number only; no names.

## 4. States
| State | What the viewer sees |
|---|---|
| empty | Poster-style empty state: "Waiting for the host to upload a movie". Host sees a drop zone with "Drop a video or browse". |
| uploading | Host: progress ring with percent and speed. Viewers: "Host is uploading..." |
| processing | Indeterminate bar, "Preparing the movie. This can take a few minutes." |
| ready | Player appears with a short fade; poster frame until playback starts. |
| waiting (buffer hold) | Dim overlay on video: "Waiting for 1 viewer to catch up". Controls stay usable. |
| autoplay blocked | Centered button: "Tap to join playback". |
| disconnected | Top-bar chip turns amber, "Reconnecting...", auto retry with backoff (1, 2, 4, 8 s). |
| error | Red chip with plain text and a "Try again" action for the host. |

## 5. Components
`TopBar`, `CopyLinkButton`, `ViewerCount`, `StatusChip`, `UploadDropzone`, `ProgressRing`, `Player` (wraps `<video>` + hls.js), `ControlBar`, `Scrubber`, `WaitingOverlay`, `JoinPlaybackButton`.
Hooks: `useRoomSocket(roomId)` (connect, reconnect, state, send), `useClockOffset(socket)`, `useSyncedPlayer(videoRef, state)` (drift loop and echo suppression).

## 6. Interaction details
- Custom control bar replaces native controls so every action goes through shared state. Keyboard: Space play/pause, arrows seek 5 s, F fullscreen, M mute.
- Seek by dragging the scrubber; send one `seek` on release, not on every move.
- Volume and mute are local only; never synced.
- Copy link shows a "Copied" toast for 1.5 s.
- Fullscreen hides the bars; they reappear on pointer move for 3 s.

## 7. Responsive and accessibility
- Mobile: bars stack under the video in portrait; in landscape the video fills the screen.
- All buttons 44 px minimum touch target, visible focus ring in `accent`.
- Status changes announced through an `aria-live="polite"` region.
- Timecodes use `<time>`; scrubber is a labelled `input[type=range]`.
