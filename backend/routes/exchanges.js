import express from 'express';
import ExchangeRequest from '../models/ExchangeRequest.js';
import Book from '../models/Book.js';
import Transaction from '../models/Transaction.js';

const router = express.Router();

// Helper for Mongoose ID string comparison
const idEq = (a, b) => String(a) === String(b);

// GET all exchange requests (admin/debug only)
router.get('/', async (req, res) => {
  try {
    const exchanges = await ExchangeRequest.find()
      .populate('requesterId', 'name email')
      .populate('targetBookId', 'title author price ownerId')
      .populate('offeredBookId', 'title author')
      .sort({ createdAt: -1 });
    res.json(exchanges);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET outgoing requests (all requests sent by user, for dashboard "Outgoing")
router.get('/outgoing/:userId', async (req, res) => {
  try {
    const outgoing = await ExchangeRequest.find({ requesterId: req.params.userId })
      .populate('targetBookId', 'title author price ownerId')
      .populate('offeredBookId', 'title author')
      .populate('requesterId', 'name email');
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
router.get('/incoming/:userId', async (req, res) => {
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
    .populate('requesterId', 'name email');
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
      .populate('requesterId', 'name email')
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
    const { requesterId, targetBookId, offeredBookId, extraAmount, message } = req.body;
    if (!requesterId || !targetBookId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const book = await Book.findById(targetBookId);
    if (!book) return res.status(404).json({ error: 'Book not found' });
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
      .populate('requesterId')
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
      sellerId: exchange.targetBookId.ownerId,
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
