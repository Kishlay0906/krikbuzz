# Krikbuzz Live

A real-time cricket match centre that brings live scoring,
ball-by-ball commentary, fan predictions, interactive chat
and AI-powered match insights into a single application.

## Overview

Following a live cricket match often involves switching between
scorecards, commentary feeds, statistics and discussions.

Krikbuzz Live aims to combine these experiences into a responsive,
mobile-first web application where users can follow a match,
interact with other fans and access match statistics in real time.

The application will use a continuously running cricket simulator
to provide a live match experience independent of external cricket
data providers.

## Planned Features

### Live Match Centre

- Real-time scoreboard and ball-by-ball updates
- Batting and bowling statistics
- Current run rate and innings tracking
- Automatic reconnection and missed delivery recovery
- Persistent match history

### Authentication

- User registration and login
- JWT-based authentication
- Role-based access control for fans and administrators

### Fan Predictions

- Upcoming over run predictions
- Automatic prediction locking
- Points-based scoring system
- Live leaderboard updates

### Fan Chat

- Real-time match-specific chat
- Message rate limiting
- AI-powered content moderation

### AI Integration

- Ball-by-ball commentary generation
- Match-related question answering
- Database-backed statistical responses
- Asynchronous AI processing

### Additional Features

- AI-generated innings summaries
- Offline scorecard access
- Wicket notifications
- Voice-based match questions
- Multi-instance WebSocket scaling

## Planned Technology Stack

| Layer | Technology |
|-------|------------|
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | PostgreSQL |
| ORM | Prisma |
| Real-time Communication | WebSockets (ws) |
| Authentication | JWT, Argon2id |
| Validation | Zod |
| AI Integration | Google Gemini API |
| Containerization | Docker Compose |
| Distributed Messaging | Redis Pub/Sub |
| Testing | Vitest, Supertest, Playwright |

## Planned Repository Structure

```text
krikbuzz/
├── backend/       # REST APIs, cricket engine, WebSockets and workers
├── frontend/      # React web application
├── shared/        # Shared types and validation schemas
├── tests/         # End-to-end and load tests
├── docs/          # Architecture and technical documentation
├── .gitignore
└── README.md
```

## Development Roadmap

- [x] Phase 01 - Repository and environment setup
- [x] Phase 02 - Backend foundation and API contract
- [ ] Phase 03 - Database design and persistence
- [ ] Phase 04 - Authentication and authorization
- [ ] Phase 05 - Cricket scoring engine
- [ ] Phase 06 - Match simulator and REST APIs
- [ ] Phase 07 - WebSockets and reconnect recovery
- [ ] Phase 08 - Frontend and live match centre
- [ ] Phase 09 - Predictions and leaderboard
- [ ] Phase 10 - Real-time chat and AI moderation
- [ ] Phase 11 - AI commentary and match questions
- [ ] Phase 12 - Product polish and acceptance testing
- [ ] Phase 13 - Optional enhancements
- [ ] Phase 14 - Production readiness and documentation
- [ ] Phase 15 - Deployment and final verification

## Engineering Objectives

- Deliver live score updates within one second.
- Preserve delivery ordering during network interruptions.
- Prevent duplicate predictions and inconsistent scoring.
- Ensure AI processing does not delay live match updates.
- Generate statistical answers from verified match records.
- Maintain persistent and recoverable application state.

## Documentation

- [API Contract](docs/api-contract.md)

## Start the Backend

```bash
npm run dev -w backend

## Local Development Setup

### Prerequisites

- Node.js 24
- npm
- Docker Desktop with Docker Compose
- Git

### Clone the repository

```bash
git clone https://github.com/Kishlay0906/krikbuzz.git
cd krikbuzz
```

### Install dependencies

```bash
npm ci
```

### Initialize local environment variables

```bash
node scripts/init-env.mjs
```

This generates a private `.env` file containing local database
credentials and a JWT secret.

The initialization script preserves existing environment files.
Additional configuration variables are documented in `.env.example`.

### Start PostgreSQL

```bash
docker compose up -d --wait db
```

### Build shared contracts

```bash
npm run build -w @krikbuzz/shared
```

### Start the frontend

```bash
npm run dev -w frontend
```

The development server normally runs at http://localhost:5173.

### Code quality checks

```bash
npm run lint
npm run format:check
npm run typecheck --workspaces
```

## Development Status

The initial development environment includes the frontend,
backend and shared TypeScript workspaces, code quality tooling
and a persistent local PostgreSQL database.

HTTP endpoints, authentication, cricket simulation and real-time
match features are under development.