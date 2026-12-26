import express from 'express';
import Offer from '../models/ExchangeRequest.js';
import { wrap, verified, self } from '../session.js';
import { propose, respond } from '../trades.js';

const router = express.Router();
const participants = id => ({ sellerId: { $exists: true }, $or: [{ requesterId: id }, { sellerId: id }] });
const details = query => query.populate('requesterId sellerId', 'name')
  .populate('targetBookId offeredBookId', 'title author condition status imageURL negotiable acceptCash');

router.get('/', wrap(async (req, res) => {
  res.json(await details(Offer.find(participants(req.user.id)).sort({ updatedAt: -1 })));
}));
for (const [direction, key] of [['incoming', 'sellerId'], ['outgoing', 'requesterId']]) {
  router.get('/' + direction + '/:userId', self, wrap(async (req, res) => {
    const requests = await details(Offer.find({ sellerId: { $exists: true }, [key]: req.user.id }).sort({ updatedAt: -1 }));
    res.json({ requests });
  }));
}
router.get('/:id', wrap(async (req, res) => {
  const offer = await details(Offer.findOne({ _id: req.params.id, ...participants(req.user.id) }));
  if (!offer) return res.sendStatus(403);
  res.json(offer);
}));
router.post('/', verified, wrap(async (req, res) => {
  const offer = await propose(req.user.id, req.body);
  res.status(201).json({ exchange: await offer.populate('requesterId', 'name') });
}));
for (const action of ['accept', 'counter', 'withdraw', 'decline']) {
  router.post('/:id/' + action, verified, wrap(async (req, res) => {
    res.json(await respond(req.user.id, req.params.id, action, req.body));
  }));
}
export default router;
