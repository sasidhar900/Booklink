import ListingReport from '../models/ListingReport.js';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { metadata } from '../isbn.js';
import Book from '../models/Book.js';
import User from '../models/User.js';
import { auth, verified, self, identify, wrap, visibleScope } from '../session.js';
import { multipart, storePhoto, removePhotos, localPath } from '../photos.js';

const router = express.Router();
const publicBooks = { isActive: true, forSale: true };
const seller = 'name rating totalReviews profileImage address.city';
const number = (value, fallback, max) => Math.min(max, Math.max(0, parseInt(value, 10) || fallback));
const literal = value => new RegExp(value.slice(0, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

router.get('/', wrap(async (req, res) => {
  const q = req.query;
  const user = await identify(req.headers);
  const filter = { ...publicBooks, practice: visibleScope(user) };
  for (const key of ['category', 'condition', 'mode']) {
    if (typeof q[key] === 'string' && q[key]) filter[key] = q[key];
  }
  if (q.exchange === 'true') filter.exchangeAvailable = true;
  if (q.saved === 'true' || q.matches === 'true') {
    if (!user) return res.sendStatus(401);
    filter._id = { $in: user.wishlist };
    if (q.matches === 'true') {
      const mine = await Book.distinct('_id', { ...publicBooks, ownerId: user.id, exchangeAvailable: true });
      const partners = await User.distinct('_id', { isActive: true, _id: { $ne: user._id }, wishlist: { $in: mine } });
      filter.ownerId = { $in: partners };
      filter.exchangeAvailable = true;
    }
  }
  if (typeof q.city === 'string' && q.city.trim()) filter.city = literal(q.city.trim());
  if (typeof q.search === 'string' && q.search.trim()) {
    const term = literal(q.search.trim());
    filter.$or = [{ title: term }, { author: term }, { isbn: literal(q.search.replace(/[-\s]/g, '') || q.search) }];
  }
  for (const [key, op] of [['minPrice', '$gte'], ['maxPrice', '$lte']]) {
    if (q[key]) {
      if (!Number.isFinite(Number(q[key])) || Number(q[key]) < 0) return res.sendStatus(400);
      filter.price = { ...filter.price, [op]: Number(q[key]) };
    }
  }
  const limit = Math.max(1, number(q.limit, 12, 48));
  const sort = q.sort === 'low' ? { price: 1 } : q.sort === 'high' ? { price: -1 } : { createdAt: -1 };
  const [books, total] = await Promise.all([
    Book.find(filter).populate('ownerId', seller).sort({ ...sort, _id: -1 }).skip(number(q.skip, 0, 100000)).limit(limit),
    Book.countDocuments(filter)
  ]);
  res.json({ books, total, pages: Math.ceil(total / limit) });
}));

// Return only reciprocal pairs, never another reader's full wishlist.
router.get('/library', auth, wrap(async (req, res) => {
  const fields = 'practice title author city price mode imageURL ownerId exchangeAvailable condition';
  const [wishlist, mine] = await Promise.all([
    Book.find({ ...publicBooks, practice: visibleScope(req.user), _id: { $in: req.user.wishlist } }).select(fields).lean(),
    Book.find({ ...publicBooks, ownerId: req.user.id, exchangeAvailable: true }).select(fields).lean()
  ]);
  const owned = new Map(mine.map(book => [String(book._id), book]));
  const partners = await User.find({
    _id: { $in: wishlist.map(b => b.ownerId), $ne: req.user._id }, isActive: true,
    wishlist: { $in: mine.map(b => b._id) }
  }).select('wishlist name').lean();
  const byOwner = new Map(partners.map(p => [String(p._id), p]));
  const matches = [];
  for (const wanted of wishlist) {
    const partner = byOwner.get(String(wanted.ownerId));
    if (!partner || !wanted.exchangeAvailable) continue;
    for (const id of partner.wishlist) {
      const offered = owned.get(String(id));
      if (!offered || String(offered.practice) !== String(wanted.practice)) continue;
      const sameCity = Boolean(wanted.city && wanted.city.trim().toLowerCase() === offered.city?.trim().toLowerCase());
      const difference = wanted.price && offered.price ? Math.abs(wanted.price - offered.price) : null;
      matches.push({ _id: wanted._id + ':' + offered._id, wanted, offered, name: partner.name, sameCity, difference });
    }
  }
  matches.sort((a, b) => Number(b.sameCity) - Number(a.sameCity) ||
    (a.difference ?? Infinity) - (b.difference ?? Infinity) || a._id.localeCompare(b._id));
  const available = new Set(wishlist.map(b => String(b._id)));
  res.json({ wishlist: [...wishlist, ...req.user.wishlist.filter(id => !available.has(String(id))).map(_id => ({ _id, unavailable: true }))], matches });
}));

router.post('/:id/report', auth, verified, rateLimit({ windowMs: 60000, limit: 5, keyGenerator: req => req.user.id }), wrap(async (req, res) => {
  const reason = req.body?.reason;
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 500) return res.sendStatus(400);
  const book = await Book.findOne({ _id: req.params.id, ...publicBooks, practice: visibleScope(req.user), sample: { $ne: true } });
  if (!book) return res.sendStatus(404);
  if (String(book.ownerId) === req.user.id) return res.sendStatus(403);
  await ListingReport.updateOne({ reporter: req.user._id, book: book._id }, {
    reason: reason.trim(), title: book.title, reported: book.ownerId,
    $unset: { resolution: 1, resolvedBy: 1, resolvedAt: 1 }
  }, { upsert: true });
  res.sendStatus(204);
}));

router.get('/metadata/:isbn', auth, verified, rateLimit({ windowMs: 60000, limit: 15 }), wrap(async (req, res) => {
  const details = await metadata(req.params.isbn);
  if (!details) return res.sendStatus(404);
  res.json(details);
}));

router.get('/user/:userId', auth, self, wrap(async (req, res) => {
  res.json({ books: await Book.find({ ownerId: req.user.id }).sort({ updatedAt: -1 }) });
}));

router.get('/isbn/:isbn', wrap(async (req, res) => {
  const book = await Book.findOne({ ...publicBooks, practice: visibleScope(await identify(req.headers)), isbn: req.params.isbn });
  if (!book) return res.sendStatus(404);
  res.json(book);
}));

async function visible(req, book) {
  if (!book) return false;
  const viewer = await identify(req.headers);
  if (book.practice && String(book.practice) !== String(viewer?.demoOwner || viewer?._id)) return false;
  if (!book.practice && viewer?.demoOwner) return false;
  if (book.isActive && book.forSale) return true;
  return viewer?.id === String(book.ownerId);
}

router.get('/photos/:key', wrap(async (req, res) => {
  if (!/^[a-f0-9-]{36}$/.test(req.params.key)) return res.sendStatus(404);
  const book = await Book.findOne({ 'photos.key': req.params.key });
  if (!await visible(req, book)) return res.sendStatus(404);
  res.set('Cache-Control', 'private, no-store').sendFile(localPath(req.params.key));
}));

router.get('/:id', wrap(async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!await visible(req, book)) return res.sendStatus(404);
  res.json(await book.populate('ownerId', seller));
}));

