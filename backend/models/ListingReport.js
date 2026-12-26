import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reported: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  book: { type: mongoose.Schema.Types.ObjectId, required: true },
  title: String,
  reason: { type: String, required: true, maxlength: 500 },
  resolution: String, resolvedBy: mongoose.Schema.Types.ObjectId, resolvedAt: Date
}, { timestamps: true });
schema.index({ reporter: 1, book: 1 }, { unique: true });
schema.index({ resolvedAt: 1, createdAt: -1 });
export default mongoose.model('ListingReport', schema);
