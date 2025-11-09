import express from 'express';
import Transaction from '../models/Transaction.js';

const router = express.Router();

// GET /api/transactions - all transactions (admin/debug)
router.get('/', async (req, res) => {
  try {
    const transactions = await Transaction.find()
      .populate('buyerId', 'name email')
      .populate('sellerId', 'name email')
      .populate('bookId', 'title price')
      .sort({ createdAt: -1 });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/transactions/:id - fetch one transaction
router.get('/:id', async (req, res) => {
  try {
    const transaction = await Transaction.findById(req.params.id)
      .populate('buyerId', 'name email')
      .populate('sellerId', 'name email')
      .populate('bookId', 'title price');
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json(transaction);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/transactions/user/:userId - dashboard transaction history for user
router.get('/user/:userId', async (req, res) => {
  try {
    // Show transactions where user is buyer or seller
    const transactions = await Transaction.find({
      $or: [{ buyerId: req.params.userId }, { sellerId: req.params.userId }]
    })
      .populate('buyerId', 'name email')
      .populate('sellerId', 'name email')
      .populate('bookId', 'title price')
      .sort({ createdAt: -1 });
    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/transactions/checkout/:bookId - create new transaction
router.post('/checkout/:bookId', async (req, res) => {
  try {
    const { buyerId, sellerId, amount, transactionType } = req.body;
    if (!buyerId || !sellerId || !amount) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const transaction = await Transaction.create({
      buyerId,
      sellerId,
      bookId: req.params.bookId,
      amount,
      transactionType: transactionType || 'buy',
      paymentStatus: 'created',
      deliveryStatus: 'pending'
    });

    res.status(201).json({ message: 'Transaction created', transaction });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/transactions/:id/dispatch - mark as dispatched by seller
router.patch('/:id/dispatch', async (req, res) => {
  try {
    const transaction = await Transaction.findByIdAndUpdate(
      req.params.id,
      { deliveryStatus: 'dispatched' },
      { new: true }
    );
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ message: 'Marked as dispatched', transaction });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/transactions/:id/received - mark as received by buyer, release payment
router.patch('/:id/received', async (req, res) => {
  try {
    const transaction = await Transaction.findByIdAndUpdate(
      req.params.id,
      { deliveryStatus: 'received', paymentStatus: 'released' },
      { new: true }
    );
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json({ message: 'Marked as received', transaction });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
