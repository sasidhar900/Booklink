import express from 'express';
import Review from '../models/Review.js';
import User from '../models/User.js';

import Transaction from '../models/Transaction.js';
import { auth, verified } from '../session.js';

const router = express.Router();

router.get('/:userId', async (req, res) => {
  try {
    const reviews = await Review.find({ reviewedUserId: req.params.userId })
      .populate('reviewerId', 'name profileImage')
      .sort({ createdAt: -1 });
    
    res.json(reviews);
  } catch (err) {
    if (err.code === 11000) return res.sendStatus(409);
    res.status(500).json({ error: err.message });
  }
});

router.post('/', auth, verified, async (req, res) => {
  try {
    const { rating, comment, transactionId } = req.body;
    if (typeof transactionId !== 'string') return res.sendStatus(400);
    const reviewerId = req.user.id;
    const deal = await Transaction.findOne({
      _id: transactionId, deliveryStatus: 'complete',
      $or: [{ buyerId: reviewerId }, { sellerId: reviewerId }]
    });
    if (!deal) return res.sendStatus(403);
    const reviewedUserId = String(deal.buyerId) === reviewerId ? deal.sellerId : deal.buyerId;
    if (await Review.exists({ reviewerId, transactionId })) return res.sendStatus(409);
    
    if (!reviewerId || !reviewedUserId || !rating) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const review = await Review.create({
      reviewerId,
      reviewedUserId,
      rating,
      comment,
      transactionId
    });

    const reviews = await Review.find({ reviewedUserId });
    const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
    
    await User.findByIdAndUpdate(reviewedUserId, {
      rating: avgRating,
      totalReviews: reviews.length
    });

    res.status(201).json({ message: 'Review created', review });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;