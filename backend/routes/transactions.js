import express from 'express';
import Review from '../models/Review.js';
import Deal from '../models/Transaction.js';
import { self, verified, wrap } from '../session.js';
import { handoff, propose } from '../trades.js';

const router = express.Router();
const mine = id => ({ $or: [{ buyerId: id }, { sellerId: id }] });
const details = query => query.populate('buyerId sellerId', 'name').populate('bookId offeredBookId', 'title');

router.get('/', wrap(async (req, res) => {
  const transactions = await details(Deal.find(mine(req.user.id)).sort({ updatedAt: -1 })).lean();
  const reviewed = await Review.distinct('transactionId', { reviewerId: req.user.id });
  const ids = new Set(reviewed.map(String));
  res.json(transactions.map(item => ({ ...item, reviewed: ids.has(String(item._id)) })));
}));
router.get('/user/:userId', self, wrap(async (req, res) => {
  res.json({ transactions: await details(Deal.find(mine(req.user.id)).sort({ updatedAt: -1 })) });
}));
router.get('/:id', wrap(async (req, res) => {
  const transaction = await details(Deal.findOne({ _id: req.params.id, ...mine(req.user.id) }));
  if (!transaction) return res.sendStatus(404);
  res.json(transaction);
}));

// Checkout submits an offer. Only acceptance can create a reservation.
router.post('/checkout/:bookId', verified, wrap(async (req, res) => {
  const exchange = await propose(req.user.id, {
    targetBookId: req.params.bookId, extraAmount: req.body.amount, message: req.body.message
  });
  res.status(201).json({ exchange });
}));
for (const action of ['confirm', 'cancel']) {
  router.post('/:id/' + action, verified, wrap(async (req, res) => {
    res.json({ transaction: await handoff(req.user.id, req.params.id, action) });
  }));
}
export default router;
