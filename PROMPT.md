# ONE_PROMPT: Minimal, High-Scale WebRTC Video Call & Live Broadcast App

Use this single-file specification to generate the complete, production-ready application. Generate the complete codebase cleanly. Do not abbreviate code with `// TODO` or `// ... rest of code`. If the response is too long, pause after `backend/` and ask me to reply `continue` for `frontend/`. Follow every architectural, security, performance, and UI constraint strictly. Do not add unrequested features, abstractions, or visual clutter.

## 1. Core Stack & Hard Constraints

* **Frontend:** **Angular 19** (standalone components, Signals, `@if` / `@for` with `track`, `ChangeDetectionStrategy.OnPush`, lazy-loaded routes via `loadComponent`, **no NgModules**) + **Tailwind CSS v4** (`tailwindcss ^4`, `@tailwindcss/postcss`, `.postcssrc.json`, and `@import "tailwindcss";` in `src/styles.css`). Configure as a standard client-side SPA (no SSR) or guard `window`, `document`, `window.google`, and GSAP access with `isPlatformBrowser`. Include minimal `angular.json`, `tsconfig.json`, and `tsconfig.app.json` files so `ng serve` compiles immediately.
* **Landing Page Animation:** **GSAP (`gsap ^3.12`) + `ScrollTrigger`** (loaded **only** inside the lazy-loaded `/` landing route) for Awwwards-caliber scroll-scrubbed choreography.
* **Backend:** **NestJS 11** (minimalist structure, no bloated DTO/mapper layers—use plain TypeScript interfaces and lean validation).
* **Database:** **Neon** (serverless PostgreSQL) accessed strictly via **Kysely (`kysely ^0.27`)** + `pg` connection pool (`PostgresDialect`).
  * **HARD RULE:** **Kysely ONLY.** Never use Prisma, TypeORM, Drizzle, or Sequelize. Never interpolate variables into raw SQL.
* **Migrations:** Kysely `Migrator` with a dedicated `migrations` table in Neon Postgres.
* **Repository Pattern:** Every backend feature folder (`auth/`, `users/`, `rooms/`) **must** contain a `repo.ts` file holding all Kysely database queries for that domain.
* **WebRTC Streaming:** **LiveKit** (`livekit-client ^2`, `livekit-server-sdk ^2`) as the SFU so private calls stay private and public broadcasts scale to large audiences with minimal WebRTC code.
* **Authentication (No JWTs):** **Google Identity Services** (Sign in with Google ID token) verified by NestJS (`google-auth-library`), issuing an opaque, database-backed **`HttpOnly` session cookie** stored hashed in Neon `sessions` (no JWTs).
* **Zero Hardcoding & Zero Fake Data (HARD RULE):**
  * Never hardcode URLs, API keys, Google Client IDs, secrets, room codes, or fallback credentials anywhere in source code. Fail fast at NestJS startup if any required environment variable is missing.
  * Frontend reads `apiUrl` and `googleClientId` strictly from `src/environments/environment.ts` (and `environment.prod.ts`).
  * Never generate mock users, dummy broadcasts, or fake viewer counts. Show real empty/loading/error states.
* **Code Minimalism:** Write as little code as possible. No dead code, no redundant wrapper classes. **Write zero inline or block comments in `.ts` and `.html` files.**

## 2. Security, Performance & Scaling Requirements

