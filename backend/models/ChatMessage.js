import mongoose from 'mongoose';

const ChatMessageSchema = new mongoose.Schema({
  senderId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  receiverId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  exchangeRequestId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'ExchangeRequest', 
    index: true,
    required: true 
  },
  message: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

ChatMessageSchema.index({ exchangeRequestId: 1, createdAt: 1 });

export default mongoose.model('ChatMessage', ChatMessageSchema);
