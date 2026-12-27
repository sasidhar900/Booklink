import mongoose from 'mongoose';

const short = { type: String, trim: true, maxlength: 180 };
const money = { type: Number, min: 0, max: 10000000 };
const BookSchema = new mongoose.Schema({
  practice: mongoose.Schema.Types.ObjectId,
  sample: Boolean,
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  title: { ...short, required: true },
  author: short,
  isbn: { ...short, index: true },
  edition: short, language: short, publisher: short, binding: short,
  year: { type: Number, min: 1000, max: new Date().getFullYear() + 1 },
  description: { type: String, maxlength: 4000 },
  category: { ...short, index: true },
  city: { ...short, index: true }, locality: short, college: short,
  condition: { type: String, enum: ['New', 'Like New', 'Very Good', 'Good', 'Acceptable'], default: 'Good' },
  defects: [{ type: String, enum: ['Highlighting', 'Handwritten notes', 'Torn pages', 'Water damage', 'Damaged binding', 'Damaged cover', 'Missing supplements'] }],
  damageNotes: { type: String, maxlength: 1000 },
  photos: [{ _id: false, key: String, url: String }],
  imageURL: { type: String, default: '' },
  price: { ...money, index: true }, originalPrice: money,
  negotiable: Boolean,
  mode: { type: String, required: true, enum: ['Sell only', 'Exchange only', 'Sell or exchange'], default: 'Sell or exchange' },
  preferred: short, acceptCash: { type: Boolean, default: true }, alternatives: Boolean,
  exchangeAvailable: { type: Boolean, default: true, index: true },
  status: { type: String, required: true, enum: ['Draft', 'Published', 'Paused', 'Reserved', 'Completed'], default: 'Published' },
  reservationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' },
  offerSequence: Number,
  forSale: { type: Boolean, default: true, index: true },
  isActive: { type: Boolean, default: true, index: true }
}, { timestamps: true, optimisticConcurrency: true });

BookSchema.index({ category: 1, price: 1 });
BookSchema.index({ ownerId: 1, createdAt: -1 });
BookSchema.index({ isActive: 1, forSale: 1, createdAt: -1 });
export default mongoose.model('Book', BookSchema);
