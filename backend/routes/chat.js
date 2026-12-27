import express from 'express';
import mongoose from 'mongoose';
import { rateLimit } from 'express-rate-limit';
import Message from '../models/ChatMessage.js';
import Book from '../models/Book.js';
import { Conversation, Pair, Report, reasons } from '../models/Conversation.js';
import { wrap, visibleScope } from '../session.js';

const router = express.Router();
const limit = count => rateLimit({ windowMs: 60000, limit: count, keyGenerator: req => req.user.id,
  message: { error: 'Please wait a minute before trying again.' } });
const clean = value => typeof value === 'string' ? value.trim() : '';
const member = id => ({ $or: [{ requester: id }, { recipient: id }] });
function notify(req, ...ids) {
  for (const id of ids) req.app.get('io').to('user:' + id).emit('chat:update');
}

export async function expireChats() {
  await Conversation.updateMany({ status: 'pending', expires: { $lte: new Date() } }, { status: 'expired' });
}

router.get('/', wrap(async (req, res) => {
  const threads = await Conversation.find(member(req.user.id)).sort({ updatedAt: -1 })
    .populate('requester recipient', 'name').lean();
  const unread = await Message.aggregate([
    { $match: { receiverId: req.user._id, isRead: false } },
    { $group: { _id: '$conversation', count: { $sum: 1 } } }
  ]);
  const counts = new Map(unread.map(row => [String(row._id), row.count]));
  res.json({ reasons, threads: threads.map(t => ({
    ...t, unread: t.status === 'accepted' ? counts.get(String(t._id)) || 0 : 0
  })) });
}));

router.post('/', limit(5), wrap(async (req, res) => {
  const { book, reason, intro = '' } = req.body || {};
  if (!mongoose.isObjectIdOrHexString(book) || !reasons.includes(reason) || typeof intro !== 'string' || intro.length > 160)
    return res.status(400).json({ error: 'Choose a reason and keep the introduction under 161 characters.' });
  const listing = await Book.findOne({ practice: visibleScope(req.user), _id: book, status: 'Published', forSale: true, sample: { $ne: true } });
  const requester = req.user.id;
  if (!listing || String(listing.ownerId) === requester) return res.sendStatus(403);
  const recipient = String(listing.ownerId);
  const pair = [requester, recipient].sort().join(':');
  let thread;
  try {
    await mongoose.connection.transaction(async session => {
      const lock = await Pair.findByIdAndUpdate(pair, { $inc: { revision: 1 } }, { upsert: true, new: true, session });
      if (lock.blockedBy) throw Object.assign(Error('Chat unavailable'), { status: 403 });
      [thread] = await Conversation.create([{ requester, recipient, pair, book, title: listing.title,
        reason, intro: intro.trim(), expires: new Date(Date.now() + 7 * 86400000) }], { session });
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'Already requested. Check Messages.' });
    throw err;
  }
  notify(req, requester, recipient);
  res.status(201).json({ id: thread.id });
}));

router.param('id', wrap(async (req, res, next) => {
  const t = await Conversation.findOne({ _id: req.params.id, ...member(req.user.id) });
  if (!t) return res.sendStatus(403);
  req.thread = t;
  req.incoming = String(t.recipient) === req.user.id;
  req.peer = req.incoming ? t.requester : t.recipient;
  next();
}));

router.post('/:id/decision', wrap(async (req, res) => {
  const t = req.thread;
  const action = req.body?.action;
  if (action === 'block') {
    await mongoose.connection.transaction(async session => {
      await Pair.updateOne({ _id: t.pair, blockedBy: null }, { blockedBy: req.user._id }, { session });
      await Conversation.updateMany({ pair: t.pair }, { status: 'blocked' }, { session });
    });
  } else {
    if (!req.incoming || !['accept', 'decline'].includes(action)) return res.sendStatus(403);
    const result = await Conversation.updateOne({ _id: t.id, status: 'pending', expires: { $gt: new Date() } },
      { status: action === 'accept' ? 'accepted' : 'declined' });
    if (!result.modifiedCount) return res.sendStatus(409);
  }
  notify(req, req.peer, req.user.id);
  res.sendStatus(204);
}));

router.post('/:id/report', limit(5), wrap(async (req, res) => {
  const reason = clean(req.body?.reason);
  if (!reason || reason.length > 500) return res.sendStatus(400);
  await Report.updateOne({ conversation: req.thread._id, reporter: req.user._id },
    { reported: req.peer, reason, $unset: { resolution: 1, resolvedBy: 1, resolvedAt: 1 } }, { upsert: true });
  res.sendStatus(204);
}));

router.use('/:id', (req, res, next) => req.thread.status === 'accepted' ? next() : res.sendStatus(403));

router.get('/:id', wrap(async (req, res) => {
  const filter = { conversation: req.thread._id };
  if (req.query.before) {
    const before = Number(req.query.before);
    if (!Number.isSafeInteger(before)) return res.sendStatus(400);
    filter.sequence = { $lt: before };
  }
  const messages = await Message.find(filter).sort({ sequence: -1 }).limit(50).lean();
  res.json({ messages: messages.reverse(), typingUntil: req.incoming ? req.thread.requesterTyping : req.thread.recipientTyping });
}));

router.post('/:id/read', wrap(async (req, res) => {
  const through = req.body?.through;
  if (!Number.isSafeInteger(through) || through > req.thread.sequence) return res.sendStatus(400);
  const result = await Message.updateMany({ conversation: req.thread._id, receiverId: req.user._id,
    isRead: false, sequence: { $lte: through } }, { isRead: true });
  if (result.modifiedCount) notify(req, req.peer, req.user.id);
  res.sendStatus(204);
}));

router.post('/:id/typing', limit(45), wrap(async (req, res) => {
  const updated = await Conversation.updateOne({ _id: req.thread.id, status: 'accepted' },
    { [req.incoming ? 'recipientTyping' : 'requesterTyping']: new Date(Date.now() + 4000) }, { timestamps: false });
  if (updated.matchedCount) notify(req, req.peer);
  res.sendStatus(204);
}));

router.post('/:id/messages', limit(60), wrap(async (req, res) => {
  const message = clean(req.body?.message);
  if (!message || message.length > 2000) return res.status(400).json({ error: 'Enter 1–2000 characters.' });
  await mongoose.connection.transaction(async session => {
    const t = await Conversation.findOneAndUpdate({ _id: req.thread.id, status: 'accepted' },
      { $inc: { sequence: 1 }, [req.incoming ? 'recipientTyping' : 'requesterTyping']: null }, { new: true, session });
    if (!t) throw Object.assign(Error('Chat closed'), { status: 403 });
    await Message.create([{ conversation: t._id, sequence: t.sequence, senderId: req.user._id,
      receiverId: req.peer, message }], { session });
  });
  notify(req, req.peer, req.user.id);
  res.sendStatus(201);
}));

export default router;
