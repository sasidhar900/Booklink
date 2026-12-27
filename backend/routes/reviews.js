import express from 'express';
import mongoose from 'mongoose';
import Review from '../models/Review.js';
import User from '../models/User.js';
import Transaction from '../models/Transaction.js';
import { auth, verified, wrap, identify, scope } from '../session.js';

const router = express.Router();

router.get('/:userId', wrap(async (req, res) => {
  const viewer = await identify(req.headers);
  const reviews = await Review.find({ reviewedUserId: req.params.userId, practice: { $in: [null, scope(viewer)] } })
    .select('rating comment createdAt reviewerId practice').populate('reviewerId', 'name')
    .sort({ createdAt: -1 });
  res.json(reviews);
}));

router.post('/', auth, verified, wrap(async (req, res) => {
  const { rating, comment = '', transactionId } = req.body || {};
  if (!mongoose.isObjectIdOrHexString(transactionId) || !Number.isInteger(rating) ||
      rating < 1 || rating > 5 || typeof comment !== 'string' || comment.length > 500)
    return res.status(400).json({ error: 'Choose 1–5 stars and use at most 500 characters.' });

  const reviewerId = req.user.id;
  const deal = await Transaction.findOne({
    _id: transactionId, deliveryStatus: 'complete',
    $or: [{ buyerId: reviewerId }, { sellerId: reviewerId }]
  });
  if (!deal) return res.sendStatus(403);
  const reviewedUserId = String(deal.buyerId) === reviewerId ? deal.sellerId : deal.buyerId;
  let review;
  try {
    await mongoose.connection.transaction(async session => {
      [review] = await Review.create([{ practice: deal.practice, reviewerId, reviewedUserId, rating, comment: comment.trim(), transactionId }], { session });
      if (deal.practice) return;
      // Competing updates to this reader cause a retry with a fresh snapshot.
      const [stats] = await Review.aggregate([
        { $match: { reviewedUserId, practice: null } },
        { $group: { _id: null, rating: { $avg: '$rating' }, totalReviews: { $sum: 1 } } }
      ]).session(session);
      await User.updateOne({ _id: reviewedUserId }, { rating: stats.rating, totalReviews: stats.totalReviews }, { session });
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'You already reviewed this handoff.' });
    throw err;
  }
  res.status(201).json({ review });
}));

export default router;
