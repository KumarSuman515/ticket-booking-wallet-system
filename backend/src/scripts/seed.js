require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');

const User        = require('../models/User');
const Wallet      = require('../models/Wallet');
const Event       = require('../models/Event');
const Seat        = require('../models/Seat');
const Booking     = require('../models/Booking');
const Transaction = require('../models/Transaction');

async function seed() {
  await mongoose.connect(process.env.MONGODB_URI);
  console.log('Connected to MongoDB');

  // Wipe existing data
  await Promise.all([
    User.deleteMany({}),
    Wallet.deleteMany({}),
    Event.deleteMany({}),
    Seat.deleteMany({}),
    Booking.deleteMany({}),
    Transaction.deleteMany({}),
  ]);
  console.log('Cleared existing data');

  // ── Users ─────────────────────────────────────────────────────────────────
  // Use User.create() for each user so the pre-save bcrypt hook runs properly
  const admin = await User.create({ name: 'Admin User',    email: 'admin@demo.com', password: 'password123', role: 'admin' });
  const u1    = await User.create({ name: 'Alice Johnson', email: 'alice@demo.com', password: 'password123', role: 'user' });
  const u2    = await User.create({ name: 'Bob Smith',     email: 'bob@demo.com',   password: 'password123', role: 'user' });
  const u3    = await User.create({ name: 'Demo User',     email: 'user@demo.com',  password: 'password123', role: 'user' });
  const users = [u1, u2, u3];

  console.log(`Created ${users.length + 1} users`);

  // ── Wallets ────────────────────────────────────────────────────────────────
  const walletDocs = users.map((u, i) => ({
    userId: u._id,
    balance: [50000, 100000, 25000][i], // 500, 1000, 250 rupees in paise
    version: 0,
  }));
  const wallets = await Wallet.insertMany(walletDocs);

  // Seed transactions for first user wallet
  await Transaction.create({
    userId: users[0]._id,
    walletId: wallets[0]._id,
    type: 'credit',
    amount: 50000,
    balanceAfter: 50000,
    description: 'Initial wallet top-up',
    status: 'success',
  });

  console.log('Created wallets');

  // ── Events ─────────────────────────────────────────────────────────────────
  const now = new Date();
  const eventsData = [
    {
      title: 'Arijit Singh Live in Concert',
      description: 'Experience the magic of Arijit Singh live with his greatest hits.',
      venue: 'Jawaharlal Nehru Stadium, Delhi',
      date: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
      pricePerSeat: 150000,  // ₹1500
      totalSeats: 40,
      availableSeats: 40,
      category: 'Music',
      status: 'upcoming',
      createdBy: admin._id,
    },
    {
      title: 'IPL: Mumbai Indians vs Chennai Super Kings',
      description: 'The biggest rivalry in IPL returns! Book your seats for this epic clash.',
      venue: 'Wankhede Stadium, Mumbai',
      date: new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000),
      pricePerSeat: 80000,   // ₹800
      totalSeats: 40,
      availableSeats: 40,
      category: 'Sports',
      status: 'upcoming',
      createdBy: admin._id,
    },
    {
      title: 'Stand-up Comedy Night with Zakir Khan',
      description: "An evening of laughter with India's favourite comedian.",
      venue: 'Siri Fort Auditorium, Delhi',
      date: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
      pricePerSeat: 60000,   // ₹600
      totalSeats: 30,
      availableSeats: 30,
      category: 'Comedy',
      status: 'upcoming',
      createdBy: admin._id,
    },
    {
      title: 'TechConf 2026 — Future of AI',
      description: 'Annual technology conference featuring talks from global AI leaders.',
      venue: 'Bangalore International Exhibition Centre',
      date: new Date(now.getTime() + 21 * 24 * 60 * 60 * 1000),
      pricePerSeat: 200000,  // ₹2000
      totalSeats: 20,
      availableSeats: 20,
      category: 'Conference',
      status: 'upcoming',
      createdBy: admin._id,
    },
    {
      title: 'Hamlet — Prithvi Theatre',
      description: "A modern adaptation of Shakespeare's timeless tragedy.",
      venue: 'Prithvi Theatre, Mumbai',
      date: new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000),
      pricePerSeat: 50000,   // ₹500
      totalSeats: 20,
      availableSeats: 20,
      category: 'Theatre',
      status: 'upcoming',
      createdBy: admin._id,
    },
  ];

  const events = await Event.insertMany(eventsData);
  console.log(`Created ${events.length} events`);

  // ── Seats ──────────────────────────────────────────────────────────────────
  const seatConfigs = [
    { count: 40, rows: ['A', 'B', 'C', 'D'], perRow: 10 },
    { count: 40, rows: ['A', 'B', 'C', 'D'], perRow: 10 },
    { count: 30, rows: ['A', 'B', 'C'],      perRow: 10 },
    { count: 20, rows: ['A', 'B'],            perRow: 10 },
    { count: 20, rows: ['A', 'B'],            perRow: 10 },
  ];

  for (let i = 0; i < events.length; i++) {
    const event  = events[i];
    const config = seatConfigs[i];
    const seats  = [];

    for (const row of config.rows) {
      for (let s = 1; s <= config.perRow; s++) {
        seats.push({
          eventId:    event._id,
          seatNumber: `${row}${s}`,
          row,
          section:    'General',
          status:     'available',
          price:      event.pricePerSeat,
        });
      }
    }

    await Seat.insertMany(seats);
    await Event.findByIdAndUpdate(event._id, {
      totalSeats:     seats.length,
      availableSeats: seats.length,
    });
    console.log(`  → Created ${seats.length} seats for "${event.title}"`);
  }

  console.log('\n✅ Seed complete!\n');
  console.log('Demo credentials:');
  console.log('  Admin : admin@demo.com  / password123');
  console.log('  User  : user@demo.com   / password123');
  console.log('  Alice : alice@demo.com  / password123  (wallet: ₹500)');
  console.log('  Bob   : bob@demo.com    / password123  (wallet: ₹1000)');

  await mongoose.connection.close();
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
