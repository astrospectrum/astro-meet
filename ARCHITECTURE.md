# Astro Meet · From camera to viewer

This guide describes the implementation in this checkout. The actual deployment depends on the API environment. A room's join response tells you which path its clients use.

## 1. System map

Read the solid arrows as setup and control. The thick arrows show where live media can travel. The bottom routes are alternatives selected per connection.

```mermaid
flowchart TB
  subgraph browsers["Angular in two browsers"]
    A["Alice · host"]
    B["Ben · caller or viewer"]
  end
  A -->|Google sign-in| G["Google Identity"]
  G -->|ID token| A
  A <-->|HTTPS · create and join| API["NestJS /api"]
  B <-->|HTTPS · discover and join| API
  API <-->|SQL| DB[("PostgreSQL · users, sessions, rooms")]
  A <-->|WebSocket| S["Socket.IO /signal"]
  B <-->|WebSocket| S
  S <-->|Room status and call presence| API
  S -->|SFU mode only| M["mediasoup worker · room router"]
  A ==>|SFU upload| M
  M ==>|Subscription| B
  A ==>|Direct WebRTC| B
  A ==>|Relayed WebRTC| T["Optional coturn"]
  T ==> B
```

The map follows Alice's outbound video. In private calls Ben sends media back too. TURN can also relay a browser's connection to the SFU. The Nest gateway checks room state through the service in the same process. The standalone signaling service calls the API over HTTP.

## 2. How a host starts a session

```mermaid
sequenceDiagram
    actor A as Alice
    participant UI as Angular
    participant G as Google
    participant API as NestJS
    participant DB as PostgreSQL
    participant S as Socket.IO
    A->>UI: Sign in
    UI->>G: Request identity
    G-->>UI: ID token
    UI->>API: POST /api/auth/google
    API->>API: Verify token and audience
    API->>DB: Upsert user and save session hash
    API-->>UI: User and HttpOnly session cookie
    A->>UI: Start call or confirm Go live from a local studio preview
    UI->>API: POST /api/rooms/call or /broadcast
    API->>DB: Insert live room with host ID and code
    API-->>UI: Room and connection details
    UI->>UI: Open /room/abcd-1234
    UI->>API: POST /api/rooms/abcd-1234/join
    API->>DB: Check live state and host identity
    API-->>UI: Role, signed token, ICE servers, SFU flag, optional URL
    UI->>A: Request devices if they were not opened in preview
    UI->>S: Connect to /signal with signed token
    S->>S: Check token and room, admit socket
    S-->>UI: Peer list or SFU setup
```

**Identity.** The browser sends the Google ID token to Nest. Nest verifies it, generates a random session token and stores its SHA-256 hash. The cookie lasts seven days and is marked Secure in production. The app restores identity through `GET /api/auth/me`. Logging out deletes the matching session.

**Admission.** The room code identifies a room. Anyone signed in with a valid live call code can request admission. The API compares the account ID with the stored host ID to grant moderation rights. Broadcast viewers can join as guests from a link or the public directory at `GET /api/rooms/broadcasts`. The directory reads 20 items per page and refreshes on request. A listing records a live room and does not guarantee the host has published frames yet.

**Connection credentials.** The signed signaling token includes room, identity, display name, publishing rights, host status, room type, SFU choice and a two-hour expiry. Separate temporary TURN credentials last one hour when enabled. The room page requests fresh connection details every 45 minutes for long sessions and reconnections.

**Capture.** The host and private callers request camera video at an ideal 1280 × 720, up to 30 fps, with microphone echo cancellation, noise suppression and automatic gain. Device and network conditions determine actual quality. Broadcast viewers skip camera and microphone permission. A private caller who denies access can still receive media. The broadcast host needs capture permission to start publishing.

## 3. Private call · how Ben sees Alice

```mermaid
sequenceDiagram
    participant A as Alice
    participant S as Socket.IO
    participant B as Ben
    A->>S: Join first
    S-->>A: Empty peer list
    B->>S: Join with signed token
    S-->>A: peer-joined Ben
    S-->>B: peers includes Alice
    B->>S: signal with SDP offer
    S->>A: Forward offer
    A->>S: signal with SDP answer
    S->>B: Forward answer
    A->>S: ICE candidates
    S->>B: Alice's candidates
    B->>S: ICE candidates
    S->>A: Ben's candidates
    A->>B: WebRTC checks and secure transport setup
    A->>B: Encoded audio and video
    B->>A: Encoded audio and video
    B->>B: Receive tracks, decode and play
```

