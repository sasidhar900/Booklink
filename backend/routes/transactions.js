import express from 'express';
import Transaction from '../models/Transaction.js';

import Book from '../models/Book.js';
import { self, verified } from '../session.js';

const participants = id => ({ $or: [{ buyerId: id }, { sellerId: id }] });
const router = express.Router();

// GET /api/transactions - all transactions (admin/debug)
router.get('/', async (req, res) => {
  try {
    const transactions = await Transaction.find(participants(req.user.id))
      .populate('buyerId', 'name')
      .populate('sellerId', 'name')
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
    const transaction = await Transaction.findOne({ _id: req.params.id, ...participants(req.user.id) })
      .populate('buyerId', 'name')
      .populate('sellerId', 'name')
      .populate('bookId', 'title price');
    if (!transaction) return res.status(404).json({ error: 'Transaction not found' });
    res.json(transaction);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/transactions/user/:userId - dashboard transaction history for user
router.get('/user/:userId', self, async (req, res) => {
  try {
    // Show transactions where user is buyer or seller
    const transactions = await Transaction.find({
      $or: [{ buyerId: req.params.userId }, { sellerId: req.params.userId }]
    })
      .populate('buyerId', 'name')
      .populate('sellerId', 'name')
      .populate('bookId', 'title price')
      .sort({ createdAt: -1 });
    res.json({ transactions });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/transactions/checkout/:bookId - create new transaction
router.post('/checkout/:bookId', verified, async (req, res) => {
  try {
    const book = await Book.findOne({ _id: req.params.bookId, isActive: true, forSale: true });
    if (!book) return res.sendStatus(404);
    if (book.mode === 'Exchange only') return res.sendStatus(400);
    const buyerId = req.user.id;
    const sellerId = book.ownerId;
    if (buyerId === String(sellerId)) return res.sendStatus(400);
    const transaction = await Transaction.create({
      buyerId,
      sellerId,
      bookId: req.params.bookId,
      amount: book.price,
      transactionType: 'buy',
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
    const transaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, sellerId: req.user.id, deliveryStatus: 'pending' },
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
    const transaction = await Transaction.findOneAndUpdate(
      { _id: req.params.id, buyerId: req.user.id, deliveryStatus: 'dispatched' },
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
