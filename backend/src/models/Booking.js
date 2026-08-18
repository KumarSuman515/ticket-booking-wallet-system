const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    seats: [
      {
        seatId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'Seat',
          required: true,
        },
        seatNumber: String,
        price: Number, // price at time of booking in paise/cents
      },
    ],
    // Total amount in paise/cents
    totalAmount: {
      type: Number,
      required: true,
      min: [0, 'Total amount cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Total amount must be an integer (paise/cents)',
      },
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'refunded'],
      default: 'pending',
      index: true,
    },
    // Transaction linked to this booking
    transactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
    // Idempotency key to prevent duplicate bookings
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    // Admin notes for cancellations/refunds
    adminNote: {
      type: String,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    refundTransactionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
      default: null,
    },
  },
  { timestamps: true }
);

bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ eventId: 1, status: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
