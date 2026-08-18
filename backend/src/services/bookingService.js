const mongoose = require('mongoose');
const Seat = require('../models/Seat');
const Booking = require('../models/Booking');
const Event = require('../models/Event');
const { updateWalletBalance } = require('./walletService');
const { AppError } = require('../middleware/errorHandler');

/**
 * Reserve seats for a user (AVAILABLE → RESERVED, 5-min expiry).
 * Uses findOneAndUpdate with atomic status check to prevent double-booking.
 */
async function reserveSeats(userId, eventId, seatIds) {
  if (!seatIds || seatIds.length === 0) {
    throw new AppError('Select at least one seat', 400);
  }

  // Release any expired reservations for this event first
  await releaseExpiredReservations(eventId);

  const expiry = Seat.getReservationExpiry();
  const reserved = [];
  const failed = [];

  for (const seatId of seatIds) {
    // Atomic: only update if seat is currently available
    const updated = await Seat.findOneAndUpdate(
      {
        _id: seatId,
        eventId,
        status: 'available',
      },
      {
        $set: {
          status: 'reserved',
          reservedBy: userId,
          reservedUntil: expiry,
        },
      },
      { new: true }
    );

    if (updated) {
      reserved.push(updated);
    } else {
      // Seat was not available — collect failures
      const seat = await Seat.findById(seatId);
      failed.push({
        seatId,
        seatNumber: seat?.seatNumber || seatId,
        status: seat?.status || 'unknown',
      });
    }
  }

  // If any seat failed, roll back all seats we just reserved
  if (failed.length > 0) {
    const reservedIds = reserved.map((s) => s._id);
    await Seat.updateMany(
      { _id: { $in: reservedIds }, reservedBy: userId },
      {
        $set: {
          status: 'available',
          reservedBy: null,
          reservedUntil: null,
        },
      }
    );
    throw new AppError(
      `Seats no longer available: ${failed.map((f) => f.seatNumber).join(', ')}`,
      409
    );
  }

  return { reserved, reservedUntil: expiry };
}

/**
 * Release specific seats back to available (e.g. user cancels reservation).
 */
async function releaseSeats(userId, seatIds) {
  await Seat.updateMany(
    { _id: { $in: seatIds }, reservedBy: userId, status: 'reserved' },
    {
      $set: {
        status: 'available',
        reservedBy: null,
        reservedUntil: null,
      },
    }
  );
}

/**
 * Auto-release all expired reservations for an event (or globally).
 */
async function releaseExpiredReservations(eventId = null) {
  const filter = {
    status: 'reserved',
    reservedUntil: { $lt: new Date() },
  };
  if (eventId) filter.eventId = eventId;

  const result = await Seat.updateMany(filter, {
    $set: {
      status: 'available',
      reservedBy: null,
      reservedUntil: null,
    },
  });
  return result.modifiedCount;
}

/**
 * Create a confirmed booking atomically:
 *  1. Verify all seats are reserved by this user & not expired
 *  2. Debit wallet (optimistic locking inside walletService)
 *  3. Mark seats as BOOKED
 *  4. Create Booking document
 *  5. Decrement event.availableSeats
 * All inside a MongoDB multi-document transaction so it's fully atomic.
 */
async function createBooking(userId, eventId, seatIds, idempotencyKey) {
  // Idempotency: return existing confirmed booking for this key
  if (idempotencyKey) {
    const existing = await Booking.findOne({ idempotencyKey }).populate('transactionId');
    if (existing) return existing;
  }

  // Release expired reservations before attempting
  await releaseExpiredReservations(eventId);

  const session = await mongoose.startSession();
  try {
    let booking;

    await session.withTransaction(async () => {
      // 1. Lock & validate seats
      const seats = await Seat.find({ _id: { $in: seatIds }, eventId }).session(session);

      if (seats.length !== seatIds.length) {
        throw new AppError('One or more seats not found', 404);
      }

      for (const seat of seats) {
        if (seat.status === 'booked') {
          throw new AppError(`Seat ${seat.seatNumber} is already booked`, 409);
        }
        if (seat.status !== 'reserved') {
          throw new AppError(`Seat ${seat.seatNumber} is not reserved`, 400);
        }
        if (!seat.reservedBy.equals(userId)) {
          throw new AppError(`Seat ${seat.seatNumber} is reserved by another user`, 409);
        }
        if (seat.reservedUntil < new Date()) {
          throw new AppError(`Reservation for seat ${seat.seatNumber} has expired`, 400);
        }
      }

      // 2. Calculate total
      const totalAmount = seats.reduce((sum, s) => sum + s.price, 0);

      // 3. Debit wallet (raises AppError if insufficient balance)
      const tx = await updateWalletBalance(
        userId,
        'debit',
        totalAmount,
        `Booking for event ${eventId}`,
        { session, idempotencyKey: idempotencyKey ? `wallet-${idempotencyKey}` : null }
      );

      // 4. Mark seats as booked
      const seatSnapshot = seats.map((s) => ({
        seatId: s._id,
        seatNumber: s.seatNumber,
        price: s.price,
      }));

      await Seat.updateMany(
        { _id: { $in: seatIds } },
        {
          $set: {
            status: 'booked',
            bookedBy: userId,
            reservedBy: null,
            reservedUntil: null,
          },
        },
        { session }
      );

      // 5. Create booking document
      [booking] = await Booking.create(
        [
          {
            userId,
            eventId,
            seats: seatSnapshot,
            totalAmount,
            status: 'confirmed',
            transactionId: tx._id,
            idempotencyKey,
          },
        ],
        { session }
      );

      // Update bookingId on seats
      await Seat.updateMany(
        { _id: { $in: seatIds } },
        { $set: { bookingId: booking._id } },
        { session }
      );

      // 6. Decrement event available seats
      await Event.findByIdAndUpdate(
        eventId,
        { $inc: { availableSeats: -seats.length } },
        { session }
      );
    });

    return booking;
  } finally {
    await session.endSession();
  }
}

