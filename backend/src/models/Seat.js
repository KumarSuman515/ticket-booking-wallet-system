const mongoose = require('mongoose');

const RESERVATION_EXPIRY_MINUTES = 5;

const seatSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
      index: true,
    },
    seatNumber: {
      type: String,
      required: [true, 'Seat number is required'],
      trim: true,
    },
    row: {
      type: String,
      trim: true,
      default: null,
    },
    section: {
      type: String,
      trim: true,
      default: 'General',
    },
    status: {
      type: String,
      enum: ['available', 'reserved', 'booked'],
      default: 'available',
      index: true,
    },
    // Who has reserved this seat
    reservedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // When reservation expires (5 minutes from reservation time)
    reservedUntil: {
      type: Date,
      default: null,
    },
    // Who has booked this seat
    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    // Price in paise/cents (can differ from event's pricePerSeat for special seats)
    price: {
      type: Number,
      required: true,
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Price must be an integer (paise/cents)',
      },
    },
  },
  { timestamps: true }
);

// Compound unique index: one seat number per event
seatSchema.index({ eventId: 1, seatNumber: 1 }, { unique: true });
seatSchema.index({ eventId: 1, status: 1 });
seatSchema.index({ reservedUntil: 1 }, { sparse: true });

// Helper: check if reservation is expired
seatSchema.methods.isReservationExpired = function () {
  if (this.status !== 'reserved') return false;
  return this.reservedUntil && new Date() > this.reservedUntil;
};

// Static: get expiry date (now + 5 min)
seatSchema.statics.getReservationExpiry = function () {
  return new Date(Date.now() + RESERVATION_EXPIRY_MINUTES * 60 * 1000);
};

module.exports = mongoose.model('Seat', seatSchema);
