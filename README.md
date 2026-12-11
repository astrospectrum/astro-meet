# astro-meet — Self-hosted WebRTC Video Call App

## Prerequisite

Use Node 22 (the repository includes `.nvmrc`). Angular 19 does not support Node 26, which can cause the frontend builder to abort with exit code 134.

## 1. Configure Environment

Create `backend/.env` from `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your Neon `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `FRONTEND_URL`, and a random `SIGNALING_SECRET` of at least 32 characters. LiveKit is not used.

For reliable connections across mobile networks and restrictive NATs, run your own coturn instance and set `ICE_SERVERS_JSON` to a JSON array. Example:

```bash
ICE_SERVERS_JSON='[{"urls":"stun:turn.example.com:3478"},{"urls":"turn:turn.example.com:3478","username":"YOUR_TURN_USER","credential":"YOUR_TURN_PASSWORD"}]'
```

Without it, development falls back to a public STUN server; production calls should use your own TURN server.

Edit `frontend/src/environments/environment.ts` (and `frontend/src/environments/environment.prod.ts` for production) with your `apiUrl` and `googleClientId`.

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

The browser sends end-to-end encrypted WebRTC media directly between participants. The Nest server only authorizes a short-lived room token and relays SDP/ICE signaling over Socket.IO. This makes 1:1 calls very responsive and removes LiveKit entirely.

This is a mesh transport: each publisher creates one outbound connection per participant. Keep calls small (best at 2–4 people) and use a dedicated SFU you operate yourself (for example, mediasoup or Pion) before offering large rooms or one-to-many broadcasts.

Or start them separately:

Backend (NestJS 11):

```bash
cd backend && npm run start:dev
```

Frontend (Angular 19):

```bash
cd frontend && ng serve
```
