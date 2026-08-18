const express = require('express');
const Booking = require('../models/Booking');
const Transaction = require('../models/Transaction');
const User = require('../models/User');
const Wallet = require('../models/Wallet');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { cancelBooking, refundBooking } = require('../services/bookingService');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(authenticate, requireAdmin);

// ── Bookings ──────────────────────────────────────────────────────────────────

// GET /api/admin/bookings
router.get('/bookings', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 15);
    const skip  = (page - 1) * limit;

    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.eventId) filter.eventId = req.query.eventId;

    // Search by user email/name — resolve userId first
    if (req.query.search) {
      const users = await User.find({
        $or: [
          { name:  { $regex: req.query.search, $options: 'i' } },
          { email: { $regex: req.query.search, $options: 'i' } },
        ],
      }).select('_id');
      filter.userId = { $in: users.map((u) => u._id) };
    }

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('eventId', 'title venue date'),
      Booking.countDocuments(filter),
    ]);

    res.json({ success: true, bookings, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) { next(err); }
});

// POST /api/admin/bookings/:id/cancel
router.post('/bookings/:id/cancel', async (req, res, next) => {
  try {
    const booking = await cancelBooking(req.params.id, req.user._id, true, req.body.note);
    res.json({ success: true, booking, message: 'Booking cancelled and wallet refunded' });
  } catch (err) { next(err); }
});

// POST /api/admin/bookings/:id/refund
router.post('/bookings/:id/refund', async (req, res, next) => {
  try {
    const booking = await refundBooking(req.params.id, req.body.note);
    res.json({ success: true, booking, message: 'Refund issued to wallet' });
  } catch (err) { next(err); }
});

// ── Transactions ──────────────────────────────────────────────────────────────

// GET /api/admin/transactions
router.get('/transactions', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const filter = {};
    if (req.query.type) filter.type = req.query.type;
    if (req.query.userId) filter.userId = req.query.userId;

    if (req.query.search) {
      const users = await User.find({
        $or: [
          { name:  { $regex: req.query.search, $options: 'i' } },
          { email: { $regex: req.query.search, $options: 'i' } },
        ],
      }).select('_id');
      filter.userId = { $in: users.map((u) => u._id) };
    }

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('userId', 'name email')
        .populate('bookingId', 'status'),
      Transaction.countDocuments(filter),
    ]);

    res.json({ success: true, transactions, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) { next(err); }
});

// ── Users ─────────────────────────────────────────────────────────────────────

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const filter = { role: 'user' };
    if (req.query.search) {
      filter.$or = [
        { name:  { $regex: req.query.search, $options: 'i' } },
        { email: { $regex: req.query.search, $options: 'i' } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).select('-password'),
      User.countDocuments(filter),
    ]);

    // Attach wallet balance to each user
    const wallets = await Wallet.find({ userId: { $in: users.map((u) => u._id) } });
    const walletMap = Object.fromEntries(wallets.map((w) => [w.userId.toString(), w.balance]));

    const result = users.map((u) => ({
      ...u.toObject(),
      walletBalance: walletMap[u._id.toString()] ?? 0,
    }));

    res.json({ success: true, users: result, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) { next(err); }
});

// GET /api/admin/stats  — dashboard summary
router.get('/stats', async (req, res, next) => {
  try {
    const [
      totalUsers,
      totalEvents,
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      totalRevenue,
    ] = await Promise.all([
      User.countDocuments({ role: 'user' }),
      require('../models/Event').countDocuments(),
      Booking.countDocuments(),
      Booking.countDocuments({ status: 'confirmed' }),
      Booking.countDocuments({ status: 'cancelled' }),
      Transaction.aggregate([
        { $match: { type: 'debit', status: 'success' } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
    ]);

    res.json({
      success: true,
      stats: {
        totalUsers,
        totalEvents,
        totalBookings,
        confirmedBookings,
        cancelledBookings,
        totalRevenue: totalRevenue[0]?.total || 0,
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
