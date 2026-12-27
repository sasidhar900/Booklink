import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, index: true },
  email: { type: String, trim: true, lowercase: true, required: true, unique: true, index: true },
  demoOwner: { type: mongoose.Schema.Types.ObjectId, unique: true, sparse: true },
  demoReader: mongoose.Schema.Types.ObjectId,
  wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Book' }],
  college: String,
  verify: { type: { digest: String, expiresAt: Date }, select: false },
  reset: { type: { digest: String, expiresAt: Date }, select: false },
  passwordHash: { type: String, select: false, required: true },
  rating: { type: Number, default: 5, min: 1, max: 5 },
  totalReviews: { type: Number, default: 0 },
  adminApproved: { type: Boolean, default: false },
  role: {
    type: String,
    enum: ['user', 'admin'],
    default: 'user',
    index: true
  },
  profileImage: { type: String, default: '' },
  address: {
    line1: String,
    city: String,
    state: String,
    pincode: String,
    country: String,
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], index: '2dsphere' }
    }
  },
  phone: String,
  isActive: { type: Boolean, default: true, index: true },
  accountVerified: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now, index: true }
}, { timestamps: true });

export default mongoose.model('User', UserSchema);
