# Krikbuzz

A real-time cricket match centre combining live scoring,
AI-assisted commentary, interactive predictions, fan chat
and intelligent match insights.

[Live Application](https://krikbuzz-s2dx.onrender.com)

[Live Match](https://krikbuzz-s2dx.onrender.com/matches/demo)

## Overview

Krikbuzz simulates continuous five-over cricket matches between
India and Australia using a persistent cricket scoring engine.

The application delivers real-time match updates through
WebSockets while independently processing commentary,
predictions, moderation and innings summaries.

## Features

### Live Match Centre

- Ball-by-ball live scoring
- Batting and bowling scorecards
- Wides, no-balls, byes and leg-byes
- Automatic strike rotation
- Innings transitions and target calculation
- Continuous match simulation
- Persistent match state and restart recovery

### Real-Time Communication

- Match-specific WebSocket rooms
- Sequence-based delivery ordering
- Automatic reconnection
- Missed delivery recovery
- Heartbeat monitoring
- Persistent delivery history

### AI Commentary

- Gemini and Groq integration
- Persistent AI-reviewed commentary cache
- 44 commentary variants across 11 simulator patterns
- Delivery-specific factual validation
- Asynchronous background processing
- Retry and job recovery mechanisms

### AI Match Intelligence

- Natural-language match questions
- Database-backed statistical answers
- Grounded innings summaries
- Quota-aware model failover
- Scorecard-based fallback responses
- Voice-based questions on supported browsers

### Predictions

- Upcoming over predictions
- Automatic prediction locking
- Duplicate submission prevention
- Idempotent prediction settlement
- Live leaderboard

### Authentication and Chat

- JWT authentication
- Argon2id password hashing
- Fan and administrator roles
- Match-specific chat
- Message rate limiting
- Content moderation

### Progressive Web Application

- Offline access to saved scorecards
- Last-saved timestamp
- Web Push wicket alerts
- Responsive mobile interface
- Interactive 3D cricket animations

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Animation | Three.js, React Three Fiber |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time | WebSockets |
| Authentication | JWT, Argon2id |
| Validation | Zod |
| AI | Gemini, Groq |
| Notifications | Web Push API |
| Testing | Vitest, Supertest |
| Local infrastructure | Docker Compose |
| Deployment | Render, Neon |

## Repository Structure

- `backend/` — APIs, cricket engine, workers and WebSockets
- `frontend/` — React application and service worker
- `shared/` — Shared TypeScript contracts
- `docs/` — Technical documentation
- `scripts/` — Environment setup utilities

## Architecture

The simulator generates a delivery every 2.5 seconds under
normal operating conditions.

Each delivery updates the match state and delivery history
inside a PostgreSQL transaction.

After committing the transaction, the server broadcasts the
delivery to connected clients.

Background workers independently process AI commentary,
innings summaries and prediction settlement.

Clients reconnect using their last received sequence number
to recover missed deliveries.

## Local Setup

### Prerequisites

- Node.js 24
- npm
- Docker Desktop
- Git

### 1. Clone and install

```bash
git clone https://github.com/Kishlay0906/krikbuzz.git
cd krikbuzz
npm ci
```

### 2. Initialize environment

```bash
node scripts/init-env.mjs
```

Confirm that the root `.env` contains:

```env
PORT=43129
CLIENT_ORIGIN=http://localhost:5173
```

Optional environment variables for AI features:

```env
GEMINI_API_KEY=
GROQ_API_KEY=
```

For Web Push, set VAPID_SUBJECT to a valid mailto contact
in `.env`, then run:

```bash
node backend/scripts/setup-push.mjs
```

Never commit private environment variables.

### 3. Start PostgreSQL

```bash
docker compose up -d --wait db
```

### 4. Prepare the database

```bash
npm run build -w shared
cd backend
npx prisma generate
npx prisma migrate deploy
npm run build
node --env-file=../.env dist/scripts/seed-demo.js
cd ..
```

### 5. Start backend

```bash
npm run dev -w backend
```

### 6. Start frontend

Open another terminal in the repository root.

```bash
npm run dev -w frontend
```

Open http://localhost:5173

## Testing

### Code quality and builds

```bash
npm run lint
npm run build -w shared
npm run build -w backend
npm run build -w frontend
```

### Backend tests

```bash
cd backend
npm test
```

### Database integration tests

Use a local PostgreSQL installation with permission to
create temporary test databases.

```bash
node --env-file=../.env scripts/test-db.mjs
node --env-file=../.env scripts/test-db.mjs --commentary
node --env-file=../.env scripts/test-db.mjs --summaries
node --env-file=../.env scripts/test-db.mjs --summary-ws
node --env-file=../.env scripts/test-db.mjs --ask
node --env-file=../.env scripts/test-db.mjs --ask-api
node --env-file=../.env scripts/test-db.mjs --restart
node --env-file=../.env scripts/test-db.mjs --reconnect
```

### WebSocket load testing

Start the backend before running these commands from
the backend directory.

```bash
node scripts/test-ws-load.mjs http://127.0.0.1:43129
node scripts/check-ws-load.mjs
```

## Verification Results

Results recorded during development across separate test runs.

| Test | Observed result |
|---|---|
| Backend automated tests | 314 passed |
| Concurrent WebSocket clients | 50 |
| Local WebSocket receipts | 250/250 |
| Local maximum measured latency | 294 ms |
| Reconnection recovery | 111 ordered deliveries |
| Restart recovery | Passed |
| Production commentary sample | 130/130 deliveries |
| Production innings summary sample | 4/4 accurate |
| Offline scorecard | Passed |

## Demo Guide

1. Open the deployed application.
2. Navigate to the live match.
3. Observe live deliveries and commentary.
4. Register a fan account.
5. Submit an upcoming-over prediction.
6. Explore the leaderboard and match chat.
7. Ask a question such as "Who is the top scorer?"
8. Observe the innings summary after an innings ends.
9. Enable wicket alerts on a supported device.
10. Reload offline after the service worker has activated
    to inspect the saved scorecard.

## Assumptions and Limitations

- Matches use simulated cricket data and fictional players.
- The demo runs five-over innings.
- The deployment uses a single application instance.
- AI availability depends on provider quotas.
- Cached commentary variants reduce external API usage.
- Free hosting may introduce cold starts and latency spikes.
- Push and voice support depend on browser capabilities.
- Measured performance represents sampled test conditions.

## Author

Kishlay Anand
Indian Institute of Technology Kharagpur