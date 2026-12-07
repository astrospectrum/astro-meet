# astro-meet — Minimal WebRTC Video Call & Live Broadcast App

## 1. Configure Environment

Create `backend/.env` from `backend/.env.example`:

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env` with your Neon `DATABASE_URL`, `GOOGLE_CLIENT_ID`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `FRONTEND_URL`.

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
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
   - `FRONTEND_URL` (your Vercel URL, e.g. `https://your-app.vercel.app`)
   - `NODE_ENV=production`
3. Deploy — `vercel.json` builds both `backend/` and `frontend/`, serves the Angular app at `/`, and routes `/api/*` to the NestJS serverless function in `api/index.ts`.

Or start them separately:

Backend (NestJS 11):

```bash
cd backend && npm run start:dev
```

Frontend (Angular 19):

```bash
cd frontend && ng serve
```
