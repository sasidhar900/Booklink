import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';

import authRoutes from './routes/auth.js';
import bookRoutes from './routes/books.js';
import exchangeRoutes from './routes/exchanges.js';
import transactionRoutes from './routes/transactions.js';
import chatRoutes from './routes/chat.js';
import reviewRoutes from './routes/reviews.js';
import adminRoutes from './routes/admin.js';

dotenv.config();

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:5173',
    methods: ['GET', 'POST']
  }
});

// Middleware
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));
app.use(cors());

// Database Connection
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✓ MongoDB Connected'))
  .catch(err => console.error('✗ MongoDB Error:', err));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/books', bookRoutes);
app.use('/api/exchanges', exchangeRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/chats', chatRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/admin', adminRoutes);

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Socket.io Events
io.on('connection', (socket) => {
  console.log(`User connected: ${socket.id}`);

  socket.on('join', ({ exchangeId }) => {
    socket.join(`exchange:${exchangeId}`);
    console.log(`Joined room: exchange:${exchangeId}`);
  });

  socket.on('message:new', async (payload) => {
    const room = `exchange:${payload.exchangeRequestId}`;
    io.to(room).emit('message:new', payload);
  });

  socket.on('typing', ({ exchangeId, isTyping }) => {
    io.to(`exchange:${exchangeId}`).emit('user:typing', { isTyping });
  });

  socket.on('status:update', ({ exchangeId, status }) => {
    io.to(`exchange:${exchangeId}`).emit('exchange:statusUpdated', { status });
  });

  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 API Server on http://localhost:${PORT}`);
});
