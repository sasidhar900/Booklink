import express from 'express';
import ExchangeRequest from '../models/ExchangeRequest.js';
import Book from '../models/Book.js';
import Transaction from '../models/Transaction.js';

import { verified, self, wrap } from '../session.js';

const router = express.Router();

// Helper for Mongoose ID string comparison
const idEq = (a, b) => String(a) === String(b);

// Authorize against the stored offer and current listing owner.
router.param('id', wrap(async (req, res, next) => {
  const offer = await ExchangeRequest.findById(req.params.id);
  if (!offer) return res.sendStatus(404);
  const book = await Book.findById(offer.targetBookId);
  const requester = req.user.id === String(offer.requesterId);
  const owner = req.user.id === String(book?.ownerId);
  const replyingToCounter = req.route.path.startsWith('/:id/counter-');
  const allowed = req.method === 'POST' ? (replyingToCounter ? requester : owner) : requester || owner;
  if (!allowed) return res.sendStatus(403);
  if (req.method === 'POST') {
    if (offer.offeredBookId && !await Book.exists({ _id: offer.offeredBookId, ownerId: offer.requesterId, exchangeAvailable: true, isActive: true, forSale: true })) return res.sendStatus(409);
    if (!book?.isActive || !book.forSale || !book.exchangeAvailable || offer.status !== (replyingToCounter ? 'countered' : 'requested')) return res.sendStatus(409);
    req.sellerId = book.ownerId;
  }
  next();
}));
router.use((req, res, next) => req.method === 'POST' ? verified(req, res, next) : next());

