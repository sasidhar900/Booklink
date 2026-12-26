import mongoose from 'mongoose';

const { Schema, model } = mongoose;
const user = { type: Schema.Types.ObjectId, ref: 'User', required: true };
export const reasons = ['Book condition', 'Price discussion', 'Exchange discussion', 'Pickup availability', 'Other'];
const schema = new Schema({
  requester: user, recipient: user, pair: String,
  book: Schema.Types.ObjectId, title: String,
  reason: { type: String, enum: reasons }, intro: String,
  status: { type: String, default: 'pending', enum: ['pending', 'accepted', 'declined', 'blocked', 'expired'] },
  expires: Date, sequence: { type: Number, default: 0 },
  requesterTyping: Date, recipientTyping: Date
}, { timestamps: true });
schema.index({ requester: 1, book: 1 }, { unique: true });
schema.index({ recipient: 1, updatedAt: -1 });
schema.index({ pair: 1 });
schema.index({ status: 1, expires: 1 });
export const Conversation = model('Conversation', schema);
// Lock the pair when opening a request so a simultaneous block also covers new listings.
export const Pair = model('ChatPair', new Schema({ _id: String, blockedBy: Schema.Types.ObjectId, revision: Number }));
const report = new Schema({ reporter: user, reported: user, conversation: Schema.Types.ObjectId, reason: String, resolution: String, resolvedAt: Date, resolvedBy: Schema.Types.ObjectId }, { timestamps: true });
report.index({ reporter: 1, conversation: 1 }, { unique: true });
export const Report = model('ChatReport', report);
