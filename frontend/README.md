# Ticket Booking & Wallet System — Frontend

A **Next.js 16** web application for browsing events, selecting seats, and managing bookings through an integrated wallet. Includes a separate admin panel for managing events, bookings, and users.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| State Management | Zustand (with persistence) |
| HTTP Client | Axios |
| Icons | lucide-react |
| Notifications | react-hot-toast |

---

## Project Structure

```
my-app/
├── app/
│   ├── page.tsx                    # Root — redirects to /events
│   ├── layout.tsx                  # Root layout with Navbar and Providers
│   ├── globals.css                 # Global Tailwind styles
│   ├── login/page.tsx              # User login
│   ├── signup/page.tsx             # User registration
│   ├── events/
│   │   ├── page.tsx                # Event listing with search & filters
│   │   └── [id]/seats/page.tsx     # Seat map + reservation + booking flow
│   ├── bookings/
│   │   ├── page.tsx                # My bookings list
│   │   └── [id]/page.tsx           # Booking detail & cancel
│   ├── wallet/page.tsx             # Wallet balance, top-up, transaction history
│   └── admin/
│       ├── events/page.tsx         # Admin: create/edit/delete events + manage seats
│       ├── bookings/page.tsx       # Admin: view/cancel/refund all bookings
│       └── transactions/page.tsx   # Admin: view all transactions
├── components/
│   ├── Navbar.tsx                  # Top navigation bar (auth-aware, role-aware)
│   ├── Providers.tsx               # React context/toast providers wrapper
│   └── Spinner.tsx                 # Loading spinner (inline + full-page variants)
├── lib/
│   ├── api.ts                      # Axios instance + all API call functions
│   └── utils.ts                    # Currency formatting, date helpers, idempotency key gen
├── store/
│   └── authStore.ts                # Zustand auth store (persisted to localStorage)
├── public/                         # Static assets
├── next.config.ts
├── tailwind.config (via postcss.config.mjs)
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js 18+
- Backend API running (see `backend/README.md`)

### Installation

```bash
cd frontend/my-app
npm install
```

### Environment Setup

Create a `.env.local` file in `my-app/`:

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

If the variable is not set, it defaults to `http://localhost:5000/api`.

### Run

```bash
# Development
npm run dev

# Production build
npm run build
npm start

# Lint
npm run lint
```

App runs on `http://localhost:3000`.

---

## Pages & Features

### Public Pages

#### `/events` — Event Listing
- Browse all upcoming events in a card grid
- Search by title, description, or venue
- Filter by category
- Pagination support
- Each card shows title, venue, date, price, and available seat count

#### `/login` & `/signup` — Authentication
- JWT-based login and registration
- Token stored in `localStorage` via Zustand persist middleware
- Auto-redirect to `/events` on success
- 401 responses globally redirect back to `/login`

---

### User Pages (requires login)

#### `/events/[id]/seats` — Seat Selection & Booking
This is the core booking flow, split into three steps:

**Step 1 — Select**
- Visual seat map grouped by row/section
- Color-coded seat states: available (white), selected (indigo), reserved (yellow), booked (grey)
- Select up to 10 seats
- Live booking summary sidebar with total amount and wallet balance check

**Step 2 — Confirm**
- Seats are reserved via `POST /api/seats/reserve` with a 5-minute hold
- Countdown timer shows remaining reservation time
- If timer hits zero, reservation is released and user returns to step 1
- "Confirm & Pay" button debits wallet and confirms the booking atomically
- Insufficient balance warning with a link to the wallet top-up page

**Step 3 — Success**
- Confirmation screen with booking summary
- Links to "View Bookings" and "More Events"

#### `/bookings` — My Bookings
- Paginated list of all personal bookings
- Filter by status (`confirmed`, `cancelled`, `refunded`)
- Each card shows event name, venue, date, seat numbers, amount, and status badge

#### `/bookings/[id]` — Booking Detail
- Full booking information with event details
- Cancel button for `confirmed` bookings (triggers auto-refund)

#### `/wallet` — Wallet
- Current balance display
- Top-up form (amount in rupees, converted to paise before API call)
- Idempotency key generated per top-up to prevent duplicate charges on retry
- Paginated transaction history (credit / debit / refund) with timestamps

---

### Admin Pages (requires admin role)

#### `/admin/events` — Event Management
- View all events in a table
- Create new events (title, venue, date, price, seat count, category, status)
- Edit existing event details
- Delete events
- Bulk-create seats for an event (with optional row labeling e.g. `A,B,C`)

#### `/admin/bookings` — Booking Management
- View all bookings across all users
- Filter by status and search by user name/email
- Cancel any confirmed booking
- Issue refund for cancelled bookings separately

#### `/admin/transactions` — Transaction Management
- View all wallet transactions across all users
- Filter by transaction type (`credit`, `debit`, `refund`)
- Search by user name/email

---

## State Management

Auth state is managed by a **Zustand store** (`store/authStore.ts`) with `persist` middleware:

```ts
const { user, token, isAuthenticated, setAuth, logout } = useAuthStore();
```

State is stored under `auth-storage` in `localStorage` and rehydrated on page load. The Axios interceptor reads `token` directly from `localStorage` to attach the `Authorization: Bearer <token>` header on every request.

---

## API Layer

All API calls are centralised in `lib/api.ts`. The file exports one Axios instance and grouped API objects:

```ts
import { authApi, eventsApi, seatsApi, bookingsApi, walletApi, adminApi } from '@/lib/api';
```

**Idempotency** — `bookingsApi.create`, `walletApi.addMoney`, and `seatsApi.reserve` all accept an `idempotencyKey` parameter. Pass a UUID (generated via `generateIdempotencyKey()` from `lib/utils.ts`) to prevent duplicate operations on network retries.

---

## Utility Functions (`lib/utils.ts`)

| Function | Description |
|---|---|
| `formatCurrency(paise)` | Converts paise to ₹ string e.g. `50000` → `₹500.00` |
| `formatDate(dateStr)` | Formats ISO date to readable locale string |
| `generateIdempotencyKey()` | Returns a UUID v4 string for idempotent requests |
| `getRemainingTime(until)` | Returns `m:ss` countdown string from an ISO date |

---

## Role-Based Access

| Route | User | Admin |
|-------|------|-------|
| `/events` | ✅ | ✅ |
| `/events/[id]/seats` | ✅ | Redirected to `/admin/events` |
| `/bookings` | ✅ | — |
| `/wallet` | ✅ | — |
| `/admin/*` | Redirected to `/login` | ✅ |

Role is read from `useAuthStore().user.role`. Admin routes redirect non-admin users on mount.