router.get('/', async (req, res) => {
  try {
    const owned = await Book.distinct('_id', { ownerId: req.user.id });
    const exchanges = await ExchangeRequest.find({ $or: [{ requesterId: req.user.id }, { targetBookId: { $in: owned } }] })
      .populate('requesterId', 'name')
      .populate('targetBookId', 'title author price ownerId')
      .populate('offeredBookId', 'title author')
      .sort({ createdAt: -1 });
    res.json(exchanges);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET outgoing requests (all requests sent by user, for dashboard "Outgoing")
router.get('/outgoing/:userId', self, async (req, res) => {
  try {
    const outgoing = await ExchangeRequest.find({ requesterId: req.params.userId })
      .populate('targetBookId', 'title author price ownerId')
      .populate('offeredBookId', 'title author')
      .populate('requesterId', 'name');
    // Exclude self-requests (shouldn't occur)
    const requests = outgoing.filter(r =>
      !idEq(r.requesterId?._id || r.requesterId, r.targetBookId?.ownerId?._id || r.targetBookId?.ownerId)
    ).map(r => ({
      _id: r._id,
      targetBookId: r.targetBookId?._id?.toString() || '',
      targetBookTitle: r.targetBookId?.title,
      sellerName: r.targetBookId?.ownerId?.name,
      sellerEmail: r.targetBookId?.ownerId?.email,
      offerBookTitle: r.offeredBookId?.title,
      offerMoney: r.extraAmount,
      notes: r.message,
      status: r.status,
      date: r.createdAt,
    }));
    res.json({ requests });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET incoming requests (for user's books, for dashboard "Incoming")
router.get('/incoming/:userId', self, async (req, res) => {
  try {
    const books = await Book.find({ ownerId: req.params.userId }, { _id: 1 });
    const bookIds = books.map(b => b._id);
    // requests for these books, NOT submitted by user
    const incoming = await ExchangeRequest.find({
      targetBookId: { $in: bookIds },
      requesterId: { $ne: req.params.userId }
    })
    .populate('targetBookId', 'title author price ownerId')
    .populate('offeredBookId', 'title author')
    .populate('requesterId', 'name');
    const requests = incoming.map(r => ({
      _id: r._id,
      targetBookId: r.targetBookId?._id?.toString() || '',
      targetBookTitle: r.targetBookId?.title,
      buyerName: r.requesterId?.name,
      buyerEmail: r.requesterId?.email,
      offerBookTitle: r.offeredBookId?.title,
      offerMoney: r.extraAmount,
      notes: r.message,
      status: r.status,
      date: r.createdAt,
    }));
    res.json({ requests });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /exchanges/:id - get specific request
router.get('/:id', async (req, res) => {
  try {
    const exchange = await ExchangeRequest.findById(req.params.id)
      .populate('requesterId', 'name')
      .populate('targetBookId', 'title author price ownerId')
      .populate('offeredBookId', 'title author');
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    res.json(exchange);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /exchanges - create request (prevents self-requests)
router.post('/', async (req, res) => {
  try {
    const requesterId = req.user.id;
    const { targetBookId, offeredBookId, extraAmount, message } = req.body;
    if (!requesterId || !targetBookId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    if (typeof targetBookId !== 'string' || (offeredBookId != null && typeof offeredBookId !== 'string')) return res.sendStatus(400);
    if (offeredBookId && !await Book.exists({ _id: offeredBookId, ownerId: requesterId, exchangeAvailable: true, isActive: true, forSale: true })) return res.sendStatus(403);
    const book = await Book.findOne({ _id: targetBookId, isActive: true, forSale: true });
    if (!book) return res.status(404).json({ error: 'Book not found' });
    if (!book.exchangeAvailable || (!offeredBookId && (book.mode === 'Exchange only' || !(Number(extraAmount) > 0))) ||
        !Number.isFinite(Number(extraAmount || 0)) || Number(extraAmount) < 0 || (!book.acceptCash && Number(extraAmount) > 0)) {
      return res.status(400).json({ error: 'Offer does not match the listing preferences.' });
    }
    if (book.ownerId.toString() === requesterId.toString())
      return res.status(400).json({ error: 'You cannot request your own book.' });

    const exchange = await ExchangeRequest.create({
      requesterId,
      targetBookId,
      offeredBookId: offeredBookId ?? undefined,
      extraAmount: extraAmount || 0,
      message,
      status: 'requested'
    });
    const populated = await ExchangeRequest.findById(exchange._id)
      .populate('requesterId', 'name')
      .populate('targetBookId')
      .populate('offeredBookId');
    res.status(201).json({ message: 'Exchange request created', exchange: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Seller accepts non-counter request
router.post('/:id/accept', async (req, res) => {
  try {
    const exchange = await ExchangeRequest.findById(req.params.id);
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    if (exchange.status !== 'requested')
      return res.status(400).json({ error: 'Can only accept new (not countered) requests.' });

    exchange.status = 'accepted';
    await exchange.save();

    const book = await Book.findByIdAndUpdate(
      exchange.targetBookId,
      { isActive: false, forSale: false },
      { new: true }
    );

    await ExchangeRequest.updateMany(
      {
        targetBookId: exchange.targetBookId,
        _id: { $ne: exchange._id },
        status: { $in: ['requested', 'countered'] }
      },
      { $set: { status: 'finalized' } }
    );

    await Transaction.create({
      buyerId: exchange.requesterId,
      sellerId: book.ownerId,
      bookId: book._id,
      exchangeRequestId: exchange._id,
      amount: exchange.extraAmount || book.price,
      transactionType: exchange.offeredBookId ? 'exchange' : 'buy',
      paymentStatus: 'created',
      deliveryStatus: 'pending'
    });

    res.json({ message: 'Exchange accepted, book marked as sold, transaction created & other requests finalized.', exchange });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Seller sends counter-offer (status becomes "countered" with updated extraAmount)
router.post('/:id/counter', async (req, res) => {
  try {
    const { extraAmount } = req.body;
    const exchange = await ExchangeRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'countered', extraAmount },
      { new: true }
    );
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    res.json({ message: 'Counter offer sent', exchange });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buyer accepts seller's counter-offer
router.post('/:id/counter-accept', async (req, res) => {
  try {
    const exchange = await ExchangeRequest.findById(req.params.id);
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    if (exchange.status !== 'countered')
      return res.status(400).json({ error: 'No counter to accept' });

    exchange.status = 'accepted';
    await exchange.save();

    await Book.findByIdAndUpdate(
      exchange.targetBookId,
      { isActive: false, forSale: false },
      { new: true }
    );

    await ExchangeRequest.updateMany(
      {
        targetBookId: exchange.targetBookId,
        _id: { $ne: exchange._id },
        status: { $in: ['requested', 'countered'] }
      },
      { $set: { status: 'finalized' } }
    );

    await Transaction.create({
      buyerId: exchange.requesterId,
      sellerId: req.sellerId,
      bookId: exchange.targetBookId,
      exchangeRequestId: exchange._id,
      amount: exchange.extraAmount,
      transactionType: exchange.offeredBookId ? 'exchange' : 'buy',
      paymentStatus: 'created',
      deliveryStatus: 'pending'
    });

    res.json({ message: 'Counter accepted, book sold!', exchange });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Buyer declines seller's counter offer
router.post('/:id/counter-decline', async (req, res) => {
  try {
    const exchange = await ExchangeRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'declined' },
      { new: true }
    );
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    res.json({ message: 'Counter offer declined', exchange });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Decline offer (can be used by seller or buyer)
router.post('/:id/decline', async (req, res) => {
  try {
    const exchange = await ExchangeRequest.findByIdAndUpdate(
      req.params.id,
      { status: 'declined' },
      { new: true }
    );
    if (!exchange) return res.status(404).json({ error: 'Exchange not found' });
    res.json({ message: 'Exchange declined', exchange });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