Ben starts the offer because he arrived last. This avoids both sides initiating at once. The offer and answer describe what audio and video the browsers can send and receive. Network addresses, called ICE candidates, may arrive during that exchange. The client queues early candidates until it has a remote description.

Each browser creates an `RTCPeerConnection` per other person. WebRTC checks candidate routes. STUN helps discover a public address. TURN forwards encrypted packets when a direct connection cannot be established and a relay is available. The receiving browser attaches tracks to a MediaStream and a video element. If autoplay is blocked the viewer can select **Play with sound**.

```mermaid
flowchart LR
    A[Alice] <--> B[Ben]
    A <--> C[Cara]
    B <--> C
    A <--> D[Dan]
    B <--> D
    C <--> D
```

Four people make six pairwise connections. Each person can send three copies of their media. The gateway limits calls to four sockets per signaling instance, including the host. One person with two connected tabs can consume two places.

## 4. Broadcast · one publisher and many viewers

```mermaid
sequenceDiagram
    participant A as Host browser
    participant S as Signaling gateway
    participant M as mediasoup
    participant B as Viewer browser
    A->>S: open
    S->>M: Create room router and host transport
    S-->>A: Router capabilities and transport options
    A->>S: connect and publish audio and video
    S->>M: Create producers
    A->>M: Opus audio and VP8 video
    B->>S: open
    S->>M: Create receive transport
    S-->>B: Transport options and source IDs
    B->>S: subscribe with receiver capabilities
    S->>M: Create paused consumer per source
    S-->>B: Consumer parameters
    B->>B: Create receiving tracks
    B->>S: connect and resume
    S->>M: Resume permitted consumers
    M->>B: Forward media for playback
```

**SFU** means selective forwarding unit. The host creates one send transport with an audio producer and a video producer. Each viewer has a receive transport with consumers for those tracks. The server forwards encoded media without composing a new picture for every viewer. Encryption covers each browser-to-SFU connection. The SFU terminates those connections.

The backend starts one worker on demand and makes one router per active broadcast. A viewer arriving early waits for a `sources` event. A late viewer gets existing producer IDs during `open`. When the host disconnects, current sources disappear. Viewers can wait for the host to return. The router closes when the last socket leaves.

**P2P fallback.** When the API returns `sfu: false` for a broadcast, the host offers a send-only connection to each viewer. Viewers never exchange media with one another. The host also offers to viewers who arrived before the host.

| Example with ten viewers | Host sends | Media server sends |
| --- | --- | --- |
| SFU broadcast | One upload | Ten forwarded copies |
| Direct P2P broadcast | Ten uploads | No SFU traffic |

At an illustrative 2 Mbps of video per viewer, the SFU case requires roughly 2 Mbps from the host and 20 Mbps out of the server. Direct P2P would require roughly 20 Mbps from the host. This illustration excludes audio, retransmissions and protocol overhead. The current SFU client sets a 2.5 Mbps video ceiling. No viewer capacity or latency guarantee follows from that setting.

## 5. Screen sharing with a movable camera

```mermaid
flowchart LR
    D["Chosen screen, tab or window"] --> C["Canvas in host browser"]
    W["Camera"] -->|Position and size| C
    C -->|"captureStream at up to 30 fps"| V["One video track"]
    V -->|Continuous video| P["Existing WebRTC sender or SFU producer"]
    A["Microphone"] --> X["Web Audio mixer"]
    Z["Shared sound if available"] --> X
    X -->|Mixed audio track| P
    P --> R["Viewers see the same composition"]
```

The host chooses a surface through the browser's screen picker. The mixer draws the display, then crops and draws the webcam inside the chosen rectangle. The longer output dimension is capped at 1920 pixels. Moving or resizing the camera changes the next frames. Turning the camera off hides the overlay. The display request asks for shared audio. If available, a Web Audio mixer combines it with the microphone using independent gain controls. Camera mode silences display sound. Starting soon and Be right back silence both channels. The video track remains attached while the canvas changes scenes. Background effects use an on-device MediaPipe mask.

The room's Socket.IO channel carries chat, reactions and counts. The server stamps names and roles from signed claims and checks payloads before relaying. Each client samples its own WebRTC reports for latency, packet loss and bitrate.

## 6. Presence, moderation and shutdown