router.put('/:id/save', auth, wrap(async (req, res) => {
  if (typeof req.body?.saved !== "boolean") return res.sendStatus(400);
  if (req.body.saved && !await Book.exists({ ...publicBooks, practice: visibleScope(req.user), sample: { $ne: true }, _id: req.params.id })) return res.sendStatus(404);
  const op = req.body.saved ? '$addToSet' : '$pull';
  const user = await User.findByIdAndUpdate(req.user.id, { [op]: { wishlist: req.params.id } }, { new: true });
  res.json({ wishlist: user.wishlist });
}));

const editable = [
  'title', 'author', 'isbn', 'description', 'condition', 'category', 'edition', 'publisher', 'year',
  'language', 'binding', 'city', 'college', 'locality', 'defects', 'damageNotes', 'price', 'originalPrice',
  'mode', 'negotiable', 'preferred', 'acceptCash', 'alternatives', 'status'
];
function check(ok, message) {
  if (!ok) throw Object.assign(Error(message), { status: 400 });
}
function applyFields(book, data, count) {
  for (const key of editable) if (Object.hasOwn(data, key)) book.set(key, data[key]);
  check(['Draft', 'Paused', 'Published'].includes(book.status) && Array.isArray(book.defects), 'Choose a valid listing status and condition.');
  book.isActive = book.status === 'Published';
  book.exchangeAvailable = book.mode !== 'Sell only';
  if (book.mode === 'Exchange only') book.price = null;
  book.isbn = (book.isbn || '').replace(/[\s-]/g, '').toUpperCase();
  check(book.title, 'Give the listing a title.');
  if (!book.isActive) return;
  check(!book.price || Number(book.price.toFixed(2)) === book.price, 'Use at most two decimal places.');
  if (!book.defects.length) book.damageNotes = '';
  check(book.author && book.city && book.category && book.condition && book.mode, 'Add an author, city, category, condition and listing preference.');
  check(!book.isbn || /^(\d{9}[\dX]|\d{13})$/.test(book.isbn), 'Enter a 10 or 13 character ISBN or leave it blank.');
  check(book.mode === 'Exchange only' || book.price > 0, 'Enter a positive selling price.');
  check(count >= 2, 'Add a cover and an interior photo.');
  if (book.defects?.length) {
    check(book.condition !== 'New' && count >= 3 && book.damageNotes?.trim(), 'Select a used grade, describe the damage and add a close-up.');
  }
}

