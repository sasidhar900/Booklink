import mongoose from 'mongoose';
import ListingReport from '../models/ListingReport.js';
import { Report } from '../models/Conversation.js';
import express from 'express';
import { Session, wrap } from '../session.js';
import User from '../models/User.js';
import { removePhotos } from '../photos.js';
import Book from '../models/Book.js';
import Transaction from '../models/Transaction.js';

const router = express.Router();

router.get('/reports', wrap(async (req, res) => {
  const filter = { resolvedAt: req.query.closed === 'true' ? { $ne: null } : null };
  const rows = await Promise.all([ListingReport, Report].map(async model => {
    const reports = await model.find(filter).populate('reporter reported', 'name').sort({ updatedAt: -1 }).lean();
    return reports.map(r => ({ ...r, kind: model === Report ? 'chat' : 'listing' }));
  }));
  res.json({ reports: rows.flat().sort((a, b) => b.updatedAt - a.updatedAt) });
}));

router.patch('/reports/:kind/:id', wrap(async (req, res) => {
  const { kind, id } = req.params;
  const resolution = req.body?.resolution;
  if (!['listing', 'chat'].includes(kind) || !['reviewed', 'dismissed', 'paused'].includes(resolution) ||
      (kind === 'chat' && resolution === 'paused')) return res.sendStatus(400);
  const model = kind === 'chat' ? Report : ListingReport;
  await mongoose.connection.transaction(async session => {
    const report = await model.findOneAndUpdate({ _id: id, resolvedAt: null },
      { resolution, resolvedAt: new Date(), resolvedBy: req.user._id }, { session });
    if (!report) throw Object.assign(Error('Report no longer open.'), { status: 409 });
    if (resolution === 'paused') {
      const result = await Book.updateOne({ _id: report.book, status: 'Published', isActive: true, forSale: true },
        { status: 'Paused', isActive: false, $inc: { __v: 1 } }, { session });
      if (!result.modifiedCount) throw Object.assign(Error('Only published, available listings can be paused.'), { status: 409 });
    }
  });
  res.sendStatus(204);
}));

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