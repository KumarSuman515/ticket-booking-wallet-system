# Ticket Booking & Wallet System

A full-stack ticket booking platform with an integrated wallet, real-time seat reservation, and an admin management panel.

---

## Project Structure

```
ticket-booking-wallet-system/
│
├── frontend/                         # Next.js 16 frontend (TypeScript + Tailwind CSS)
│   ├── src/
│   │   └── app/                      # App Router pages
│   │       ├── events/               # Event listing + seat selection & booking flow
│   │       ├── bookings/             # My bookings + booking detail
│   │       ├── wallet/               # Wallet balance, top-up, transaction history
│   │       ├── login/ & signup/      # Authentication pages
│   │       ├── admin/                # Admin panel (events, bookings, transactions)
│   │       ├── layout.tsx
│   │       └── page.tsx
│   ├── components/                   # Shared UI components (Navbar, Spinner, Providers)
│   ├── lib/                          # Axios API client + utility functions
│   ├── store/                        # Zustand auth store
│   ├── public/                       # Static assets
│   ├── package.json
│   └── README.md
│
├── backend/                          # Node.js + Express REST API
│   ├── src/
│   │   ├── routes/                   # auth, events, seats, bookings, wallet, admin
│   │   ├── models/                   # Mongoose models (User, Event, Seat, Booking, Wallet, Transaction)
│   │   ├── services/                 # bookingService, walletService (core business logic)
│   │   ├── middleware/               # auth (JWT), errorHandler, idempotency
│   │   ├── jobs/                     # reservationExpiry background cron
│   │   ├── scripts/                  # seed.js, testAll.js
│   │   └── server.js                 # Entry point
│   ├── .env.example
│   ├── package.json
│   └── README.md
│
├── postman/
│   └── ticket-booking-api.json       # Postman collection (import to test all endpoints)
│
├── .gitignore
└── README.md
```

---

## Tech Stack

| | Frontend | Backend |
|---|---|---|
| **Framework** | Next.js 16 (App Router) | Express.js |
| **Language** | TypeScript | JavaScript (Node.js) |
| **Database** | — | MongoDB (Mongoose) |
| **Auth** | JWT via Zustand store | jsonwebtoken + bcryptjs |
| **Styling** | Tailwind CSS v4 | — |
| **State** | Zustand | — |
| **HTTP** | Axios | — |
| **Security** | — | Helmet, CORS, express-rate-limit |

---

## Quick Start

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env   # fill in MONGODB_URI and JWT_SECRET
npm run dev            # starts on http://localhost:5000
```

Seed sample data:

```bash
npm run seed
```

### 2. Frontend

```bash
cd frontend
npm install
# create .env.local with:
# NEXT_PUBLIC_API_URL=http://localhost:5000/api
npm run dev            # starts on http://localhost:3000
```

### 3. Postman

Import `postman/ticket-booking-api.json` into Postman. Run **Auth → Login** first — the JWT is saved automatically to collection variables and used by all subsequent requests.

---

## Key Features

**User**
- Browse and search events by title, venue, or category
- Interactive seat map with live availability
- 5-minute seat reservation hold before payment
- Atomic booking — wallet debit + seat lock in a single MongoDB transaction
- Cancel booking with instant wallet refund
- Wallet top-up and full transaction history

**Admin**
- Create, edit, and delete events
- Bulk-create seats with custom row labels
- View and manage all bookings across users
- Two-step cancel + refund flow (cancel now, refund separately)
- Dashboard stats — users, bookings, and total revenue

**Engineering**
- Idempotency keys on all mutating endpoints (safe client retries)
- Optimistic concurrency on wallet to prevent race conditions
- Background job auto-releases expired reservations
- JWT-based auth with role guards (`user` / `admin`)
- Global error handler with consistent response shape

---

## Environment Variables

### Backend (`.env`)

| Variable | Description |
|---|---|
| `PORT` | Server port (default `5000`) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Long random secret for signing JWTs |
| `JWT_EXPIRES_IN` | Token expiry (default `7d`) |
| `FRONTEND_URL` | CORS allowed origin (default `http://localhost:3000`) |

### Frontend (`.env.local`)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL (default `http://localhost:5000/api`) |

---

## API Overview

| Group | Base Path | Auth |
|---|---|---|
| Auth | `/api/auth` | Public |
| Events | `/api/events` | Public (read) / Admin (write) |
| Seats | `/api/seats` | User |
| Bookings | `/api/bookings` | User |
| Wallet | `/api/wallet` | User |
| Admin | `/api/admin` | Admin |

Full API reference → [`backend/README.md`](./backend/README.md)  
Frontend pages reference → [`frontend/README.md`](./frontend/README.md)
