const mongoose = require('mongoose');

const walletSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    // Balance stored in paise/cents (integer) to avoid float precision issues
    balance: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Balance cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Balance must be an integer (paise/cents)',
      },
    },
    // Optimistic concurrency version field to prevent race conditions
    version: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

// NOTE: version is managed exclusively by walletService via $inc in findOneAndUpdate.
// No pre-save hook — avoids double-increment if .save() is ever called directly.

module.exports = mongoose.model('Wallet', walletSchema);
