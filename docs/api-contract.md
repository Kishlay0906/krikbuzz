# Krikbuzz Live API Contract

## Overview

This document defines the HTTP and WebSocket interfaces for
Krikbuzz Live. It describes the target API contract, including
endpoints that are still under development.

## Base URLs

| Environment | URL |
|---|---|
| Local HTTP | http://localhost:4000 |
| Local WebSocket | ws://localhost:4000/ws |

## Authentication

Protected HTTP endpoints require a Bearer token in the
Authorization header.

```http
Authorization: Bearer <token>
```

Supported roles:

- fan
- admin

Public registration creates a fan account.

## Required HTTP Endpoints

| Method | Endpoint | Access | Status |
|---|---|---|---|
| GET | `/api/health` | Public | Implemented |
| POST | `/api/auth/signup` | Public | Planned |
| POST | `/api/auth/login` | Public | Planned |
| GET | `/api/matches` | Public | Planned |
| GET | `/api/matches/:id/balls?since=<seq>` | Public | Planned |
| POST | `/api/matches/:id/predictions` | Authenticated | Planned |
| GET | `/api/matches/:id/leaderboard` | Public | Planned |
| POST | `/api/matches/:id/chat` | Authenticated | Planned |
| POST | `/api/matches/:id/ask` | Authenticated | Planned |
| POST | `/api/matches/:id/simulate` | Admin | Planned |

## 1. Health Check

`GET /api/health`

Returns HTTP 200.

```json
{
  "status": "ok"
}
```

## 2. User Registration

`POST /api/auth/signup`

Request body:

```json
{
  "name": "Demo User",
  "email": "fan@example.com",
  "password": "ExamplePassword123!"
}
```

Successful response example:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "user-id",
    "name": "Demo User",
    "email": "fan@example.com",
    "role": "fan"
  }
}
```

Passwords and password hashes must never appear in responses.

## 3. User Login

`POST /api/auth/login`

```json
{
  "email": "fan@example.com",
  "password": "ExamplePassword123!"
}
```

Returns a token and the authenticated user's public information
using the same response structure as registration.

## 4. Match Listing

`GET /api/matches`

Returns available matches and their current score snapshots.

The response must include the continuously running match with
the ID `demo`.

Each snapshot will include its latest committed sequence number.

## 5. Delivery History

`GET /api/matches/:id/balls?since=<seq>`

Example:

```http
GET /api/matches/demo/balls?since=120
```

Response format:

```json
{
  "balls": []
}
```

Requirements:

- Return every delivery strictly after the supplied sequence.
- Sort deliveries by increasing sequence number.
- Include legal deliveries, wides and no-balls.
- Return an empty array when no newer deliveries exist.

## 6. Submit Prediction

`POST /api/matches/:id/predictions`

```json
{
  "innings": 1,
  "over": 8,
  "bucket": "6-10"
}
```

Accepted buckets:

- `0-5`
- `6-10`
- `11+`

Rules:

- One prediction per user per over in each innings and match cycle.
- Predictions close when the first delivery of the over occurs.
- Extras count towards the over total.
- Correct predictions receive 10 points.
- Adjacent predictions receive 3 points.
- Other predictions receive 0 points.
- Incomplete final overs are voided under the current design.

## 7. Leaderboard

`GET /api/matches/:id/leaderboard`

Returns users ranked by accumulated prediction points
for the current match cycle.

Rankings update after completed overs are scored.

## 8. Fan Chat

`POST /api/matches/:id/chat`

```json
{
  "text": "What a brilliant shot!"
}
```

Rules:

- Messages must contain visible text, numbers, punctuation or symbols.
- Messages are limited to 500 Unicode code points after trimming.
- Invalid message bodies return HTTP 400.
- Maximum five messages per user in a rolling ten-second window.
- Exceeding the limit returns HTTP 429.
- Abusive content returns HTTP 422.
- Only approved messages are stored and broadcast.
- Moderation failures must keep unapproved messages private.

## 9. Ask the Match

`POST /api/matches/:id/ask`

```json
{
  "question": "Who is the top scorer?"
}
```

Response format:

```json
{
  "answer": "No batting records are available yet."
}
```

Answers must use verified match records.

Unsupported statistics must be identified as unavailable.

## 10. Manual Simulation

`POST /api/matches/:id/simulate`

Restricted to administrators.

- Missing or invalid authentication returns HTTP 401.
- Insufficient permissions return HTTP 403.
- Manual and automatic simulation use the same match service.

## WebSocket Contract

Connection format:

```text
/ws?matchId=<id>&since=<seq>
```

Local example:

```text
ws://localhost:4000/ws?matchId=demo&since=120
```

Minimum delivery event structure:

```json
{
  "type": "ball",
  "seq": 121
}
```

### Delivery guarantees

- Every delivery receives an increasing integer sequence.
- Sequence numbers continue across demo match cycles.
- Missed deliveries are replayed in ascending order.
- Replay completes before subsequent live deliveries are sent.
- Duplicate deliveries are ignored by the client.
- Commentary events do not advance the delivery sequence.

### Performance targets

- At least one simulated delivery every three seconds.
- Every live delivery reaches all 50 connected test clients
  within one second.
- AI generation does not block delivery broadcasting.

## Error Response Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid request body"
  }
}
```

## HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 400 | Invalid request |
| 401 | Authentication required or invalid |
| 403 | Insufficient permissions |
| 404 | Resource or route not found |
| 409 | Resource conflict |
| 413 | Request body too large |
| 422 | Content rejected by moderation |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 503 | Service temporarily unavailable |