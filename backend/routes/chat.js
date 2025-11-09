import express from 'express';
import ChatMessage from '../models/ChatMessage.js';

const router = express.Router();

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
    const { senderId, receiverId, message } = req.body;
    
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