* **Security:**
  * Use `helmet()` in `main.ts` and strict CORS (`origin: process.env.FRONTEND_URL`, `credentials: true`).
  * Enable `rawBody: true` in `NestFactory.create(AppModule, { rawBody: true })` and configure JSON body parsing to accept `type: ['application/json', 'application/webhook+json']` so `req.rawBody` is populated cleanly without stream conflicts.
  * **CSRF Protection:** On all state-changing `POST` requests (except `/rooms/webhook`), normalize trailing slashes when comparing `Origin` to `process.env.FRONTEND_URL` (and reject if `Origin` is missing or mismatched).
  * **Opaque Cookie Sessions (No JWTs):** Generate a `crypto.randomBytes(32).toString('hex')` session token on login, store only its SHA-256 hash (`token_hash`) in Neon `sessions` with `expires_at` (`7d`), and send the raw token in an `HttpOnly`, `SameSite: 'lax'`, `Secure` (when `NODE_ENV === 'production'`) cookie. Delete expired sessions for the user on login, and delete the session row on logout for instant server-side revocation.
  * Add rate limiting (`@nestjs/throttler`) on `/auth/*` and `/rooms/*` (excluding `/rooms/webhook`) to prevent room-code brute-forcing and token abuse.
  * Validate and sanitize all inputs (enforce room code format `^[a-z0-9]{4}-[a-z0-9]{4}$`, trim and cap `title` to 80 chars).
  * Generate room codes with `crypto.randomBytes` (cryptographically unpredictable, URL-safe `xxxx-xxxx`), never `Math.random()`.
  * Issue short-lived (`2h`), room-scoped LiveKit tokens; enforce `canPublish: false` server-side for broadcast viewers and verify `req.user.id === room.host_id` before ending any room.
* **Performance & Scaling:**
  * Keep NestJS **100% stateless** (no in-memory room or session maps) so it scales horizontally behind any load balancer; all state lives in Neon and LiveKit.
  * Use Neon's pooled connection string with a configured `pg.Pool` (`max: 10`, SSL enabled) and database indexes on hot queries (`sessions.token_hash`, `rooms(is_live, type, created_at desc)`).
  * Configure LiveKit client with `adaptiveStream: true` and `dynacast: true` so large broadcasts scale bandwidth automatically per viewer.
  * Paginate `GET /rooms/broadcasts` (`limit` + `offset`, default `limit=20`, max `50`).

## 3. UI / UX Design Specification

### A. Scroll-Driven Landing Page (`/`) — Strictly Isolated
* **Isolation Rule:** `/` renders `landing.component.ts` full-bleed **without** the app sidebar (`shell.component.ts`). None of its GSAP/ScrollTrigger code or landing visuals affect `/app`, `/broadcasts`, or `/room/:code`.
* **Top Bar:** Minimal sticky header with the brand wordmark and a crisp `Launch App` button (`routerLink="/app"`).
* **3D-Styled Logo & Mascot (`mascot-stage.component.ts`):**
  * Build a custom, expressive 3D-styled geometric logo & character mascot using **layered inline SVG + CSS 3D transforms** (`perspective: 1000px`, `transform-style: preserve-3d`, depth-offset layers, interactive eye/head tilt, zero external `.glb` files that could fail to load).
  * **No generic ugly 3D cubes:** Design it with clean editorial proportions, subtle depth shadows, and fluid GSAP `ScrollTrigger` scrubbing (`scrub: 1`) tied directly to scroll progress.
* **4 Scroll-Choreographed Chapters (Awwwards-Style Pinned Stage):**
  * Pin the 3D mascot/logo stage while narrative chapters scroll smoothly beside/around it:
    1. **Chapter 1 — Hero (`0%–25%`):** Oversized, tight-tracked editorial headline + scroll cue; the 3D mascot enters with a subtle depth tilt and wave.
    2. **Chapter 2 — Private Calls (`25%–50%`):** As the user scrolls, the mascot pivots and frames two crisp minimalist video-tile cards locking together with a room-code pill.
    3. **Chapter 3 — Public Broadcasts (`50%–75%`):** The mascot shifts into a stage silhouette while concentric signal rings expand outward on scroll, illustrating 1-to-many live streaming.
    4. **Chapter 4 — Enter Workspace (`75%–100%`):** Clean transition to a final CTA block with `Open App` (`routerLink="/app"`) and `Watch Live` (`routerLink="/broadcasts"`).
* **Cleanup & Accessibility:** Clean up all `ScrollTrigger` instances via `DestroyRef` on route leave, and respect `prefers-reduced-motion: reduce` (render static chapters if enabled).

### B. App Workspace (`/app`, `/broadcasts`, `/room/:code`) — "No AI Slop"
The app workspace must be immediately understandable in 2 seconds and responsive on desktop and mobile.

* **Aesthetic Rules:**
  * Flat, utilitarian, Swiss-clean design on light neutral surfaces (`#FFFFFF`, `#F8FAFC`) with crisp `1px` borders (`#E2E8F0`) and dark slate text (`#0F172A`).
  * **Forbidden:** Gradients, glassmorphism, neon glows, floating blobs, hero marketing copy, fake stats, or decorative badges.
