import mongoose from 'mongoose';

const ref = (model, required = true) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required });
const schema = new mongoose.Schema({
  practice: mongoose.Schema.Types.ObjectId,
  buyerId: ref('User'),
  sellerId: ref('User'),
  bookId: ref('Book'),
  offeredBookId: ref('Book', false),
  targetTitle: String,
  offeredTitle: String,
  exchangeRequestId: ref('ExchangeRequest'),
  amount: { type: Number, required: true, min: 0 },
  payerId: ref('User', false),
  receiverId: ref('User', false),
  currency: { type: String, default: 'INR' },
  transactionType: { type: String, enum: ['buy', 'exchange'], required: true },
  deliveryStatus: { type: String, enum: ['reserved', 'complete', 'cancelled', 'expired', 'disputed'], required: true },
  confirmations: [ref('User')],
  expiresAt: { type: Date, required: true },
  endedAt: Date
}, { timestamps: true });

schema.index({ exchangeRequestId: 1 }, { unique: true, partialFilterExpression: { exchangeRequestId: { $type: 'objectId' } } });
schema.index({ sellerId: 1, createdAt: -1 });
schema.index({ buyerId: 1, createdAt: -1 });
// A TTL index would delete the record without releasing the books.
schema.index({ deliveryStatus: 1, expiresAt: 1 });
export default mongoose.model('Transaction', schema);
