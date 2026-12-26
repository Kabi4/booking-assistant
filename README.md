# Booking Assistant

![CI](https://github.com/Kabi4/booking-assistant/actions/workflows/ci.yml/badge.svg)

Book appointments in plain English: "Book me with Dr. Rao next Tuesday afternoon"
→ checks real availability → books the slot.

## Problem
Booking means clicking through calendars and forms. Saying what you want should be enough.

## Users
- Client: books, checks and cancels appointments in chat.
- Providers and their working hours come from a seed script (no admin UI in v1).

## Features (v1)
1. Chat that calls tools: `check_availability`, `create_booking`, `cancel_booking`
2. No double-booking, even with two requests at the same moment
3. Login and a "My bookings" page
4. Streaming replies
5. Eval set of ~30 prompts: pass rate, cost per conversation, response time

## Out of scope (v1)
Payments, SMS/email reminders, Google Calendar sync, a provider dashboard, a mobile app.

## Stack
Next.js · NestJS · PostgreSQL · LLM API with tool use · AWS CDK · GitHub Actions

## Auth
Amazon Cognito only (no NextAuth). The browser logs in through the Cognito hosted UI using the authorization code flow with PKCE (SPA app client, no client secret). The web app sends the access token as `Authorization: Bearer <token>`; the API verifies it against the user pool's JWKS and uses the `sub` claim as the user ID. The web app holds no secrets.

Cognito setup:
- User pool: sign in with email, required attribute `email`, no custom attributes.
- App client: type SPA (no secret), scopes `openid email profile`.
- Callback URL `http://localhost:3000/auth/callback`, sign-out URL `http://localhost:3000`.
- A Cognito domain (hosted UI) must exist.

## Environment
Copy the examples and fill them in. The real files are git-ignored.

| File | Variable | Notes |
|---|---|---|
| `apps/web/.env` | `NEXT_PUBLIC_API_URL` | API base URL, e.g. `http://localhost:3001` |
| | `NEXT_PUBLIC_COGNITO_USER_POOL_ID` | e.g. `ap-south-1_xxxxxxxxx` (region is read from it) |
| | `NEXT_PUBLIC_COGNITO_CLIENT_ID` | SPA app client ID |
| | `NEXT_PUBLIC_COGNITO_DOMAIN` | hosted UI domain, no `https://` |
| `apps/api/.env` | `DATABASE_URL` | Postgres connection string |
| | `ANTHROPIC_API_KEY` | secret, API only |
| | `BOOKING_TIMEZONE` | default `UTC` |
| | `COGNITO_USER_POOL_ID` | same pool as the web app |
| | `COGNITO_CLIENT_ID` | same app client as the web app |

## Done means
Someone opens the link, logs in, books in plain English and sees the booking.
