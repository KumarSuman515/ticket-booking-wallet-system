# Ticket Booking & Wallet System — Backend

REST API built with **Node.js + Express + MongoDB** that powers a ticket booking platform with an integrated wallet, seat reservation, and admin management system.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js |
| Framework | Express.js |
| Database | MongoDB (via Mongoose) |
| Authentication | JWT (jsonwebtoken) |
| Password Hashing | bcryptjs |
| Security | Helmet, CORS, express-rate-limit |
| Logging | Morgan |
| Dev Server | Nodemon |

---

## Project Structure

```
backend/
├── src/
│   ├── server.js               # App entry point — middleware, routes, DB connection
│   ├── routes/
│   │   ├── auth.js             # Signup, login, admin login, /me
│   │   ├── events.js           # CRUD for events (list is public, write is admin-only)
│   │   ├── seats.js            # Seat listing, reserve, release, bulk create
│   │   ├── bookings.js         # Create booking, list my bookings, cancel
│   │   ├── wallet.js           # Get balance, top-up, transaction history
│   │   └── admin.js            # Admin: bookings, transactions, users, stats
│   ├── models/
│   │   ├── User.js             # User schema (bcrypt password hashing)
│   │   ├── Wallet.js           # Wallet with optimistic concurrency versioning
│   │   ├── Event.js            # Event schema (title, venue, date, price, seats)
│   │   ├── Seat.js             # Per-seat schema with reservation expiry
│   │   ├── Booking.js          # Booking document linking user, event, seats, tx
│   │   └── Transaction.js      # Wallet transaction ledger (credit/debit/refund)
│   ├── services/
│   │   ├── bookingService.js   # Core booking logic with MongoDB transactions
│   │   └── walletService.js    # Wallet credit/debit with optimistic locking
│   ├── middleware/
│   │   ├── auth.js             # JWT authenticate + requireAdmin guards
│   │   ├── errorHandler.js     # Centralised AppError class and global error handler
│   │   └── idempotency.js      # Idempotency-Key header middleware (in-memory cache)
│   ├── jobs/
│   │   └── reservationExpiry.js  # Background cron job — releases expired reservations
│   └── scripts/
│       ├── seed.js             # Seeds DB with sample events, users, seats
│       └── testAll.js          # Manual integration test script
├── .env.example
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- MongoDB (local or Atlas)

### Installation

```bash
cd backend
npm install
```

### Environment Setup

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

```env
PORT=5000
NODE_ENV=development

MONGODB_URI=mongodb://localhost:27017/tickethub

# Generate with: node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
JWT_SECRET=your_long_random_secret_here
JWT_EXPIRES_IN=7d

FRONTEND_URL=http://localhost:3000
```

### Run

```bash
# Development (with auto-reload)
npm run dev

# Production
npm start

# Seed the database with sample data
npm run seed
```

Server starts on `http://localhost:5000`.

---

## API Reference

All endpoints are prefixed with `/api`. Amounts are in **paise** (integer) — e.g. `50000` = ₹500.

### Health Check

```
GET /health
```

---

### Auth — `/api/auth`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/signup` | Public | Register a new user |
| `POST` | `/login` | Public | User login |
| `POST` | `/admin/login` | Public | Admin login |
| `GET` | `/me` | User | Get current user profile |

**Signup / Login body:**
```json
{ "name": "Jane Doe", "email": "jane@example.com", "password": "secret123" }
```

**Response:**
```json
{
  "success": true,
  "token": "<jwt>",
  "user": { "_id": "...", "name": "Jane Doe", "email": "jane@example.com", "role": "user" }
}
```

---

### Events — `/api/events`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/` | Public | List events (paginated, filterable) |
| `GET` | `/:id` | Public | Get single event |
| `POST` | `/` | Admin | Create event |
| `PUT` | `/:id` | Admin | Update event |
| `DELETE` | `/:id` | Admin | Delete event |

**Query params for `GET /`:** `page`, `limit`, `status`, `category`, `search`

