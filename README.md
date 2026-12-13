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

## Done means
Someone opens the link, logs in, books in plain English and sees the booking.
