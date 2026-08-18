const express = require('express');
const Event = require('../models/Event');
const { authenticate, requireAdmin } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// GET /api/events  (public — no auth required for listing)
router.get('/', async (req, res, next) => {
  try {
    const page     = Math.max(1, parseInt(req.query.page) || 1);
    const limit    = Math.min(50, parseInt(req.query.limit) || 9);
    const skip     = (page - 1) * limit;

    const filter = {};
    if (req.query.status)   filter.status   = req.query.status;
    if (req.query.category) filter.category = { $regex: req.query.category, $options: 'i' };
    if (req.query.search) {
      filter.$or = [
        { title:       { $regex: req.query.search, $options: 'i' } },
        { description: { $regex: req.query.search, $options: 'i' } },
        { venue:       { $regex: req.query.search, $options: 'i' } },
      ];
    }

    const [events, total] = await Promise.all([
      Event.find(filter).sort({ date: 1 }).skip(skip).limit(limit),
      Event.countDocuments(filter),
    ]);

    res.json({ success: true, events, page, totalPages: Math.ceil(total / limit), total });
  } catch (err) { next(err); }
});

// GET /api/events/:id
router.get('/:id', async (req, res, next) => {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) throw new AppError('Event not found', 404);
    res.json({ success: true, event });
  } catch (err) { next(err); }
});

// POST /api/events  (admin only)
router.post('/', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const { title, description, venue, date, pricePerSeat, totalSeats, category, status } = req.body;

    if (!title || !venue || !date || pricePerSeat == null || !totalSeats) {
      throw new AppError('title, venue, date, pricePerSeat and totalSeats are required', 400);
    }
    if (!Number.isInteger(pricePerSeat) || pricePerSeat < 0) {
      throw new AppError('pricePerSeat must be a non-negative integer (paise)', 400);
    }

    const event = await Event.create({
      title, description, venue, date,
      pricePerSeat, totalSeats,
      availableSeats: totalSeats,
      category: category || 'General',
      status: status || 'upcoming',
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, event });
  } catch (err) { next(err); }
});

// PUT /api/events/:id  (admin only)
router.put('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const allowed = ['title', 'description', 'venue', 'date', 'pricePerSeat', 'category', 'status', 'totalSeats'];
    const updates = {};
    allowed.forEach((k) => { if (req.body[k] !== undefined) updates[k] = req.body[k]; });

    if (updates.pricePerSeat !== undefined && !Number.isInteger(updates.pricePerSeat)) {
      throw new AppError('pricePerSeat must be an integer (paise)', 400);
    }

    const event = await Event.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true });
    if (!event) throw new AppError('Event not found', 404);
    res.json({ success: true, event });
  } catch (err) { next(err); }
});

// DELETE /api/events/:id  (admin only)
router.delete('/:id', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id);
    if (!event) throw new AppError('Event not found', 404);
    res.json({ success: true, message: 'Event deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
