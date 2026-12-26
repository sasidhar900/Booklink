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
  conversation: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Conversation',
    index: true,
    required: true
  },
  sequence: { type: Number, required: true },
  message: { type: String, required: true },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

ChatMessageSchema.index({ conversation: 1, sequence: 1 }, { unique: true, partialFilterExpression: { conversation: { $exists: true } } });
ChatMessageSchema.index({ receiverId: 1, isRead: 1, conversation: 1 });

export default mongoose.model('ChatMessage', ChatMessageSchema);
