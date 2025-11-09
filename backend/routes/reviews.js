import express from 'express';
import Review from '../models/Review.js';
import User from '../models/User.js';

const router = express.Router();

router.get('/:userId', async (req, res) => {
  try {
    const reviews = await Review.find({ reviewedUserId: req.params.userId })
      .populate('reviewerId', 'name profileImage')
      .sort({ createdAt: -1 });
    
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { reviewerId, reviewedUserId, rating, comment, transactionId } = req.body;
    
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