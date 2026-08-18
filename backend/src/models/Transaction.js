const mongoose = require('mongoose');

const transactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Wallet',
      required: true,
    },
    type: {
      type: String,
      enum: ['credit', 'debit', 'refund'],
      required: true,
    },
    // Amount in paise/cents (integer)
    amount: {
      type: Number,
      required: true,
      min: [1, 'Amount must be positive'],
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be an integer (paise/cents)',
      },
    },
    // Balance after this transaction (for audit trail)
    balanceAfter: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: 'Balance must be an integer',
      },
    },
    description: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    // Reference to booking if this transaction is related to one
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    // Idempotency key to prevent duplicate transactions
    idempotencyKey: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['success', 'failed', 'reversed'],
      default: 'success',
    },
  },
  { timestamps: true }
);

transactionSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
