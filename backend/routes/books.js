import express from 'express';
import Book from '../models/Book.js';
import jwt from 'jsonwebtoken';

const router = express.Router();

// Authentication middleware for JWT-protected endpoints
function auth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'No token' });
  const token = header.replace('Bearer ', '');
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// GET /api/books?category=&minPrice=&maxPrice=&condition=&search=&limit=&skip=
// Browsing: ONLY active and for sale books (never shows sold/inactive)
router.get('/', async (req, res) => {
  try {
    const { category, minPrice, maxPrice, condition, search, limit = 12, skip = 0 } = req.query;
    let filter = { isActive: true, forSale: true };
    if (category) filter.category = category;
    if (minPrice || maxPrice) {
      filter.price = {};
      if (minPrice) filter.price.$gte = parseInt(minPrice);
      if (maxPrice) filter.price.$lte = parseInt(maxPrice);
    }
    if (condition) filter.condition = condition;
    if (search) filter.$text = { $search: search };

    const books = await Book.find(filter)
      .populate('ownerId', 'name rating profileImage')
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .sort({ createdAt: -1 });

    const total = await Book.countDocuments(filter);

    res.json({
      books,
      total,
      pages: Math.ceil(total / limit)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books/:id -- single book details
router.get('/:id', async (req, res) => {
  try {
    const book = await Book.findById(req.params.id)
      .populate('ownerId', 'name rating profileImage address phone');
    if (!book) return res.status(404).json({ error: 'Book not found' });
    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books/isbn/:isbn
router.get('/isbn/:isbn', async (req, res) => {
  try {
    const book = await Book.findOne({ isbn: req.params.isbn });
    if (book) return res.json(book);
    res.status(404).json({ error: 'Book not found' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books/user/:userId -- dashboard/my listings (ALL books, even sold)
router.get('/user/:userId', async (req, res) => {
  try {
    const books = await Book.find({ ownerId: req.params.userId });
    res.json({ books });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/books (auth required)
router.post('/', auth, async (req, res) => {
  try {
    const { title, author, isbn, price, condition, category, exchangeAvailable, imageURL } = req.body;
    if (!title || !author || !isbn || !price) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    const validConditions = ['New', 'Like New', 'Good', 'Acceptable'];
    const bookCondition = validConditions.includes(condition) ? condition : 'Good';

    const book = await Book.create({
      title,
      author,
      isbn,
      price: Number(price),
      condition: bookCondition,
      category: category || 'General',
      exchangeAvailable: exchangeAvailable !== false,
      imageURL: imageURL || '',
      ownerId: req.user.sub
    });

    res.status(201).json({ message: 'Book created', book });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/books/:id (auth required, owner only!)
router.patch('/:id', auth, async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    if (String(book.ownerId) !== String(req.user.sub)) {
      return res.status(403).json({ error: 'Only the owner can edit this book.' });
    }
    Object.assign(book, req.body);
    await book.save();
    res.json({ message: 'Book updated', book });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/books/:id (auth required, owner only!)
router.delete('/:id', auth, async (req, res) => {
  try {
    const book = await Book.findById(req.params.id);
    if (!book) return res.status(404).json({ error: 'Book not found' });
    if (String(book.ownerId) !== String(req.user.sub)) {
      return res.status(403).json({ error: 'Only the owner can delete this book.' });
    }
    await Book.findByIdAndDelete(req.params.id);
    res.json({ message: 'Book deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
