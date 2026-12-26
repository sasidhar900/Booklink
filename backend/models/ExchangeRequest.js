import mongoose from 'mongoose';

const ref = (model, required = true) => ({ type: mongoose.Schema.Types.ObjectId, ref: model, required });
const schema = new mongoose.Schema({
  requesterId: ref('User'),
  sellerId: ref('User'),
  targetBookId: ref('Book'),
  offeredBookId: ref('Book', false),
  targetTitle: String,
  offeredTitle: String,
  targetVersion: Number,
  offeredVersion: Number,
  extraAmount: { type: Number, min: 0, required: true },
  payerId: ref('User', false),
  receiverId: ref('User', false),
  currency: { type: String, default: 'INR' },
  revision: { type: Number, default: 1 },
  history: [{ _id: false, actor: ref('User'), amount: Number, payerId: ref('User', false), at: Date }],
  status: { type: String, enum: ['requested', 'countered', 'accepted', 'declined', 'withdrawn', 'finalized'], default: 'requested' },
  active: { type: Boolean, required: true },
  chatConsents: [ref('User')],
  message: { type: String, maxlength: 500 }
}, { timestamps: true });

schema.index({ requesterId: 1, targetBookId: 1 }, { unique: true, partialFilterExpression: { active: true } });
schema.index({ sellerId: 1, updatedAt: -1 });
schema.index({ targetBookId: 1, active: 1 });
schema.index({ offeredBookId: 1, active: 1 });
export default mongoose.model('ExchangeRequest', schema);