**Create event body:**
```json
{
  "title": "Rock Night",
  "description": "Live rock concert",
  "venue": "City Arena",
  "date": "2026-12-25T19:00:00Z",
  "pricePerSeat": 50000,
  "totalSeats": 200,
  "category": "Music",
  "status": "upcoming"
}
```

---

### Seats — `/api/seats`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/event/:eventId` | User | Get all seats for an event |
| `POST` | `/reserve` | User | Reserve seats (5-min hold) |
| `POST` | `/release` | User | Release reserved seats |
| `POST` | `/bulk` | Admin | Bulk-create seats for an event |

**Reserve body:**
```json
{ "eventId": "...", "seatIds": ["...", "..."] }
```
Include `Idempotency-Key: <uuid>` header to prevent duplicate reservations.

**Seat statuses:** `available` → `reserved` (5 min) → `booked`

---

### Bookings — `/api/bookings`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `POST` | `/` | User | Create booking (debits wallet atomically) |
| `GET` | `/my` | User | List own bookings (paginated) |
| `GET` | `/:id` | User | Get booking detail |
| `POST` | `/:id/cancel` | User | Cancel booking + auto-refund |

**Create booking body:**
```json
{ "eventId": "...", "seatIds": ["...", "..."] }
```
Include `Idempotency-Key: <uuid>` header to prevent duplicate bookings on retry.

**Booking statuses:** `pending` → `confirmed` → `cancelled` / `refunded`

---

### Wallet — `/api/wallet`

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| `GET` | `/` | User | Get wallet balance |
| `POST` | `/add` | User | Top-up wallet |
| `GET` | `/transactions` | User | Get transaction history (paginated) |

**Top-up body:**
```json
{ "amount": 100000 }
```
Include `Idempotency-Key: <uuid>` header. Max single top-up: ₹1,00,000 (10,000,000 paise).

---

### Admin — `/api/admin`

All routes require admin JWT.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/bookings` | All bookings (filterable by status, eventId, search) |
| `POST` | `/bookings/:id/cancel` | Cancel a booking |
| `POST` | `/bookings/:id/refund` | Issue wallet refund for a cancelled booking |
| `GET` | `/transactions` | All transactions (filterable by type, userId, search) |
| `GET` | `/users` | All users with wallet balance |
| `GET` | `/stats` | Dashboard stats (users, events, bookings, revenue) |

---

## Key Design Decisions

### Atomic Bookings (MongoDB Transactions)
The `createBooking` flow runs inside a multi-document MongoDB transaction:
1. Validates all reserved seats belong to the user and haven't expired
2. Debits wallet (with optimistic concurrency)
3. Marks seats as `booked`
4. Creates a `Booking` document
5. Decrements `event.availableSeats`

Either all steps succeed or the entire operation rolls back.

### Idempotency
Mutating endpoints (`POST /bookings`, `POST /wallet/add`, `POST /seats/reserve`) accept an `Idempotency-Key` header. The same key within 24 hours returns the cached response instead of re-running the operation — safe for client retries.

### Optimistic Concurrency on Wallet
`Wallet` documents use a `version` counter. `walletService` uses `findOneAndUpdate` with a version check to prevent concurrent debits from racing against each other.

### Seat Reservation Expiry
Seats are held for **5 minutes** after reservation. A background cron job (`reservationExpiry.js`) automatically releases expired reservations. The seats endpoint also triggers a release sweep before returning results.

### Admin Cancel vs. User Cancel
- **User cancel** — immediately issues a wallet refund in the same transaction.
- **Admin cancel** — marks the booking `cancelled`; admin must separately call `/refund` to issue the wallet credit (giving control over when/whether to refund).

---

## Rate Limiting

| Scope | Limit |
|-------|-------|
| All `/api/*` routes | 1,000 requests / 15 min per IP |
| `/api/auth` routes | 100 requests / 15 min per IP |

---

## Error Format

All errors follow a consistent shape:

```json
{
  "success": false,
  "message": "Human-readable error description",
  "statusCode": 400
}
```
