import express from 'express';
import ChatMessage from '../models/ChatMessage.js';

import ExchangeRequest from '../models/ExchangeRequest.js';
import { wrap } from '../session.js';

const router = express.Router();

router.param('exchangeId', wrap(async (req, res, next) => {
  const exchange = await ExchangeRequest.findById(req.params.exchangeId).populate('targetBookId', 'ownerId');
  if (!exchange?.targetBookId) return res.sendStatus(404);
  const participants = [String(exchange.requesterId), String(exchange.targetBookId.ownerId)];
  if (!participants.includes(req.user.id) || !participants.every(id => exchange.chatConsents.includes(id))) {
    return res.status(403).json({ error: 'Both participants must consent to chat' });
  }
  req.receiverId = participants.find(id => id !== req.user.id);
  next();
}));

router.get('/:exchangeId', async (req, res) => {
  try {
    const messages = await ChatMessage.find({ exchangeRequestId: req.params.exchangeId })
      .populate('senderId', 'name profileImage')
      .sort({ createdAt: 1 });
    
    res.json(messages);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:exchangeId/messages', async (req, res) => {
  try {
    const senderId = req.user.id;
    const receiverId = req.receiverId;
    const { message } = req.body;
    
    if (!senderId || !receiverId || !message) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const chatMessage = await ChatMessage.create({
      senderId,
      receiverId,
      exchangeRequestId: req.params.exchangeId,
      message
    });

    const populated = await chatMessage.populate('senderId', 'name profileImage');
    res.status(201).json({ message: 'Message sent', chatMessage: populated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;