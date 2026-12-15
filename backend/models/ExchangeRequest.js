import mongoose from 'mongoose';

const ExchangeRequestSchema = new mongoose.Schema({
  requesterId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  targetBookId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Book', 
    index: true,
    required: true 
  },
  offeredBookId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'Book'
  },
  extraAmount: { type: Number, default: 0 },
  status: { 
    type: String, 
    enum: ['requested', 'countered', 'accepted', 'declined', 'finalized'], 
    default: 'requested',
    index: true 
  },
  chatConsents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  message: String,
  createdAt: { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

ExchangeRequestSchema.index({ requesterId: 1, status: 1, createdAt: -1 });

export default mongoose.model('ExchangeRequest', ExchangeRequestSchema);