* **Layout (`shell.component.ts`):**
  * **Left Sidebar Navigation (Fixed Rail on desktop, compact bar on mobile):**
    * Top: App name (simple wordmark, links to `/`) + minimal nav links (`Home` -> `/app`, `Live Broadcasts` -> `/broadcasts`).
    * **Bottom (Pinned):** User **Account** block.
      * When signed out: Google Sign-In button. Trigger GIS via `google-signin.directive.ts` using `AfterViewInit`; poll briefly or hook script `onload` until `window.google?.accounts?.id` is defined before calling `initialize` and `renderButton` so it never fails on fast local loads or auth-state switches.
      * When signed in: Circular Google avatar, user name, and a clean `Sign out` action.
* **Main Content Area (`/app` — `home.component.ts`):**
  * Vertically and horizontally centered **three equal-weight boxes**:
    1. **Create Call:** One-click button to start a private WebRTC video call. Calls `POST /rooms/call` and navigates to `/room/:code`.
    2. **Broadcast (For Everyone):** Optional short title input + one-click button to start a public live stream visible to everyone. Calls `POST /rooms/broadcast` and navigates to `/room/:code`.
    3. **Join with Code:** Clean text input (supports `Enter` key) + `Join` button navigating to `/room/:code`.
  * **Auth Gate Behavior:** If signed out, clicking **Create Call**, **Broadcast**, or joining a private call prompts Google Sign-In first; watching a public broadcast works as a guest without signing in.
* **Live Broadcasts View (`/broadcasts`):**
  * Simple list/grid of currently `is_live = true` public broadcasts (`title`, `host name`, `Watch` button -> `/room/:code`), with real loading and empty states (`"No live broadcasts right now"`).
* **Room / Broadcast View (`/room/:code`):**
  * **LiveKit v2 Integration:** On init, call `POST /rooms/:code/join` to get `{ room, token, livekitUrl }`. Connect via `new Room({ adaptiveStream: true, dynacast: true })` and `await room.connect(livekitUrl, token)`.
  * **Private Call:** Enable local mic/cam (`setCameraEnabled(true)`, `setMicrophoneEnabled(true)`). Clean responsive video grid of participants + bottom control bar (`Mute/Unmute`, `Camera On/Off`, `Copy Code` with `"Copied"` feedback, `Leave`).
  * **Public Broadcast:** Host publishes mic/cam; viewers do **not** publish. Large main stage showing the host's video/audio. Host sees `Mute`, `Camera`, `End Broadcast` (`POST /rooms/:code/end`); viewers see `Leave`.
  * **WebRTC & UX Polish:**
    * Handle `RoomEvent.TrackSubscribed` / `TrackUnsubscribed` cleanly by attaching/detaching media elements, and handle `RoomEvent.AudioPlaybackStatusChanged` (if browser blocks autoplay sound, show a minimal `"Click to unmute audio"` button calling `room.startAudio()`).
    * Clear inline error banners for invalid/ended rooms or denied camera/mic permissions; automatic `room.disconnect()` cleanup via `DestroyRef` on route exit.
    * Global HTTP `401` interceptor resets `AuthService` user signal to `null` if a session cookie expires.

## 4. Exact Project Folder Structure

Generate a clean two-folder workspace (`backend/` and `frontend/`):

