import { seedPreview } from './preview.js';
import ListingReport from './models/ListingReport.js';
import { configureHost, serveClient, requireTransactions } from './deployment.js';
import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import { auth, verified, admin, identify } from './session.js';
import dotenv from 'dotenv';

import { configurePhotos } from './photos.js';
import { expireReservations, reservationHours } from './trades.js';
import Offer from './models/ExchangeRequest.js';
import Deal from './models/Transaction.js';
import Review from './models/Review.js';

import authRoutes from './routes/auth.js';
import bookRoutes from './routes/books.js';
import exchangeRoutes from './routes/exchanges.js';
import transactionRoutes from './routes/transactions.js';
import { Conversation, Pair, Report } from './models/Conversation.js';
import Message from './models/ChatMessage.js';
import chatRoutes, { expireChats } from './routes/chat.js';
import reviewRoutes from './routes/reviews.js';
import adminRoutes from './routes/admin.js';

dotenv.config();
configurePhotos();

const app = express();
export const server = http.createServer(app);

const origin = configureHost(app);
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
app.use('/api', (req, res, next) => {
  if (!req.is('multipart/form-data')) req.body ??= {};
  if (Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Expected a JSON object.' });
  }
  next();
});

for (const key of ['MONGODB_URI', 'JWT_SECRET']) {
  if (!process.env[key]?.trim()) throw new Error(`Missing ${key}. Check backend/.env`);
}

// Avoid accepting requests that would sit in Mongoose's connection queue.
let startupStep = 'connect';
try {
  const options = { serverSelectionTimeoutMS: 10000 };
  if (process.env.NODE_ENV === 'production' && process.env.BOOKLINK_DB_NAME) {
    options.dbName = process.env.BOOKLINK_DB_NAME;
  }
  await mongoose.connect(process.env.MONGODB_URI, options);
  startupStep = 'check topology';
  if (process.env.NODE_ENV === 'production') await requireTransactions(mongoose.connection.db);
  startupStep = 'validate reservation duration';
  reservationHours();
  for (const model of [Offer, Deal, Review, Conversation, Pair, Report, ListingReport, Message]) {
    startupStep = 'initialize ' + model.modelName;
    await model.init();
  }
  if (process.env.NODE_ENV === 'production' && process.env.BOOKLINK_DB_NAME === 'booklink_preview') {
    startupStep = 'prepare sample catalog';
    await seedPreview();
  }
  console.log('MongoDB connected');
} catch (error) {
  const reason = /authentication failed|bad auth/i.test(error.message) ? 'authentication failed'
    : /not authorized/i.test(error.message) ? 'permission denied'
    : /index.*conflict/i.test(error.message) ? 'index conflict' : error.name;
  console.error('Database startup failed:', startupStep, reason, Number.isInteger(error.code) ? error.code : '');
  process.exit(1);
}

let sweeping = false;
async function sweep() {
  if (sweeping) return;
  sweeping = true;
  try { await Promise.all([expireReservations(), expireChats()]); }
  catch (err) { console.error('Could not check reservations', err.name); }
  finally { sweeping = false; }
}
await sweep();
setInterval(sweep, 60000).unref();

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

serveClient(app);

app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Request too large' });
  if (err.code === 20) return res.status(503).json({ error: 'Trades and chat require MongoDB replica set mode.' });
  if (err.code === 11000 && err.keyPattern?.targetBookId) return res.status(409).json({ error: 'You already have an active offer for this book.' });
  if (err.name === 'CastError') return res.status(400).json({ error: 'Invalid identifier' });
  if ([400, 403, 404, 409].includes(err.status) && !err.type) return res.status(err.status).json({ error: err.message });
  if (err.code === 11000) return res.status(409).json({ error: 'Already registered' });
  if (err.status === 400 || err.name === 'ValidationError') return res.status(400).json({ error: 'Invalid input' });
  res.status(500).json({ error: 'Request failed' });
});

// No client-controlled broadcasts. Chat delivery requires a consent record.
io.use(async (socket, next) => {
  try {
    const user = await identify({ ...socket.handshake.headers,
      'x-demo-reader': socket.handshake.auth?.demo ? '1' : '0' });
    if (socket.handshake.headers.origin !== origin || !user?.accountVerified) return next(new Error('Unauthorized'));
    socket.data.userId = user.id;
    next();
  } catch { next(new Error('Unauthorized')); }
});

app.set('io', io);
io.on('connection', socket => socket.join('user:' + socket.data.userId));

const PORT = process.env.PORT || 4000;
server.listen(PORT, process.env.HOST, () => {
  console.log(`API listening on port ${server.address().port}`);
});
