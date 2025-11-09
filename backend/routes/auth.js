import express from 'express';
import bcryptjs from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, city, phone, role } = req.body;
    if (!name || !email || !password || !city) {
      return res.status(400).json({ error: 'Missing fields. Name, email, password, and city are required.' });
    }
    const userRole = role || 'buyer';
    if (!['buyer', 'seller', 'admin'].includes(userRole)) {
      return res.status(400).json({ error: 'Role must be buyer, seller, or admin' });
    }
    const userExists = await User.findOne({ email });
    if (userExists) return res.status(409).json({ error: 'Email already exists' });

    const passwordHash = await bcryptjs.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      phone,
      role: userRole,
      address: { city }
    });

    const token = jwt.sign(
      { sub: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      user: { id: user._id, name: user.name, email: user.email, city, phone: user.phone, role: user.role },
      token
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Missing credentials' });

    const user = await User.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const match = await bcryptjs.compare(password, user.passwordHash);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign(
      { sub: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      user: { id: user._id, name: user.name, email: user.email, city: user.address?.city, phone: user.phone, role: user.role },
      token
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get Profile (authenticated)
router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'No token' });

    const [, token] = authHeader.split(' '); // "Bearer <token>"
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.sub).select('-passwordHash');
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Always return .id = _id for frontend compatibility
    res.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        city: user.address?.city,
        phone: user.phone,
        role: user.role
      }
    });
  } catch (err) {
    res.status(401).json({ error: 'Invalid token' });
  }
});

export default router;