```text
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── main.ts                    # Validates env, helmet, CORS, cookie-parser, rawBody: true + application/webhook+json JSON parser
│       ├── app.module.ts              # Registers ThrottlerModule + feature modules
│       ├── db/
│       │   ├── db.ts                  # Kysely + pg.Pool + Selectable/Insertable/Updateable types
│       │   ├── migrate.ts             # Imports 'dotenv/config' + Kysely Migrator (`migrations` table)
│       │   └── migrations/
│       │       └── 001_init.ts        # Creates `users`, `sessions`, `rooms`, and indexes
│       ├── auth/
│       │   ├── auth.module.ts
│       │   ├── auth.controller.ts     # POST /auth/google, POST /auth/logout, GET /auth/me
│       │   ├── auth.service.ts        # Verifies Google ID token + manages cookie sessions
│       │   ├── auth.guard.ts          # AuthGuard (strict 401) + OptionalAuthGuard (attaches req.user if cookie valid)
│       │   └── auth.repo.ts                # All Kysely queries for `sessions`
│       ├── users/
│       │   ├── users.module.ts
│       │   └── users.repo.ts                # All Kysely queries for `users`
│       └── rooms/
│           ├── rooms.module.ts
│           ├── rooms.controller.ts    # Create call/broadcast, list, join, end, webhook
│           ├── rooms.service.ts       # Crypto room codes + LiveKit AccessToken & Webhook rules
│           └── rooms.repo.ts                # All Kysely queries for `rooms`
└── frontend/
    ├── .postcssrc.json                # Tailwind v4 PostCSS config
    ├── angular.json
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.app.json
    └── src/
        ├── index.html                 # Includes Google Identity Services script
        ├── main.ts                    # bootstrapApplication(AppComponent, appConfig)
        ├── styles.css                 # @import "tailwindcss";
        ├── environments/
        │   ├── environment.ts         # apiUrl + googleClientId (no secrets)
        │   └── environment.prod.ts
        └── app/
            ├── app.routes.ts          # `/` -> landing, ShellComponent -> `/app`, `/broadcasts`, `/room/:code`
            ├── app.config.ts          # Registers HttpClient + 401 auth interceptor
            ├── app.component.ts       # Root router-outlet only
            ├── core/
            │   ├── models.ts          # Shared User, Room, JoinResponse, BroadcastItem interfaces
            │   ├── auth.service.ts    # Signals for current user + Google login/logout
            │   ├── auth.interceptor.ts # Resets user signal on 401 responses
            │   └── api.service.ts     # Thin HttpClient wrapper (`withCredentials: true`)
            ├── layout/
            │   ├── shell.component.ts # Left sidebar + app router-outlet
            │   └── google-signin.directive.ts # AfterViewInit GIS renderButton wrapper with script-load check
            └── pages/
                ├── landing/
                │   ├── landing.component.ts     # Scroll-driven Awwwards landing page
                │   └── mascot-stage.component.ts # 3D-styled SVG/CSS mascot & logo
                ├── home.component.ts            # The 3 centered boxes (`/app`)
                ├── broadcasts.component.ts      # Public live broadcasts list + pagination
                └── room.component.ts            # LiveKit WebRTC call / broadcast stage
```

## 5. Database Schema, Kysely Repos & Migrations (Neon)

### Migration Runner (`src/db/migrate.ts`)
* Import `'dotenv/config'` at the top of `migrate.ts` so `npm run db:migrate` reads `backend/.env` automatically outside NestJS.
* Configure Kysely's `Migrator` with `migrationTableName: 'migrations'` and `migrationLockTableName: 'migrations_lock'` so Neon visibly tracks applied migrations in the `migrations` table.
* Expose `"db:migrate": "ts-node src/db/migrate.ts"` in `backend/package.json`.

### Typed Schema (`src/db/db.ts`)
* Export `Database` interface along with `Selectable`, `Insertable`, and `Updateable` helper types for `users`, `sessions`, and `rooms` so every `repo.ts` is strictly typed with zero `any` casts.

### Initial Migration (`001_init.ts`)
* **`users` table:**
  * `id`: `uuid` primary key (`default gen_random_uuid()`)
  * `google_id`: `text` unique not null
  * `email`: `text` unique not null
  * `name`: `text` not null
  * `avatar_url`: `text`
  * `created_at`: `timestamptz` default `now()` not null
* **`sessions` table:**
  * `id`: `uuid` primary key (`default gen_random_uuid()`)
  * `user_id`: `uuid` not null references `users(id)` on delete cascade
  * `token_hash`: `text` unique not null
  * `expires_at`: `timestamptz` not null
  * `created_at`: `timestamptz` default `now()` not null
* **`rooms` table:**
  * `id`: `uuid` primary key (`default gen_random_uuid()`)
  * `code`: `text` unique not null
  * `title`: `text`
  * `type`: `text` not null (`'call' | 'broadcast'`)
  * `host_id`: `uuid` not null references `users(id)` on delete cascade
  * `is_live`: `boolean` not null default `true`
  * `created_at`: `timestamptz` default `now()` not null
