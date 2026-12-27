import { createPractice } from '../practice.js';
import { previewEnabled, verified } from '../session.js';
import express from 'express';
import bcrypt from 'bcryptjs';
import { deliverLink } from '../mail.js';
import { rateLimit } from 'express-rate-limit';
import User from '../models/User.js';
import { auth, wrap, start, logout, refresh, Session, secret, hash } from '../session.js';

const router = express.Router();
const limit = count => rateLimit({
  windowMs: 15 * 60 * 1000, limit: count, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Try again in 15 minutes.' }
});
const clean = value => typeof value === 'string' ? value.trim() : '';
const normalize = email => clean(email).toLowerCase();
const validPassword = password => typeof password === 'string' && password.length >= 10 && Buffer.byteLength(password) <= 72;
const profile = u => ({
  canPractice: previewEnabled() && u.accountVerified && !u.demoOwner,
  demo: Boolean(u.demoOwner), hasDemo: Boolean(u.demoReader),
  wishlist: u.wishlist, id: u.id, _id: u.id, name: u.name, email: u.email, city: u.address?.city,
  phone: u.phone, college: u.college, profileImage: u.profileImage,
  role: u.role === 'admin' && u.adminApproved ? 'admin' : 'user', accountVerified: u.accountVerified
});
const fields = data => ({
  name: clean(data.name), 'address.city': clean(data.city), phone: clean(data.phone),
  college: clean(data.college), profileImage: clean(data.profileImage)
});
const valid = data => data.name && data['address.city'] &&
  Object.values(data).every(v => v.length <= 200) &&
  (!data.profileImage || /^https:\/\//i.test(data.profileImage));

async function sendLink(user, purpose) {
  const code = secret();
  const minutes = purpose === 'verify' ? 60 : 15;
  await User.updateOne({ _id: user.id }, { [purpose]: {
    digest: hash(code), expiresAt: new Date(Date.now() + minutes * 60000)
  } });
  const link = (process.env.FRONTEND_URL || 'http://localhost:5173') + '/' + purpose + '#' + code;
  await deliverLink(user.email, purpose, link, minutes);
}

router.post('/register', limit(10), wrap(async (req, res) => {
  const { password, confirmPassword, role } = req.body;
  const email = normalize(req.body.email);
  const data = fields(req.body);
  if (role !== undefined && role !== 'user') return res.status(400).json({ error: 'Role cannot be assigned' });
  if (!valid(data) || email.length > 254 || /[():"\\]/.test(email) || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    return res.status(400).json({ error: 'Provide a valid name, email, city and optional profile fields' });
  }
  if (!validPassword(password) || password !== confirmPassword) {
    return res.status(400).json({ error: 'Passwords must match and contain at least 10 characters and at most 72 bytes' });
  }
  const user = await User.create({ ...data, email, passwordHash: await bcrypt.hash(password, 12), role: 'user' });
  await start(req, res, user);
  await sendLink(user, 'verify').catch(() => console.error('Verification delivery failed. Use resend.'));
  res.status(201).json({ user: profile(user) });
}));

router.post('/login', limit(12), wrap(async (req, res) => {
  const user = await User.findOne({ email: normalize(req.body.email), isActive: true, demoOwner: null }).select('+passwordHash');
  if (!user || typeof req.body.password !== 'string' || !await bcrypt.compare(req.body.password, user.passwordHash)) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  await start(req, res, user);
  res.json({ user: profile(user) });
}));

router.post('/refresh', wrap(refresh));
router.post('/logout', wrap(logout));
router.post('/forgot', limit(5), wrap(async (req, res) => {
  const user = await User.findOne({ email: normalize(req.body.email), isActive: true });
  if (user) await sendLink(user, 'reset').catch(() => console.error('Reset delivery failed'));
  res.sendStatus(204);
}));

for (const purpose of ['verify', 'reset']) {
  router.post('/' + purpose, limit(15), wrap(async (req, res) => {
    const { code, password, confirmPassword } = req.body;
    if (!/^[a-f0-9]{64}$/.test(clean(code))) return res.status(400).json({ error: 'Invalid link' });
    const changes = {};
    if (purpose === 'reset') {
      if (!validPassword(password) || password !== confirmPassword) {
        return res.status(400).json({ error: 'Use matching passwords of at least 10 characters and at most 72 bytes' });
      }
      changes.passwordHash = await bcrypt.hash(password, 12);
    } else changes.accountVerified = true;
    const user = await User.findOneAndUpdate({
      isActive: true, [purpose + '.digest']: hash(clean(code)), [purpose + '.expiresAt']: { $gt: new Date() }
    }, { $set: changes, $unset: { [purpose]: 1 } });
    if (!user) return res.status(400).json({ error: 'Invalid or expired link' });
    if (purpose === 'reset') await Session.deleteMany({ userId: user.id });
    res.sendStatus(204);
  }));
}

router.use(auth);
router.post('/practice', verified, wrap(async (req, res) => {
  if (!previewEnabled() || req.user.demoOwner) return res.sendStatus(403);
  await createPractice(req.user.id);
  res.sendStatus(204);
}));
router.get('/me', (req, res) => res.json({ user: profile(req.user) }));
router.post('/resend', limit(5), wrap(async (req, res) => {
  if (!req.user.accountVerified) {
    try { await sendLink(req.user, 'verify'); }
    catch (err) {
      if (err.restricted) return res.status(403).json({ error: 'This preview can email only the Resend account owner. Sign out and use that address to register or sign in.' });
      return res.status(503).json({ error: 'Verification email could not be sent. Please try again later.' });
    }
  }
  res.sendStatus(204);
}));
router.patch('/me', wrap(async (req, res) => {
  const data = fields({ ...profile(req.user), ...req.body });
  if (!valid(data)) return res.status(400).json({ error: 'Check your profile fields' });
  const user = await User.findByIdAndUpdate(req.user.id, data, { new: true, runValidators: true });
  res.json({ user: profile(user) });
}));
router.post('/logout-all', wrap(async (req, res) => {
  await Session.deleteMany({ userId: req.user.demoOwner || req.user.id });
  await logout(req, res);
}));
export default router;
