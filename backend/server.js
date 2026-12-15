import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import { auth, verified, admin, identify } from './session.js';
import dotenv from 'dotenv';

import { configurePhotos } from './photos.js';
import authRoutes from './routes/auth.js';
import bookRoutes from './routes/books.js';
import exchangeRoutes from './routes/exchanges.js';
import transactionRoutes from './routes/transactions.js';
import chatRoutes from './routes/chat.js';
import reviewRoutes from './routes/reviews.js';
import adminRoutes from './routes/admin.js';

dotenv.config();
configurePhotos();

const app = express();
const server = http.createServer(app);

const origin = process.env.FRONTEND_URL || 'http://localhost:5173';
if (process.env.NODE_ENV === 'production' && (!process.env.SMTP_URL || !process.env.MAIL_FROM || !process.env.FRONTEND_URL)) {
  throw new Error('Configure SMTP_URL, MAIL_FROM and FRONTEND_URL in production');
}
const io = new Server(server, {
  cors: {
    origin, credentials: true,
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(cors({ origin, credentials: true }));
app.use((req, res, next) => {
  if (req.headers.origin && req.headers.origin !== origin) return res.sendStatus(403);
  next();
});
app.use(express.json({ limit: '64kb' }));

for (const key of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[key]?.trim()) throw new Error(`Missing ${key}. Check backend/.env`);
}

// Avoid accepting requests that would sit in Mongoose's connection queue.
try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
  console.log('MongoDB connected');
} catch (error) {
  console.error('MongoDB connection failed. Check MONGODB_URI and database availability.', error.name);
  process.exit(1);
}

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/exchanges', auth, exchangeRoutes);
app.use('/api/transactions', auth, transactionRoutes);
app.use('/api/chats', auth, verified, chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', auth, verified, admin, adminRoutes);

app.get('/api/health', (req, res) => {
  const ready = mongoose.connection.readyState === 1;
  res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
});

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ error: 'Already registered' });
  if (err.status === 400 || err.name === 'ValidationError') return res.status(400).json({ error: 'Invalid input' });
  res.status(500).json({ error: 'Request failed' });
});

// No client-controlled broadcasts. Chat delivery requires a consent record.
io.use(async (socket, next) => {
  try {
    const user = await identify(socket.handshake.headers);
    if (socket.handshake.headers.origin !== origin || !user?.accountVerified) return next(new Error('Unauthorized'));
    socket.data.userId = user.id;
    next();
  } catch { next(new Error('Unauthorized')); }
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, process.env.HOST, () => {
  console.log(`API listening on port ${server.address().port}`);
});
