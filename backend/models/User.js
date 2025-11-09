import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true, index: true },
  email: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  rating: { type: Number, default: 5, min: 1, max: 5 },
  totalReviews: { type: Number, default: 0 },
  role: {
    type: String,
    enum: ['buyer', 'seller', 'admin'], // <--- Allowed roles
    default: 'buyer',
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
