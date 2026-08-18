const express = require('express');
const Booking = require('../models/Booking');
const { authenticate } = require('../middleware/auth');
const { idempotency } = require('../middleware/idempotency');
const { createBooking, cancelBooking } = require('../services/bookingService');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(authenticate);

// POST /api/bookings
router.post('/', idempotency, async (req, res, next) => {
  try {
    const { eventId, seatIds } = req.body;
    if (!eventId) throw new AppError('eventId is required', 400);
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      throw new AppError('seatIds must be a non-empty array', 400);
    }

    const booking = await createBooking(
      req.user._id,
      eventId,
      seatIds,
      req.idempotencyKey || null
    );

    res.status(201).json({ success: true, booking });
  } catch (err) { next(err); }
});

// GET /api/bookings/my
router.get('/my', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 10);
    const skip  = (page - 1) * limit;

    const filter = { userId: req.user._id };
    if (req.query.status) filter.status = req.query.status;

    const [bookings, total] = await Promise.all([
      Booking.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('eventId', 'title venue date category')
        .populate('transactionId', 'amount type createdAt'),
      Booking.countDocuments(filter),
    ]);

    res.json({ success: true, bookings, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) { next(err); }
});

// GET /api/bookings/:id
router.get('/:id', async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id)
      .populate('eventId', 'title venue date category')
      .populate('transactionId', 'amount type createdAt status')
      .populate('refundTransactionId', 'amount type createdAt');

    if (!booking) throw new AppError('Booking not found', 404);

    // Users can only see their own bookings
    if (req.user.role !== 'admin' && !booking.userId.equals(req.user._id)) {
      throw new AppError('Not authorized', 403);
    }

    res.json({ success: true, booking });
  } catch (err) { next(err); }
});

// POST /api/bookings/:id/cancel  (user self-cancel)
router.post('/:id/cancel', async (req, res, next) => {
  try {
    const booking = await cancelBooking(req.params.id, req.user._id, false);
    res.json({ success: true, booking, message: 'Booking cancelled and wallet refunded' });
  } catch (err) { next(err); }
});

module.exports = router;