/**
 * Cancel a booking:
 * - User cancel: CONFIRMED/PENDING → CANCELLED + wallet refund in one transaction
 * - Admin cancel: CONFIRMED/PENDING → CANCELLED only (no refund).
 *   Admin must separately call refundBooking() to issue the wallet credit.
 */
async function cancelBooking(bookingId, userId, isAdmin = false, note = null) {
  const session = await mongoose.startSession();
  try {
    let booking;

    await session.withTransaction(async () => {
      booking = await Booking.findById(bookingId).session(session);
      if (!booking) throw new AppError('Booking not found', 404);

      // Authorization
      if (!isAdmin && !booking.userId.equals(userId)) {
        throw new AppError('Not authorized to cancel this booking', 403);
      }

      if (!['confirmed', 'pending'].includes(booking.status)) {
        throw new AppError(`Cannot cancel a booking with status: ${booking.status}`, 400);
      }

      // Release seats back to available
      const seatIds = booking.seats.map((s) => s.seatId);
      await Seat.updateMany(
        { _id: { $in: seatIds } },
        { $set: { status: 'available', bookedBy: null, bookingId: null } },
        { session }
      );

      // Restore event available seats
      await Event.findByIdAndUpdate(
        booking.eventId,
        { $inc: { availableSeats: seatIds.length } },
        { session }
      );

      if (!isAdmin) {
        // User self-cancel: automatically refund wallet in same transaction
        const refundTx = await updateWalletBalance(
          booking.userId,
          'refund',
          booking.totalAmount,
          `Refund for booking ${bookingId}`,
          {
            session,
            bookingId: booking._id,
            idempotencyKey: `refund-${bookingId}`,
          }
        );
        booking.refundTransactionId = refundTx._id;
        booking.status = 'refunded'; // user cancel = immediately refunded
      } else {
        // Admin cancel: just mark cancelled, refund is a separate action
        booking.status = 'cancelled';
      }

      booking.cancelledAt = new Date();
      if (note) booking.adminNote = note;
      await booking.save({ session });
    });

    return booking;
  } finally {
    await session.endSession();
  }
}

/**
 * Refund a booking that is already cancelled (admin only).
 * Issues a wallet credit without changing seat state.
 */
async function refundBooking(bookingId, adminNote = null) {
  const session = await mongoose.startSession();
  try {
    let booking;

    await session.withTransaction(async () => {
      booking = await Booking.findById(bookingId).session(session);
      if (!booking) throw new AppError('Booking not found', 404);
      if (booking.status !== 'cancelled') {
        throw new AppError('Only cancelled bookings can be refunded', 400);
      }
      if (booking.refundTransactionId) {
        throw new AppError('Booking has already been refunded', 400);
      }

      const refundTx = await updateWalletBalance(
        booking.userId,
        'refund',
        booking.totalAmount,
        `Admin refund for booking ${bookingId}`,
        {
          session,
          bookingId: booking._id,
          idempotencyKey: `admin-refund-${bookingId}`,
        }
      );

      booking.status = 'refunded';
      booking.refundTransactionId = refundTx._id;
      if (adminNote) booking.adminNote = adminNote;
      await booking.save({ session });
    });

    return booking;
  } finally {
    await session.endSession();
  }
}

module.exports = {
  reserveSeats,
  releaseSeats,
  releaseExpiredReservations,
  createBooking,
  cancelBooking,
  refundBooking,
};
