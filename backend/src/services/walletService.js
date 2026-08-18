const Wallet = require('../models/Wallet');
const Transaction = require('../models/Transaction');
const { AppError } = require('../middleware/errorHandler');

const MAX_RETRIES = 5;

/**
 * Credit or debit a wallet atomically.
 * Uses optimistic locking (version field) to prevent race conditions.
 * Retries up to MAX_RETRIES times on concurrent update conflicts.
 *
 * @param {string} userId
 * @param {'credit'|'debit'|'refund'} type
 * @param {number} amount - integer paise/cents, must be > 0
 * @param {string} description
 * @param {object} options - { session, bookingId, idempotencyKey }
 */
async function updateWalletBalance(userId, type, amount, description, options = {}) {
  const { session, bookingId = null, idempotencyKey = null } = options;

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new AppError('Amount must be a positive integer (paise/cents)', 400);
  }

  // Check idempotency — return existing transaction if already processed
  if (idempotencyKey) {
    const existing = await Transaction.findOne({ idempotencyKey });
    if (existing) return existing;
  }

  let attempt = 0;
  while (attempt < MAX_RETRIES) {
    attempt++;

    const wallet = await Wallet.findOne({ userId }).session(session || null);
    if (!wallet) throw new AppError('Wallet not found', 404);

    const currentVersion = wallet.version;
    let newBalance;

    if (type === 'debit') {
      if (wallet.balance < amount) {
        throw new AppError('Insufficient wallet balance', 400);
      }
      newBalance = wallet.balance - amount;
    } else {
      // credit or refund
      newBalance = wallet.balance + amount;
    }

    // Optimistic lock: only update if version hasn't changed
    const updated = await Wallet.findOneAndUpdate(
      { userId, version: currentVersion },
      { $set: { balance: newBalance }, $inc: { version: 1 } },
      { new: true, session: session || null }
    );

    if (!updated) {
      // Another concurrent update happened — retry
      if (attempt >= MAX_RETRIES) {
        throw new AppError('Wallet update conflict after max retries. Please try again.', 409);
      }
      // Small backoff before retry
      await new Promise((r) => setTimeout(r, 20 * attempt));
      continue;
    }

    // Record transaction in ledger
    const txData = {
      userId,
      walletId: wallet._id,
      type,
      amount,
      balanceAfter: newBalance,
      description,
      bookingId,
      idempotencyKey,
      status: 'success',
    };

    const [tx] = await Transaction.create([txData], { session: session || null });
    return tx;
  }
}

/**
 * Ensure a wallet exists for a user (create if missing).
 */
async function ensureWallet(userId, session = null) {
  let wallet = await Wallet.findOne({ userId }).session(session);
  if (!wallet) {
    [wallet] = await Wallet.create([{ userId, balance: 0, version: 0 }], { session });
  }
  return wallet;
}

/**
 * Get wallet balance for a user.
 */
async function getWallet(userId) {
  const wallet = await Wallet.findOne({ userId });
  if (!wallet) throw new AppError('Wallet not found', 404);
  return wallet;
}

module.exports = { updateWalletBalance, ensureWallet, getWallet };
