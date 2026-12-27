import mongoose from 'mongoose';

const ReviewSchema = new mongoose.Schema({
  practice: mongoose.Schema.Types.ObjectId,
  reviewerId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  reviewedUserId: { 
    type: mongoose.Schema.Types.ObjectId, 
    ref: 'User', 
    index: true,
    required: true 
  },
  transactionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Transaction'
  },
  rating: { type: Number, min: 1, max: 5, required: true, index: true },
  comment: { type: String, maxlength: 500 },
  createdAt: { type: Date, default: Date.now, index: -1 }
}, { timestamps: true });

ReviewSchema.index({ reviewedUserId: 1, createdAt: -1 });

ReviewSchema.index({ reviewerId: 1, transactionId: 1 }, { unique: true, partialFilterExpression: { transactionId: { $type: 'objectId' } } });
export default mongoose.model('Review', ReviewSchema);
