import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { randomBytes, createHash } from 'node:crypto';
import User from './models/User.js';

export const Session = mongoose.model('Session', new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  digest: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, expires: 0 }
}, { timestamps: true }));

export const secret = () => randomBytes(32).toString('hex');
export const hash = value => createHash('sha256').update(value).digest('hex');
const cookie = (headers, name) => headers.cookie?.split(/; */)
  .find(item => item.startsWith(name + '='))?.slice(name.length + 1);
const options = path => ({ path, httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' });
const lifetime = 7 * 86400000;

function issue(res, session, token) {
  const access = jwt.sign({ sid: session.id, sub: String(session.userId) }, process.env.JWT_SECRET, { expiresIn: '15m' });
  res.cookie('access', access, { ...options('/'), maxAge: 900000 });
  res.cookie('refresh', token, { ...options('/api/auth'), expires: session.expiresAt });
}

const refreshFilter = req => ({ digest: hash(cookie(req.headers, 'refresh') || ''), expiresAt: { $gt: new Date() } });

export async function start(req, res, user) {
  await Session.deleteOne(refreshFilter(req));
  const token = secret();
  const session = await Session.create({ userId: user.id, digest: hash(token), expiresAt: Date.now() + lifetime });
  issue(res, session, token);
}

export async function refresh(req, res) {
  const token = secret();
  const session = await Session.findOneAndUpdate(refreshFilter(req), { digest: hash(token) }, { new: true });
  if (!session || !await User.exists({ _id: session.userId, isActive: true })) {
    return res.status(401).json({ error: 'Sign in again' });
  }
  issue(res, session, token);
  res.sendStatus(204);
}

export async function logout(req, res) {
  const filters = [refreshFilter(req)];
  try {
    const claims = jwt.verify(cookie(req.headers, 'access'), process.env.JWT_SECRET, { algorithms: ['HS256'] });
    if (claims.sid) filters.push({ _id: claims.sid, userId: claims.sub });
  } catch {
    // An expired access cookie must not prevent revoking the refresh session.
  }
  await Session.deleteMany({ $or: filters });
  res.clearCookie('access', options('/'));
  res.clearCookie('refresh', options('/api/auth'));
  res.sendStatus(204);
}

export async function identify(headers) {
  let claims;
  try {
    claims = jwt.verify(cookie(headers, 'access'), process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch { return null; }
  if (!claims.sid || !await Session.exists({
    _id: claims.sid, userId: claims.sub, expiresAt: { $gt: new Date() }
  })) return null;
  const owner = await User.findOne({ _id: claims.sub, isActive: true });
  if (headers['x-demo-reader'] !== '1') return owner;
  if (!owner?.accountVerified || !owner.demoReader || !previewEnabled()) return null;
  return User.findOne({ _id: owner.demoReader, demoOwner: owner._id, role: 'user', isActive: true });
}

export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const auth = wrap(async (req, res, next) => {
  req.user = await identify(req.headers);
  if (!req.user) return res.status(401).json({ error: 'Sign in required' });
  next();
});
export const verified = (req, res, next) => req.user.accountVerified
  ? next() : res.status(403).json({ error: 'Verify your email first' });
export const admin = (req, res, next) => req.user.role === 'admin' && req.user.adminApproved
  ? next() : res.status(403).json({ error: 'Administrator access required' });
export const self = (req, res, next) => req.user.id === req.params.userId
  ? next() : res.status(403).json({ error: 'Private account' });

export const previewEnabled = () => process.env.BOOKLINK_DB_NAME === 'booklink_preview' && User.db.name === 'booklink_preview';
export const scope = user => user?.demoOwner || user?._id || null;
export const visibleScope = user => user?.demoOwner ? user.demoOwner : { $in: [null, scope(user)] };