```mermaid
stateDiagram-v2
    [*] --> Empty: Private call created
    Empty --> Active: First socket admitted within 30 seconds
    Active --> Active: At least one participant remains
    Active --> Empty: Last socket leaves
    Empty --> Closed: 30 seconds without a connection
    Active --> Closed: Host ends for everyone
    Closed --> [*]
```

The deadline starts at creation, including time spent at the permission prompt. The API join request alone does not cancel it. A signaling socket must register before the deadline. PostgreSQL stores socket IDs and the expiry timestamp. A timer attempts to mark the row inactive, and the query rejects expired rooms even if the timer did not run. A process crash or failed disconnect write can leave a stale socket ID. There is no heartbeat cleanup for abandoned database entries.

The host gets a participant list. Private-call mute tells the participant's browser to disable its microphone. They can unmute. Broadcast pause stops delivery of audio to one viewer through a paused SFU consumer or a detached P2P audio track. Removal disconnects the current socket and permits a fresh join. Ending the session uses the authenticated end endpoint and signaling to notify connected users.

Only a connected broadcast host renews the database deadline in `call_expires_at`. The integrated gateway writes directly and the standalone server uses signed presence requests. Both renew every 10 seconds. After 30 seconds without renewal, joins and listings reject the broadcast even following a server crash. A directory lookup marks expired rows inactive. On disconnect the gateway checks for a returning host before ending the remaining viewer sessions.

The database stores account, session and room records. Socket.IO keeps connected sockets in process memory. The SFU keeps routers, transports and tracks in memory. This checkout has no recording pipeline.

## 7. Where the code runs

| Configuration | Signaling | Broadcast video |
| --- | --- | --- |
| Local development on one Mac | Nest gateway at localhost port 3000 | Local mediasoup on loopback |
| Vercel alone with default settings | Standalone `signal/server.js` | Host-to-viewer P2P |
| Vercel API with `SIGNALING_URL` | External Nest gateway | External mediasoup |
| Self-hosted production with `SFU_ANNOUNCED_ADDRESS` | Nest gateway | mediasoup on the announced address |
| Self-hosted production without either setting | Nest gateway | Host-to-viewer P2P |

Private calls use a mesh in all five cases. On Vercel, `/api/*` routes to Nest, `/signal/*` to the standalone service, and the remaining paths to Angular. When a signaling URL is supplied the browser connects directly to that origin at `/signal`. The external gateway needs the same database and signing secret. Media on the dedicated SFU uses UDP or TCP ports 40000–40999. A reachable HTTPS website alone does not establish reachability of those ports.

TURN and the SFU solve different problems. TURN offers a relay route. The SFU distributes one upload to many receivers. The default STUN-only configuration supplies no TURN relay. Signaling rooms and moderation currently rely on one process seeing every socket for a given room.

## 8. Finding a failure

| Symptom | First place to check |
| --- | --- |
| Host sees a preview but viewer waits | Check both join responses for matching room, SFU choice and signaling origin. Check whether the host published tracks. |
| Connection rejected | Check signed token, session, room deadline and call capacity. |
| Signaling works but media fails | Inspect ICE connection state, selected candidate pair, TURN configuration and SFU reachability. |
| Video arrives without sound | Check browser playback permission, host microphone state and viewer audio pause. |
| Broadcast slows with more people | Check whether the host has a connection per viewer. In SFU mode inspect server bandwidth and worker load. |
| Call stays open after everyone leaves | Inspect saved membership and disconnect writes. An abandoned ID prevents the empty countdown. |

## Source map

- [Dashboard and join codes](frontend/src/app/pages/home.component.ts) · [Broadcast directory](frontend/src/app/pages/broadcasts.component.ts)
- [Session verification](backend/src/auth/auth.service.ts) · [Cookie handling](backend/src/auth/auth.controller.ts)
- [Room API](backend/src/rooms/rooms.controller.ts) · [Roles, tokens and routing](backend/src/rooms/rooms.service.ts) · [Presence and expiry](backend/src/rooms/rooms.repo.ts)
- [Browser media and room controls](frontend/src/app/pages/room.component.ts) · [Screen mixer](frontend/src/app/core/screen-mixer.ts)
- [Nest signaling](backend/src/rooms/signaling.gateway.ts) · [Standalone signaling](signal/server.js) · [Deployment routes](vercel.json)
- [SFU client](frontend/src/app/core/broadcast.ts) · [SFU worker and routers](backend/src/rooms/broadcast-hub.ts)
