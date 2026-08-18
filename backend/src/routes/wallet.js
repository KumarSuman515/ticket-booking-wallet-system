const express = require('express');
const { authenticate } = require('../middleware/auth');
const { idempotency } = require('../middleware/idempotency');
const { updateWalletBalance, getWallet } = require('../services/walletService');
const Transaction = require('../models/Transaction');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();
router.use(authenticate);

// GET /api/wallet
router.get('/', async (req, res, next) => {
  try {
    const wallet = await getWallet(req.user._id);
    res.json({ success: true, wallet });
  } catch (err) { next(err); }
});

// POST /api/wallet/add
router.post('/add', idempotency, async (req, res, next) => {
  try {
    const { amount } = req.body;
    if (!amount || !Number.isInteger(amount) || amount <= 0) {
      throw new AppError('Amount must be a positive integer (paise/cents)', 400);
    }
    if (amount > 10_000_000) throw new AppError('Maximum top-up is ₹1,00,000 at once', 400);

    const tx = await updateWalletBalance(
      req.user._id,
      'credit',
      amount,
      'Wallet top-up',
      { idempotencyKey: req.idempotencyKey || null }
    );

    const wallet = await getWallet(req.user._id);
    res.json({ success: true, transaction: tx, wallet });
  } catch (err) { next(err); }
});

// GET /api/wallet/transactions
router.get('/transactions', async (req, res, next) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, parseInt(req.query.limit) || 20);
    const skip  = (page - 1) * limit;

    const filter = { userId: req.user._id };
    if (req.query.type) filter.type = req.query.type;

    const [transactions, total] = await Promise.all([
      Transaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('bookingId', 'status'),
      Transaction.countDocuments(filter),
    ]);

    res.json({
      success: true,
      transactions,
      page,
      totalPages: Math.ceil(total / limit),
      total,
    });
  } catch (err) { next(err); }
});

module.exports = router;
