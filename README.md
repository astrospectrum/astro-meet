# astro-meet — Self-hosted WebRTC Video Call App

## Prerequisite

Use Node 22 (the repository includes `.nvmrc`). Angular 19 does not support Node 26, which can cause the frontend builder to abort with exit code 134.

## Local broadcasts on one Mac

Use Node 22, install both packages as below (including backend dev dependencies), and run `npm start` from the repository root. The local backend needs the existing Google and Neon setup, NODE_ENV=development, FRONTEND_URL=http://localhost:4200, and no VERCEL flag. Leave frontend API_URL unset to use http://localhost:3000/api.

1. Open http://localhost:4200/app in Chrome, sign in, choose **Open studio**, and allow camera and microphone. Check your private preview, then select **Go live**.
2. Copy the full room URL into a private window on the same Mac. Stay signed out there. A second regular tab shares your host session.
3. Open another private tab with the same URL to test a second viewer. Use headphones to avoid feedback. Click Play with sound if autoplay is blocked.
4. Check the join response for `sfu: true`. The first broadcast launches the native worker. One Opus and one VP8 producer feed all viewers. Media uses 127.0.0.1, so a phone or remote viewer cannot join this test. No TURN or VPS is required.

For a synthetic two-viewer test without Google, Neon or a camera, run from the root:

```sh
npm run build --prefix backend
npm install --prefix backend/test --no-save @roamhq/wrtc@0.10.0
node backend/test/broadcast.cjs
```

## Studio and room controls

Open **Studio → Smart controls** in either Simple or Orbit. Each session starts with three switches on.

- **Noise cancellation** runs RNNoise on the microphone. Shared tab sound stays separate. The microphone keeps working with browser audio if the worklet cannot load.
- **Auto framing** uses MediaPipe face detection to pan and zoom gently. It returns to a wide shot for groups or when no face is visible.
- **Auto lighting** adjusts camera brightness using the face or center of the image. Both camera effects also apply to the camera overlay while sharing a screen.

The **Speaking** badge follows microphone volume after filtering and mixing in the microphone gain. It ignores shared sound. Loud non-speech sounds can also trigger it. Processing runs in your browser. The app serves the models locally and relays a speaking flag through signaling. No AI API key is needed. Restart the Angular server after installing the new dependencies so it serves the model files.

Opening the studio creates a private local preview. The broadcast appears in the directory only after the host chooses **Go live**. A returning host following an existing live link rejoins that room directly. Calls open directly too.

| Key | Scene | Audio |
| --- | --- | --- |
| 1 | Camera | Microphone |
| 2 | Screen | Microphone and shared sound |
| 3 | Combined | Microphone and shared sound |
| 4 | Starting soon | Silent |
| 5 | Be right back | Silent |

Shortcuts pause while editing a field or slider. Switching scenes keeps an existing display capture available until **Stop sharing**. Choose a source with sound enabled in the browser picker. The shared volume slider stays disabled when the browser supplies video only. **Mute** controls the microphone separately.

In Combined, drag the camera to position it and use the highlighted corner to resize. Choose a circle, rounded square or rectangle. Blur, Aurora and a local photo use MediaPipe segmentation in your browser. The browser loads model assets from this app on first use. Background effects can miss edges and cost CPU or GPU time.

Chat and reactions stay within a signaling room. Each tab retains its most recent 100 received messages while connected to that room. There is no server chat archive. The gateway accepts up to six messages or reactions per four seconds per connection. Counts reflect connected sockets on that signaling process and exclude the broadcaster for broadcasts. Every 2.5 seconds the app samples WebRTC statistics when available. The displayed bitrate combines incoming and outgoing media. Quality uses the highest reported latency or packet loss among active connections. SFU stats describe the browser's leg to the SFU.

### Run the local Chrome studio checks

Use Node 22 and installed Google Chrome. From the repo root, prepare the backend, Chrome driver and signaling package, then start the test frontend.

```sh
npm run build --prefix backend
npm install --prefix signal
npm install --prefix backend/test --no-save playwright-core@1.66.0
cd frontend
node_modules/.bin/ng serve --host 127.0.0.1 --port 4277
```

From another terminal in the repo root run each scenario.

```sh
# On macOS, use speech because the noise filter can suppress Chrome's test tone.
export TEST_SPEECH="$(mktemp -d)/voice.wav"
say -o "$TEST_SPEECH" --data-format=LEI16@48000 "Testing the studio microphone and video call."
node backend/test/studio.cjs call
node backend/test/studio.cjs p2p
node backend/test/studio.cjs sfu
```

These tests isolate identity and room data. They use real Socket.IO, WebRTC, a generated Chrome tab, fake camera and microphone inputs, and an injected audio tone for the second mixer channel. The P2P broadcast test loads the standalone signaling service. The SFU case launches the native mediasoup worker.

For the smart control checks, keep `TEST_SPEECH` set and export `TEST_FACE` with the absolute path to the 512×512 `skimage/data/astronaut.png` sample from scikit-image. Run the same three commands again. The test moves the photo, dims the input, mixes speech with white noise and checks the remote speaker badge through mute, unmute and break.

Run `TEST_NO_MODELS=1 node backend/test/studio.cjs sfu` to verify the viewer still receives audio and video when both model downloads fail.

