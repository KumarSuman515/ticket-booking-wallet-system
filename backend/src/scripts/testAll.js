/**
 * Comprehensive test script for all 5 critical requirements:
 * 1. Concurrency (no double booking)
 * 2. Atomic transactions
 * 3. Reservation expiry
 * 4. Idempotent API behavior
 * 5. Edge cases & failure scenarios
 */

require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const http = require('http');

const BASE = 'http://localhost:5000/api';
let passed = 0;
let failed = 0;

// ── HTTP helper ───────────────────────────────────────────────────────────────
function req(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: 'localhost', port: 5000,
      path: `/api${path}`, method,
      headers: {
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        ...headers,
      },
    };
    const r = http.request(options, (res) => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    r.on('error', reject);
    if (payload) r.write(payload);
    r.end();
  });
}

function pass(name) { console.log(`  ✅ PASS | ${name}`); passed++; }
function fail(name, reason) { console.log(`  ❌ FAIL | ${name} — ${reason}`); failed++; }
function section(title) { console.log(`\n${'═'.repeat(60)}\n  ${title}\n${'═'.repeat(60)}`); }

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

// ── Setup: get tokens + event + seats ────────────────────────────────────────
async function setup() {
  const userLogin  = await req('POST', '/auth/login',        { email: 'user@demo.com',  password: 'password123' });
  const aliceLogin = await req('POST', '/auth/login',        { email: 'alice@demo.com', password: 'password123' });
  const bobLogin   = await req('POST', '/auth/login',        { email: 'bob@demo.com',   password: 'password123' });
  const adminLogin = await req('POST', '/auth/admin/login',  { email: 'admin@demo.com', password: 'password123' });

  const userTok  = userLogin.body.token;
  const aliceTok = aliceLogin.body.token;
  const bobTok   = bobLogin.body.token;
  const adminTok = adminLogin.body.token;

  const eventsRes = await req('GET', '/events?limit=10');
  const event = eventsRes.body.events[0];

  // Add MORE money to wallets for testing (multiple idempotency keys to ensure credit)
  for (let i = 0; i < 3; i++) {
    await req('POST', '/wallet/add', { amount: 1000000 }, { Authorization: `Bearer ${userTok}`,  'Idempotency-Key': `setup-user-wallet-${i}`  });
    await req('POST', '/wallet/add', { amount: 1000000 }, { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': `setup-alice-wallet-${i}` });
    await req('POST', '/wallet/add', { amount: 1000000 }, { Authorization: `Bearer ${bobTok}`,   'Idempotency-Key': `setup-bob-wallet-${i}`   });
  }
  // Verify balances
  const uw = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
  const aw = await req('GET', '/wallet', null, { Authorization: `Bearer ${aliceTok}` });
  const bw = await req('GET', '/wallet', null, { Authorization: `Bearer ${bobTok}` });
  console.log(`Wallets — User:₹${uw.body.wallet.balance/100} Alice:₹${aw.body.wallet.balance/100} Bob:₹${bw.body.wallet.balance/100}`);

  const seatsRes = await req('GET', `/seats/event/${event._id}`, null, { Authorization: `Bearer ${userTok}` });
  const available = seatsRes.body.seats.filter(s => s.status === 'available');

  return { userTok, aliceTok, bobTok, adminTok, event, seats: available };
}

// ─────────────────────────────────────────────────────────────────────────────
async function runAllTests() {
  console.log('\n🚀 Starting Critical Requirements Test Suite\n');

  const { userTok, aliceTok, bobTok, adminTok, event, seats } = await setup();
  console.log(`Setup done | Event: "${event.title}" | Available seats: ${seats.length}`);

  // ══════════════════════════════════════════════════════════════════════════
  section('1️⃣  CONCURRENCY — No Double Booking');
  // ══════════════════════════════════════════════════════════════════════════

  // Test 1.1 — Two users try to reserve the SAME seat simultaneously
  {
    const targetSeat = seats[0]._id;
    const key1 = `concurrent-alice-${Date.now()}`;
    const key2 = `concurrent-bob-${Date.now()+1}`;

    const [resAlice, resBob] = await Promise.all([
      req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
          { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': key1 }),
      req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
          { Authorization: `Bearer ${bobTok}`, 'Idempotency-Key': key2 }),
    ]);

    const statuses = [resAlice.status, resBob.status].sort();
    if (statuses[0] === 200 && statuses[1] === 409) {
      pass('1.1 — Parallel reserve same seat: exactly 1 success, 1 conflict (409)');
    } else if (resAlice.status === 200 && resBob.status === 200) {
      fail('1.1 — Parallel reserve same seat', `BOTH succeeded! Double booking occurred`);
    } else {
      fail('1.1 — Parallel reserve same seat', `Unexpected statuses: ${resAlice.status} + ${resBob.status}`);
    }

    // Release whichever succeeded
    const winner = resAlice.status === 200 ? aliceTok : bobTok;
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${winner}` });
  }

  // Test 1.2 — Same user tries to reserve same seat twice (idempotent)
  {
    const targetSeat = seats[1]._id;
    const key = `same-user-double-${Date.now()}`;
    const r1 = await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': key });
    const r2 = await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': key });

    if (r1.status === 200 && r2.status === 200 &&
        JSON.stringify(r1.body) === JSON.stringify(r2.body)) {
      pass('1.2 — Same idempotency key = same response (no duplicate reservation)');
    } else {
      fail('1.2 — Idempotent reserve', `r1=${r1.status}, r2=${r2.status}`);
    }
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${userTok}` });
  }

  // Test 1.3 — Two users try to BOOK same seat (after separate reservations)
  {
    const seatForAlice = seats[2]._id;
    const seatForBob   = seats[3]._id;

    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [seatForAlice] },
        { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': `res-alice-${Date.now()}` });
    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [seatForBob] },
        { Authorization: `Bearer ${bobTok}`, 'Idempotency-Key': `res-bob-${Date.now()}` });

    const [bookAlice, bookBob] = await Promise.all([
      req('POST', '/bookings', { eventId: event._id, seatIds: [seatForAlice] },
          { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': `book-alice-${Date.now()}` }),
      req('POST', '/bookings', { eventId: event._id, seatIds: [seatForBob] },
          { Authorization: `Bearer ${bobTok}`, 'Idempotency-Key': `book-bob-${Date.now()}` }),
    ]);

    if (bookAlice.status === 201 && bookBob.status === 201) {
      pass('1.3 — Parallel booking of different seats: both confirmed');
    } else {
      fail('1.3 — Parallel booking different seats', `alice=${bookAlice.status} bob=${bookBob.status} | ${bookAlice.body?.message || ''} ${bookBob.body?.message || ''}`);
    }

    // Save booking IDs for later tests
    if (bookAlice.status === 201) global._aliceBookingId = bookAlice.body.booking._id;
    if (bookBob.status === 201)   global._bobBookingId   = bookBob.body.booking._id;
  }

  // Test 1.4 — Try to book an already-booked seat
  {
    const bookedSeat = seats[2]._id; // just booked by Alice above
    // user tries to reserve it
    const r = await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [bookedSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `reserve-booked-${Date.now()}` });
    if (r.status === 409) {
      pass('1.4 — Reserve already-booked seat: correctly rejected (409)');
    } else {
      fail('1.4 — Reserve already-booked seat', `Got ${r.status}: ${r.body?.message}`);
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  section('2️⃣  ATOMICITY — Booking + Payment Succeed or Fail Together');
  // ══════════════════════════════════════════════════════════════════════════

  // Test 2.1 — Successful atomic booking: seat=booked + wallet=debited together
  {
    const targetSeat = seats[4]._id;
    const walletBefore = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
    const balBefore = walletBefore.body.wallet.balance;

    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `atomic-res-${Date.now()}` });

    const bookRes = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `atomic-book-${Date.now()}` });

    const walletAfter = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
    const balAfter = walletAfter.body.wallet.balance;

    const seatRes = await req('GET', `/seats/event/${event._id}`, null, { Authorization: `Bearer ${userTok}` });
    const seatState = seatRes.body.seats.find(s => s._id === targetSeat);

    if (bookRes.status === 201 && seatState?.status === 'booked' && balAfter < balBefore) {
      pass(`2.1 — Atomic booking: seat=booked ✓ wallet debited ₹${(balBefore - balAfter)/100} ✓`);
    } else {
      fail('2.1 — Atomic booking', `booking=${bookRes.status} seat=${seatState?.status} walletDelta=${balBefore - balAfter}`);
    }
    if (bookRes.status === 201) global._userBookingId = bookRes.body.booking._id;
  }

  // Test 2.2 — Insufficient balance: booking MUST fail, seat MUST stay reserved then released
  {
    // Create a broke user
    const brokeRes = await req('POST', '/auth/signup', { name: 'Broke User', email: `broke${Date.now()}@test.com`, password: 'test1234' });
    const brokeTok = brokeRes.body.token;
    const targetSeat = seats[5]._id;

    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${brokeTok}`, 'Idempotency-Key': `broke-res-${Date.now()}` });

    const bookRes = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${brokeTok}`, 'Idempotency-Key': `broke-book-${Date.now()}` });

    const walletRes = await req('GET', '/wallet', null, { Authorization: `Bearer ${brokeTok}` });

    if (bookRes.status === 400 && bookRes.body.message.includes('Insufficient')) {
      pass(`2.2 — Insufficient balance: booking rejected (400) wallet untouched (balance=${walletRes.body.wallet.balance})`);
    } else {
      fail('2.2 — Insufficient balance check', `Got ${bookRes.status}: ${bookRes.body?.message}`);
    }
    // Clean up
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${brokeTok}` });
  }

  // ══════════════════════════════════════════════════════════════════════════
  section('3️⃣  RESERVATION EXPIRY — 5-Minute Auto-Release');
  // ══════════════════════════════════════════════════════════════════════════

  // Test 3.1 — Manually expire a reservation by backdating reservedUntil in DB
  {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.MONGODB_URI);
    }
    const Seat = require('../models/Seat');

    const targetSeat = seats[6]._id;
    // Reserve it
    const resR = await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `expiry-res-${Date.now()}` });

    if (resR.status !== 200) { fail('3.1 setup', 'Could not reserve seat'); }
    else {
      // Backdate reservedUntil to 10 minutes ago to simulate expiry
      await Seat.findByIdAndUpdate(targetSeat, {
        reservedUntil: new Date(Date.now() - 10 * 60 * 1000),
      });

      // Now try to book the expired reservation — should fail
      const bookR = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
          { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `expiry-book-${Date.now()}` });

      if (bookR.status === 400 && (bookR.body.message.includes('expired') || bookR.body.message.includes('not reserved'))) {
        pass('3.1 — Expired reservation: booking correctly rejected');
      } else {
        fail('3.1 — Expired reservation booking', `Got ${bookR.status}: ${bookR.body?.message}`);
      }
    }

    // Test 3.2 — Auto-release: after expiry, seat becomes available again
    {
      // Hit GET /seats which triggers releaseExpiredReservations()
      const seatsAfter = await req('GET', `/seats/event/${event._id}`, null, { Authorization: `Bearer ${userTok}` });
      const seatState  = seatsAfter.body.seats.find(s => s._id === targetSeat);

      if (seatState?.status === 'available') {
        pass('3.2 — Expired seat auto-released: status=available again');
      } else {
        fail('3.2 — Auto-release expired reservation', `Seat status=${seatState?.status}`);
      }
    }

    // mongoose connection stays open for remaining tests
  }

  // ══════════════════════════════════════════════════════════════════════════
  section('4️⃣  IDEMPOTENCY — Same Request = Same Result');
  // ══════════════════════════════════════════════════════════════════════════

  // Test 4.1 — Same idempotency key on wallet add = no double credit
  {
    const walletBefore = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
    const balBefore = walletBefore.body.wallet.balance;
    const iKey = `idem-wallet-${Date.now()}`;

    const r1 = await req('POST', '/wallet/add', { amount: 10000 }, { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });
    const r2 = await req('POST', '/wallet/add', { amount: 10000 }, { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });
    const r3 = await req('POST', '/wallet/add', { amount: 10000 }, { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });

    const walletAfter = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
    const balAfter = walletAfter.body.wallet.balance;
    const delta = balAfter - balBefore;

    if (r1.status === 200 && r2.status === 200 && r3.status === 200 && delta === 10000) {
      pass(`4.1 — Wallet add (3x same key): credited only once (delta=₹${delta/100})`);
    } else {
      fail('4.1 — Wallet idempotency', `delta=${delta} expected 10000 | statuses: ${r1.status} ${r2.status} ${r3.status}`);
    }
  }

  // Test 4.2 — Same idempotency key on booking = no duplicate booking
  {
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.MONGODB_URI);
    }
    const targetSeat = seats[7]._id;
    const iKey = `idem-booking-${Date.now()}`;

    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `idem-res-${Date.now()}` });

    const b1 = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });
    const b2 = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });
    const b3 = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': iKey });

    if (b1.status === 201 && b2.status === 201 && b3.status === 201 &&
        b1.body.booking._id === b2.body.booking._id &&
        b2.body.booking._id === b3.body.booking._id) {
      pass(`4.2 — Booking (3x same key): same booking ID returned each time (no duplicates)`);
    } else {
      fail('4.2 — Booking idempotency', `statuses: ${b1.status} ${b2.status} ${b3.status}`);
    }
  }

  // ══════════════════════════════════════════════════════════════════════════
  section('5️⃣  EDGE CASES & FAILURE SCENARIOS');
  // ══════════════════════════════════════════════════════════════════════════

  // Test 5.1 — Reserve someone else's reserved seat
  {
    const targetSeat = seats[8]._id;
    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': `edge-alice-${Date.now()}` });

    const r = await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${bobTok}`, 'Idempotency-Key': `edge-bob-${Date.now()}` });

    if (r.status === 409) {
      pass('5.1 — Reserve already-reserved seat: correctly blocked (409)');
    } else {
      fail('5.1 — Reserve reserved seat', `Got ${r.status}: ${r.body?.message}`);
    }
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${aliceTok}` });
  }

  // Test 5.2 — Book seats reserved by another user
  {
    const targetSeat = seats[9]._id;
    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${aliceTok}`, 'Idempotency-Key': `cross-res-${Date.now()}` });

    // Bob tries to book Alice's reserved seat
    const r = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${bobTok}`, 'Idempotency-Key': `cross-book-${Date.now()}` });

    if (r.status === 409 || r.status === 400) {
      pass(`5.2 — Book seat reserved by another user: blocked (${r.status})`);
    } else {
      fail('5.2 — Cross-user booking', `Got ${r.status}: ${r.body?.message}`);
    }
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${aliceTok}` });
  }

  // Test 5.3 — Negative wallet balance prevention
  {
    const brokeRes = await req('POST', '/auth/signup', { name: 'Broke2', email: `broke2${Date.now()}@test.com`, password: 'test1234' });
    const brokeTok = brokeRes.body.token;
    // Add ₹1 only
    await req('POST', '/wallet/add', { amount: 100 }, { Authorization: `Bearer ${brokeTok}`, 'Idempotency-Key': `broke2-wallet-${Date.now()}` });

    const targetSeat = seats[10]._id;
    await req('POST', '/seats/reserve', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${brokeTok}`, 'Idempotency-Key': `broke2-res-${Date.now()}` });
    const bookR = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${brokeTok}`, 'Idempotency-Key': `broke2-book-${Date.now()}` });

    const walletR = await req('GET', '/wallet', null, { Authorization: `Bearer ${brokeTok}` });
    const bal = walletR.body?.wallet?.balance ?? -1;

    if (bookR.status === 400 && bal === 100) {
      pass('5.3 — Insufficient balance: wallet unchanged, no negative balance');
    } else {
      fail('5.3 — Negative balance prevention', `booking=${bookR.status} balance=${bal}`);
    }
    await req('POST', '/seats/release', { seatIds: [targetSeat] }, { Authorization: `Bearer ${brokeTok}` });
  }

  // Test 5.4 — Admin cancel + user gets refund
  {
    if (global._aliceBookingId) {
      const walletBefore = await req('GET', '/wallet', null, { Authorization: `Bearer ${aliceTok}` });
      const balBefore = walletBefore.body.wallet.balance;

      const cancelR = await req('POST', `/admin/bookings/${global._aliceBookingId}/cancel`,
          { note: 'Test cancel' }, { Authorization: `Bearer ${adminTok}` });

      // Admin cancel does NOT auto-refund — must call refund separately
      const refundR = await req('POST', `/admin/bookings/${global._aliceBookingId}/refund`,
          { note: 'Test refund' }, { Authorization: `Bearer ${adminTok}` });

      const walletAfter = await req('GET', '/wallet', null, { Authorization: `Bearer ${aliceTok}` });
      const balAfter = walletAfter.body.wallet.balance;

      if (cancelR.status === 200 && refundR.status === 200 && balAfter > balBefore) {
        pass(`5.4 — Admin cancel + refund: booking cancelled, ₹${(balAfter-balBefore)/100} refunded to wallet`);
      } else {
        fail('5.4 — Admin cancel + refund', `cancel=${cancelR.status} refund=${refundR.status} balDelta=${balAfter-balBefore} | ${cancelR.body?.message} ${refundR.body?.message}`);
      }

      // Test 5.5 — Double refund prevention
      const refund2 = await req('POST', `/admin/bookings/${global._aliceBookingId}/refund`,
          { note: 'Duplicate refund attempt' }, { Authorization: `Bearer ${adminTok}` });
      if (refund2.status === 400 && (refund2.body.message.includes('already been refunded') || refund2.body.message.includes('Only cancelled'))) {
        pass('5.5 — Double refund blocked: correctly rejected (400)');
      } else {
        fail('5.5 — Double refund prevention', `Got ${refund2.status}: ${refund2.body?.message}`);
      }
    } else {
      fail('5.4 — Admin cancel+refund', 'No Alice booking ID from test 1.3');
    }
  }

  // Test 5.6 — User self-cancel returns money
  {
    if (global._userBookingId) {
      const walletBefore = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
      const balBefore = walletBefore.body.wallet.balance;

      const cancelR = await req('POST', `/bookings/${global._userBookingId}/cancel`,
          null, { Authorization: `Bearer ${userTok}` });

      const walletAfter = await req('GET', '/wallet', null, { Authorization: `Bearer ${userTok}` });
      const balAfter = walletAfter.body.wallet.balance;

      if (cancelR.status === 200 && balAfter > balBefore) {
        pass(`5.6 — User self-cancel: refunded ₹${(balAfter-balBefore)/100} automatically`);
      } else {
        fail('5.6 — User self-cancel refund', `cancel=${cancelR.status} balDelta=${balAfter-balBefore}`);
      }

      // 5.7 — Cancel already cancelled booking
      const cancel2 = await req('POST', `/bookings/${global._userBookingId}/cancel`,
          null, { Authorization: `Bearer ${userTok}` });
      if (cancel2.status === 400) {
        pass('5.7 — Cancel already-cancelled booking: correctly blocked (400)');
      } else {
        fail('5.7 — Double cancel prevention', `Got ${cancel2.status}: ${cancel2.body?.message}`);
      }
    }
  }

  // Test 5.8 — No token = 401
  {
    const r = await req('GET', '/wallet');
    if (r.status === 401) pass('5.8 — No auth token: correctly returns 401');
    else fail('5.8 — No auth token', `Got ${r.status}`);
  }

  // Test 5.9 — User accessing admin route = 403
  {
    const r = await req('GET', '/admin/stats', null, { Authorization: `Bearer ${userTok}` });
    if (r.status === 403) pass('5.9 — User accessing admin route: correctly returns 403');
    else fail('5.9 — Role-based access control', `Got ${r.status}`);
  }

  // Test 5.10 — Book without reserving first
  {
    const targetSeat = seats[11]._id;
    const r = await req('POST', '/bookings', { eventId: event._id, seatIds: [targetSeat] },
        { Authorization: `Bearer ${userTok}`, 'Idempotency-Key': `no-reserve-${Date.now()}` });
    if (r.status === 400) {
      pass('5.10 — Book without reserving: correctly rejected (400)');
    } else {
      fail('5.10 — Book without reserving', `Got ${r.status}: ${r.body?.message}`);
    }
  }

  // ── Final Results ─────────────────────────────────────────────────────────
  console.log(`\n${'═'.repeat(60)}`);
  console.log(`  📊 FINAL RESULTS`);
  console.log(`${'═'.repeat(60)}`);
  console.log(`  ✅ Passed: ${passed}`);
  console.log(`  ❌ Failed: ${failed}`);
  console.log(`  📈 Total:  ${passed + failed}`);
  console.log(`  🎯 Score:  ${Math.round((passed/(passed+failed))*100)}%`);
  console.log(`${'═'.repeat(60)}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch(err => {
  console.error('Test runner crashed:', err);
  process.exit(1);
});
