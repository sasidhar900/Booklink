import mongoose from 'mongoose';

const TransactionSchema = new mongoose.Schema({
  buyerId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  sellerId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  bookId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Book', 
    index: true,
    required: true 
  },
  exchangeRequestId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'ExchangeRequest'
  },
  amount: { type: Number, required: true },
  transactionType: { type: String, enum: ['buy', 'exchange'], default: 'buy' },
  paymentStatus: { 
    type: String, 
    enum: ['created', 'authorized', 'captured', 'refunded', 'released'], 
    default: 'created',
    index: true 
  },
  deliveryStatus: { 
    type: String, 
    enum: ['pending', 'dispatched', 'received', 'disputed', 'complete'], 
    default: 'pending',
    index: true 
  },
  provider: { type: String, enum: ['stripe', 'razorpay', 'none'], default: 'stripe' },
  providerRef: { type: String },
  createdAt: { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

TransactionSchema.index({ sellerId: 1, createdAt: -1 });
TransactionSchema.index({ buyerId: 1, createdAt: -1 });

export default mongoose.model('Transaction', TransactionSchema);
