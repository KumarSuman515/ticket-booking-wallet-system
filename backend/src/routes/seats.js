const express = require('express');
const Seat = require('../models/Seat');
const Event = require('../models/Event');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { idempotency } = require('../middleware/idempotency');
const { reserveSeats, releaseSeats, releaseExpiredReservations } = require('../services/bookingService');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(authenticate);

// GET /api/seats/event/:eventId
router.get('/event/:eventId', async (req, res, next) => {
  try {
    // Release expired reservations before returning seat state
    await releaseExpiredReservations(req.params.eventId);

    const seats = await Seat.find({ eventId: req.params.eventId })
      .sort({ row: 1, seatNumber: 1 })
      .select('-__v');

    res.json({ success: true, seats });
  } catch (err) { next(err); }
});

// POST /api/seats/reserve
router.post('/reserve', idempotency, async (req, res, next) => {
  try {
    const { eventId, seatIds } = req.body;
    if (!eventId) throw new AppError('eventId is required', 400);
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      throw new AppError('seatIds must be a non-empty array', 400);
    }
    if (seatIds.length > 10) throw new AppError('Cannot reserve more than 10 seats at once', 400);

    const { reserved, reservedUntil } = await reserveSeats(req.user._id, eventId, seatIds);
    res.json({ success: true, reserved, reservedUntil });
  } catch (err) { next(err); }
});

// POST /api/seats/release
router.post('/release', async (req, res, next) => {
  try {
    const { seatIds } = req.body;
    if (!Array.isArray(seatIds) || seatIds.length === 0) {
      throw new AppError('seatIds must be a non-empty array', 400);
    }
    await releaseSeats(req.user._id, seatIds);
    res.json({ success: true, message: 'Seats released' });
  } catch (err) { next(err); }
});

// POST /api/seats/bulk  (admin only)
router.post('/bulk', requireAdmin, async (req, res, next) => {
  try {
    const { eventId, count, rows } = req.body;
    if (!eventId) throw new AppError('eventId is required', 400);
    if (!count || count < 1 || count > 500) throw new AppError('count must be between 1 and 500', 400);

    const event = await Event.findById(eventId);
    if (!event) throw new AppError('Event not found', 404);

    const existingCount = await Seat.countDocuments({ eventId });
    const seats = [];

    // Parse optional row labels, e.g. "A,B,C"
    const rowLabels = rows ? rows.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean) : [];
    const seatsPerRow = rowLabels.length > 0 ? Math.ceil(count / rowLabels.length) : count;

    for (let i = 0; i < count; i++) {
      const rowIndex = rowLabels.length > 0 ? Math.floor(i / seatsPerRow) : -1;
      const row = rowLabels[rowIndex] || null;
      const seatNum = row ? `${row}${(i % seatsPerRow) + 1}` : String(existingCount + i + 1);

      seats.push({
        eventId,
        seatNumber: seatNum,
        row,
        section: 'General',
        status: 'available',
        price: event.pricePerSeat,
      });
    }

    // insertMany with ordered:false to skip duplicates gracefully
    const result = await Seat.insertMany(seats, { ordered: false }).catch((err) => {
      if (err.code === 11000) return { insertedCount: err.result?.nInserted || 0 };
      throw err;
    });

    // Update event totalSeats and availableSeats
    const insertedCount = result.insertedCount ?? result.length ?? 0;
    await Event.findByIdAndUpdate(eventId, {
      $inc: { totalSeats: insertedCount, availableSeats: insertedCount },
    });

    res.status(201).json({ success: true, message: `${insertedCount} seats created`, insertedCount });
  } catch (err) { next(err); }
});

module.exports = router;