* **Indexes:**
  * `idx_sessions_token_hash` on `sessions (token_hash)`
  * `idx_rooms_live_broadcasts` on `rooms (is_live, type, created_at desc)`

### Required `repo.ts` Methods
* `users/repo.ts`: `findById(id)`, `upsertGoogleUser({ google_id, email, name, avatar_url })`
* `auth/repo.ts`: `createSession({ user_id, token_hash, expires_at })`, `findUserByValidTokenHash(token_hash)`, `deleteByTokenHash(token_hash)`, `pruneExpiredForUser(user_id)`
* `rooms/repo.ts`: `createRoom({ code, title, type, host_id })`, `findLiveByCode(code)`, `listLiveBroadcasts(limit, offset)`, `endRoomByCode(code)`

## 6. Backend API & Exact Contracts

| Endpoint | Auth | Request / Response Contract |
| :--- | :--- | :--- |
| `POST /auth/google` | Public | Body: `{ idToken: string }`. Verifies via `google-auth-library`, upserts user via `users/repo.ts`, prunes expired sessions and creates opaque session in Neon via `auth/repo.ts`, sets `HttpOnly` `session` cookie, returns `{ user }`. |
| `POST /auth/logout` | Public | Deletes session row from Neon via `auth/repo.ts` and clears `session` cookie. Returns `{ ok: true }`. |
| `GET /auth/me` | Protected (`AuthGuard`) | Returns `{ user }` (or `401`). |
| `POST /rooms/call` | Protected (`AuthGuard`) | Generates crypto-random `code`, inserts `type: 'call'` via `rooms/repo.ts`, returns `{ room, token, livekitUrl }` (`canPublish: true, canSubscribe: true`). |
| `POST /rooms/broadcast` | Protected (`AuthGuard`) | Body: `{ title?: string }`. Generates crypto-random `code`, inserts `type: 'broadcast'` via `rooms/repo.ts`, returns `{ room, token, livekitUrl }` (`canPublish: true, canSubscribe: true`). |
| `GET /rooms/broadcasts` | Public | Query: `?limit=20&offset=0`. Returns `{ broadcasts: Array<{ code, title, hostName, createdAt }> }`. |
| `POST /rooms/:code/join` | `OptionalAuthGuard` | Looks up live room by `code` (returns `404` if not found or `is_live = false`). If `type === 'call'`, requires `req.user` (`401` if missing) and returns `{ room, token, livekitUrl }` with `canPublish: true, canSubscribe: true`. If `type === 'broadcast'`, allows any viewer (authenticated or crypto-random guest identity) and returns `{ room, token, livekitUrl }` with `canPublish: req.user?.id === room.host_id, canSubscribe: true`. |
| `POST /rooms/:code/end` | Protected (`AuthGuard`) | Verifies `req.user.id === room.host_id` (`403` otherwise), sets `is_live = false` via `rooms/repo.ts`. Returns `{ ok: true }`. |
| `POST /rooms/webhook` | LiveKit Signature | Uses `req.rawBody` populated via `rawBody: true` + `type: ['application/json', 'application/webhook+json']` for `WebhookReceiver.receive(rawBody, authHeader)`. On `room_finished`, sets `is_live = false` by room `code` via `rooms/repo.ts`. |

## 7. Environment & Runbook

Include `backend/.env.example`:

```env
DATABASE_URL=postgresql://user:password@ep-xxx-pooler.neon.tech/neondb?sslmode=require
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=your-livekit-api-key
LIVEKIT_API_SECRET=your-livekit-api-secret
FRONTEND_URL=http://localhost:4200
PORT=3000
NODE_ENV=development 
```

Also provide exact terminal commands in a brief `README.md` to:
1. Configure `backend/.env` and `frontend/src/environments/environment.ts`.
2. Install dependencies in `backend/` and `frontend/`.
3. Run `npm run db:migrate` in `backend/` to create the `migrations`, `users`, `sessions`, and `rooms` tables in Neon.
4. Start NestJS (`npm run start:dev`) and Angular (`ng serve`).`