For the isolated broadcast expiry test, build the backend and install the signaling package as above. The test runs both signaling servers against an in-memory PostgreSQL database.

```sh
npm install --prefix backend/test --no-save @electric-sql/pglite@0.6.3
node backend/test/expiry.cjs
```

## 1. Configure Environment

Create `backend/.env` from `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your Neon `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `FRONTEND_URL`, and a random `SIGNALING_SECRET` of at least 32 characters. LiveKit is not used.

For temporary TURN credentials, configure coturn with `use-auth-secret`, a realm matching your relay domain, and `static-auth-secret` set to a separate random secret. On the API set the same secret as `TURN_SHARED_SECRET`. Never put the shared secret in the frontend. Replace the example domain and include the TLS URL only if your relay has a valid certificate.

```bash
TURN_SHARED_SECRET=<same-secret-as-coturn>
ICE_SERVERS_JSON='[{"urls":"stun:turn.example.com:3478"},{"urls":["turn:turn.example.com:3478?transport=udp","turns:turn.example.com:5349?transport=tcp"]}]'
```

The API signs one-hour credentials for each join. The client refreshes connection settings every 45 minutes. Without the secret, existing static ICE configurations pass through unchanged. Without ICE configuration the app uses public STUN only.

Set `GOOGLE_CLIENT_ID` in `frontend/.env`. The frontend generates its configuration from this file or environment variables at startup and build time. Set `API_URL` only to override the default.

## 2. Install Dependencies

```bash
cd backend && npm install
cd ../frontend && npm install
```

## 3. Run Database Migrations (Neon)

```bash
cd backend && npm run db:migrate
```

This creates the `migrations`, `migrations_lock`, `users`, `sessions`, and `rooms` tables plus required indexes in Neon PostgreSQL.

## 4. Start Development Servers

Run both backend and frontend together from the root directory with a single command:

```bash
npm start
```

(or `npm run dev`)

## 5. Deploy as a Single Project on Vercel

1. Import the **root** repository directory in Vercel (leave Root Directory blank / `.`).
2. Add these Environment Variables in Vercel Project Settings:
   - `DATABASE_URL`
   - `GOOGLE_CLIENT_ID`
   - `SIGNALING_SECRET` (32+ random characters)
   - `ICE_SERVERS_JSON` (your STUN/TURN configuration)
   - `FRONTEND_URL` (your Vercel URL, e.g. `https://your-app.vercel.app`)
   - `NODE_ENV=production`
3. On Vercel, the included `signal` service exports a dedicated Node HTTP server for Socket.IO upgrades. Enable Fluid Compute in Project Settings → Functions for older projects, then redeploy. Serve the Angular app from the same origin or set `FRONTEND_URL` precisely.

## Architecture and limits

Join codes accept eight letters or digits, with the dash inserted automatically. Private calls expire after 30 seconds with no connected participants, including newly created calls that nobody enters. A signaling connection before the deadline cancels expiry.

A broadcast expires 30 seconds after the last host heartbeat. The signaling server renews it every 10 seconds while the host is connected, even with zero viewers. On Air refreshes every 10 seconds while visible. Existing broadcasts without a heartbeat expire 30 seconds after creation. Deploy the API and signaling changes together between broadcasts. Apply the database migrations before deploying both the API and signaling service. Both services must share the same `SIGNALING_SECRET`.

Private calls use WebRTC mesh with a four-connection limit including the host. The host can mute a microphone (the participant can unmute), remove a connection, leave, or end the call for everyone. Removal allows a fresh join. In broadcasts the viewers only receive media, so hosts can pause or restore audio for individual viewers. Screen sharing replaces camera video and keeps the microphone. It requires localhost or HTTPS and browser capture support.

Local broadcasts use mediasoup. WebRTC encrypts each leg between browser and SFU. On Vercel alone the default broadcast path sends a separate stream from the host to each viewer. Membership, limits and moderation are per signaling process. Use a single persistent server for consistent room state.

### Dedicated media server

1. Install the backend on one Node 22 server with `npm ci --include=dev` in the backend directory. Keep mediasoup installed at runtime. Set the same database, signaling secret, Google client ID and frontend origin as the API. Leave `VERCEL` and `SIGNALING_URL` unset on this server.
2. Set `NODE_ENV=production` and `SFU_ANNOUNCED_ADDRESS` to its reachable public IP. Allow UDP and TCP ports 40000–40999 directly to that machine. Run `npm run build` and `npm start` inside backend.
3. Proxy HTTPS and WebSocket upgrades for `/signal/` to that backend. If using the Vercel API, set `SIGNALING_URL=https://media.example.com` on the API using your real media origin without a path. Redeploy the API and frontend together. This routes both calls and broadcasts through that signaling process and enables SFU broadcasts. If hosting the API alongside signaling instead, proxy `/api/` to it too and leave `SIGNALING_URL` unset.
4. Verify a broadcast join returns `sfu: true` and the expected signaling origin. TURN is a separate relay for restrictive networks.

## Starting the local services separately

Backend (NestJS 11):

```bash
cd backend && npm run start:dev
```

Frontend (Angular 19):

```bash
cd frontend && ng serve
```
