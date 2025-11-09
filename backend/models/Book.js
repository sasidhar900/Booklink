import mongoose from 'mongoose';

// Book Schema
const BookSchema = new mongoose.Schema({
  title:           { type: String, required: true, index: 'text' },           // Text search
  author:          { type: String, required: true, index: 'text' },           // Text search
  isbn:            { type: String, required: true, index: true },             // Fast lookups
  description:     { type: String },                                          // Description
  price:           { type: Number, required: true, index: true },             // Price filtering
  ownerId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  condition:       { type: String, enum: ['New', 'Like New', 'Good', 'Acceptable'], default: 'Good', index: true },
  category:        { type: String, index: true },                             // Filtering
  exchangeAvailable: { type: Boolean, default: true, index: true },
  forSale:         { type: Boolean, default: true, index: true },             // TRUE = listed, FALSE = sold/not listed
  imageURL:        { type: String, default: '' },
  location: {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], index: '2dsphere' }
  },
  isActive:        { type: Boolean, default: true, index: true },             // Soft delete/deactivate
  createdAt:       { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

// Compound indexes for fast queries
BookSchema.index({ category: 1, price: 1 });
BookSchema.index({ author: 1, condition: 1, price: 1 });
BookSchema.index({ ownerId: 1, createdAt: -1 });

export default mongoose.model('Book', BookSchema);
