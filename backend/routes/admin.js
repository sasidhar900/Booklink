import express from 'express';
import { Session } from '../session.js';
import User from '../models/User.js';
import { removePhotos } from '../photos.js';
import Book from '../models/Book.js';
import Transaction from '../models/Transaction.js';

const router = express.Router();

router.get('/users', async (req, res) => {
  try {
    const users = await User.find().select('-passwordHash');
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/books', async (req, res) => {
  try {
    const books = await Book.find()
      .populate('ownerId', 'name email');
    res.json(books);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', async (req, res) => {
  try {
    const transactions = await Transaction.find()
      .populate('buyerId', 'name')
      .populate('sellerId', 'name')
      .populate('bookId', 'title');
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/analytics', async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const totalBooks = await Book.countDocuments();
    const totalTransactions = await Transaction.countDocuments();
    const revenue = await Transaction.aggregate([
      { $match: { deliveryStatus: 'complete' } },
      { $group: { _id: null, total: { $sum: '$amount' } } }
    ]);

    res.json({
      totalUsers,
      totalBooks,
      totalTransactions,
      totalRevenue: revenue[0]?.total || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/users/:userId/suspend', async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.userId,
      { isActive: false },
      { new: true }
    );
    if (!user) return res.status(404).json({ error: 'User not found' });
    await Session.deleteMany({ userId: user.id });
    res.json({ message: 'User suspended', user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/books/:bookId', async (req, res) => {
  try {
    const book = await Book.findOneAndDelete({ _id: req.params.bookId, forSale: true });
    if (!book) return res.status(404).json({ error: 'Book not found' });
    await removePhotos(book.photos);
    res.json({ message: 'Book removed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;