async function saveListing(req, res) {
  const created = !req.params.id;
  const book = created ? new Book({ practice: req.user.demoOwner, ownerId: req.user.id, city: req.user.address?.city }) : await Book.findById(req.params.id);
  if (!book) return res.sendStatus(404);
  if (String(book.ownerId) !== req.user.id) return res.sendStatus(403);
  if (!book.forSale) return res.status(409).json({ error: 'This listing is no longer available.' });
  const files = req.files || [];
  let data = req.body;
  if (req.files) {
    try { data = JSON.parse(data.listing); }
    catch { return res.status(400).json({ error: 'Invalid listing' }); }
  }
  check(data && typeof data === 'object', 'Invalid listing');
  const old = [...book.photos];
  const order = data.order ?? old.map(p => p.key);
  check(Array.isArray(order) && order.length <= 6 && new Set(order).size === order.length, 'Use up to six distinct photos.');
  const plan = order.map(ref => {
    if (Number.isInteger(ref) && files[ref]) return files[ref];
    check(typeof ref === 'string', 'Unknown photo');
    const existing = old.find(p => p.key === ref);
    check(existing, 'Unknown photo');
    return existing;
  });
  applyFields(book, data, order.length);
  await book.validate();
  const added = [];
  try {
    const photos = [];
    for (const item of plan) {
      if (item.key) photos.push(item);
      else {
        const photo = await storePhoto(item);
        added.push(photo);
        photos.push(photo);
      }
    }
    book.photos = photos;
    book.imageURL = photos[0]?.url || '';
    if (!created) book.$where = { forSale: true };
    await book.save();
  } catch (err) {
    await removePhotos(added);
    throw err;
  }
  await removePhotos(old.filter(p => !order.includes(p.key)));
  res.status(created ? 201 : 200).json({ book });
}
const write = [auth, verified, rateLimit({ windowMs: 60000, limit: 30 }), multipart, wrap(saveListing)];
router.post('/', ...write);
router.patch('/:id', ...write);
router.delete('/:id', auth, verified, wrap(async (req, res) => {
  const book = await Book.findOneAndDelete({ _id: req.params.id, ownerId: req.user.id, forSale: true });
  if (!book) return res.sendStatus(403);
  await removePhotos(book.photos);
  res.sendStatus(204);
}));
router.use((err, req, res, next) => {
  if (err.name === 'MulterError') return res.status(400).json({ error: 'Use up to six photos of at most 6 MB each.' });
  if (err.name === 'VersionError') return res.status(409).json({ error: 'Listing changed. Reload before saving.' });
  if (err.status === 400 || err.name === 'ValidationError') return res.status(400).json({ error: err.message });
  if (err.name === 'CastError') return res.sendStatus(400);
  next(err);
});
export default router;
