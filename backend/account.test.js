import { createRequire } from 'node:module';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { Conversation } from './models/Conversation.js';
import { expireChats } from './routes/chat.js';
import Deal from './models/Transaction.js';
import Book from './models/Book.js';
import { expireReservations } from './trades.js';
import User from './models/User.js';

test('account lifecycle and marketplace permissions', { timeout: 120000 }, async t => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uploads = await mkdtemp(join(tmpdir(), 'booklink-'));
  const uri = db.getUri('accounts_test');
  const server = spawn(process.execPath, ['server.js'], { env: {
     ...process.env, UPLOAD_DIR: uploads, CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: '', MONGODB_URI: uri, PORT: '0', HOST: '127.0.0.1', NODE_ENV: 'test',
    JWT_SECRET: randomUUID(), RESEND_API_KEY: '', SMTP_URL: '', FRONTEND_URL: 'http://localhost:5173'
  }, stdio: ['ignore', 'pipe', 'inherit'] });
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, 'exit');
    }
    await mongoose.disconnect();
    await db.stop();
    await rm(uploads, { recursive: true, force: true });
  });
  let log = '';
  const port = await new Promise((resolve, reject) => {
    server.on('exit', () => reject(Error('Server stopped')));
    server.stdout.on('data', data => {
      log += data;
      const match = log.match(/listening on port (\d+)/);
      if (match) resolve(match[1]);
    });
  });
  await mongoose.connect(uri);
  const code = purpose => log.split('/' + purpose + '#').at(-1).slice(0, 64);
  function client(jar = {}) {
    async function request(path, expected, body, method = body ? 'POST' : 'GET') {
      const res = await fetch('http://127.0.0.1:' + port + '/api/' + path, {
        method, headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), Cookie: Object.entries(jar).map(pair => pair.join('=')).join('; ') },
        body: body instanceof FormData ? body : JSON.stringify(body)
      });
      const text = await res.text();
      if (expected === null) return res.status;
      assert.equal(res.status, expected, method + ' ' + path + ' returned ' + res.status);
      for (const item of res.headers.getSetCookie()) {
        assert.match(item, /HttpOnly/);
        const [key, value] = item.split(';')[0].split('=');
        jar[key] = value;
      }
      return text.startsWith('{') ? JSON.parse(text) : text;
    }
    request.cookies = () => Object.entries(jar).map(pair => pair.join('=')).join('; ');
    request.copy = () => client({ ...jar });
    return request;
  }
  const guest = client(), a = client(), b = client(), c = client();
  const password = 'fictional-password';
  const data = { name: 'Reader', city: 'Delhi', email: ' A@Example.com ', password, confirmPassword: password };
  const listing = { title: 'Books', author: 'Reader', price: 120, category: 'Fiction', description: 'Clean' };
  async function withPhotos(fields, count = 2, invalid = false) {
    const form = new FormData();
    const order = [];
    for (let i = 0; i < count; i++) {
      const bytes = await sharp({ create: { width: 150, height: 200, channels: 3, background: { r: 20, g: 60 * i, b: 50 } } }).png().toBuffer();
      form.append('photos', new Blob([invalid ? 'invalid' : bytes], { type: 'image/png' }), 'test.png');
      order.push(i);
    }
    form.append('listing', JSON.stringify({ ...fields, order }));
    return form;
  }
  let owner, buyer, book, offer;
  await t.test('public roles, normalization, verification and profile', async () => {
    await guest('books', 200);
    await guest('admin/users', 401);
    await guest('auth/register', 400, { ...data, role: 'admin' });
    await guest('auth/register', 400, { ...data, confirmPassword: 'different' });
    owner = (await a('auth/register', 201, data)).user;
    assert.equal(owner.email, 'a@example.com');
    assert.equal(owner.role, 'user');
    await a('books', 403, listing);
    await a('auth/verify', 204, { code: code('verify') });
    await a('auth/verify', 400, { code: code('verify') });
    await guest('auth/register', 409, { ...data, email: owner.email });
    await a('auth/me', 200, { city: 'Mumbai', role: 'admin' }, 'PATCH');
    assert.equal((await a('auth/me', 200)).user.city, 'Mumbai');
    await a('admin/users', 403);
  });
  await t.test('listing ownership and participant restrictions', async () => {
    buyer = (await b('auth/register', 201, { ...data, email: 'b@example.com' })).user;
    await b('auth/verify', 204, { code: code('verify') });
    await c('auth/register', 201, { ...data, email: 'c@example.com' });
    await c('auth/verify', 204, { code: code('verify') });
    book = (await a('books', 201, await withPhotos(listing))).book;
    assert.equal(book.description, listing.description);
    await b('books/' + book._id, 403, { price: 50 }, 'PATCH');
    const changed = await a('books/' + book._id, 200, { ownerId: buyer.id, price: 70 }, 'PATCH');
    assert.equal(changed.book.ownerId, owner.id);
    const request = { targetBookId: book._id, requesterId: owner.id, extraAmount: 70 };
    await a('exchanges', 400, request);
    await b('exchanges', 403, { ...request, offeredBookId: book._id });
    offer = (await b('exchanges', 201, request)).exchange;
    assert.equal(offer.requesterId._id, buyer.id);
    await c('exchanges/' + offer._id, 403);
    await b('exchanges/' + offer._id + '/accept', 403, {});
    await a('chats/' + offer._id, 403);
    await a('exchanges/' + offer._id + '/counter', 400, { revision: 1, extraAmount: 55 });
    await a('exchanges/' + offer._id + '/decline', 200, { revision: 1 });
    await a('transactions/checkout/' + book._id, 400, {});
    await b('transactions/checkout/' + book._id, 400, { amount: 1 });
    assert.equal(await Deal.countDocuments(), 0);
  });
  await t.test('chat consent, live notifications, private history, receipts and blocking', async () => {
    const { io } = createRequire(new URL('../frontend/package.json', import.meta.url))('socket.io-client');
    const socket = io('http://127.0.0.1:' + port, { transports: ['websocket'], reconnection: false,
      extraHeaders: { Origin: 'http://localhost:5173', Cookie: a.cookies() } });
    try {
      const signal = () => once(socket, 'chat:update', { signal: AbortSignal.timeout(4000) });
      await once(socket, 'connect', { signal: AbortSignal.timeout(4000) });
      const request = { book: book._id, reason: 'Book condition', intro: 'Any notes?' };
      await a('chats', 403, request);
      await b('chats', 400, { ...request, intro: 'x'.repeat(161) });
      const notification = signal();
      const path = 'chats/' + (await b('chats', 201, request)).id;
      assert.deepEqual(await notification, []);
      await b('chats', 409, request);
      await b(path + '/decision', 403, { action: 'accept' });
      await a(path, 403);
      await b(path + '/messages', 403, { message: 'hello' });
      await a(path + '/decision', 204, { action: 'accept' });
      await a(path + '/decision', 409, { action: 'decline' });
      await c(path, 403);
      await c(path + '/messages', 403, { message: 'hello' });
      await b(path + '/typing', 204, {});
      assert.ok((await a(path, 200)).typingUntil);
      const delivery = signal();
      await b(path + '/messages', 201, { message: 'hello', receiverId: buyer.id });
      await delivery;
      assert.equal((await a('chats', 200)).threads[0].unread, 1);
      const [msg] = (await a(path, 200)).messages;
      assert.equal(msg.receiverId, owner.id);
      assert.equal(msg.message, 'hello');
      await a(path + '/read', 204, { through: msg.sequence });
      assert.equal((await b(path, 200)).messages[0].isRead, true);
      await a(path + '/report', 204, { reason: 'Test' });
      await a(path + '/decision', 204, { action: 'block' });
      await b(path + '/messages', 403, { message: 'again' });
      await b(path, 403);
      await b('chats', 403, request);
      const declined = (await c('chats', 201, request)).id;
      await a('chats/' + declined + '/decision', 204, { action: 'decline' });
      await c('chats/' + declined, 403);
      const second = (await a('books', 201, await withPhotos({ ...listing, title: 'Second' }))).book;
      await b('chats', 403, { ...request, book: second._id });
      const expired = (await c('chats', 201, { ...request, book: second._id })).id;
      await Conversation.updateOne({ _id: expired }, { expires: new Date(0) });
      await a('chats/' + expired + '/decision', 409, { action: 'accept' });
      await expireChats();
      assert.equal((await Conversation.findById(expired)).status, 'expired');
      await Book.deleteOne({ _id: second._id });
    } finally { socket.close(); }
  });
  await t.test('photos, damage disclosure, private drafts, search and saved books', async () => {
    await a('books', 400, listing);
    await a('books', 400, await withPhotos(listing, 2, true));
    const damaged = { ...listing, defects: ['Torn pages'], damageNotes: 'Small tear' };
    await a('books', 400, await withPhotos(damaged));
    const draft = (await a('books', 201, { title: 'Draft', status: 'Draft' })).book;
    const path = 'books/' + draft._id;
    await guest(path, 404);
    await b(path, 404);
    await a(path, 200);
    const published = (await a(path, 200, await withPhotos({ ...damaged, status: 'Published', author: 'Riya', mode: 'Exchange only' }, 3), 'PATCH')).book;
    assert.equal((await guest('books?search=riya&exchange=true&city=Mumbai', 200)).total, 1);
    await guest(published.imageURL.slice(1), 200);
    await b('transactions/checkout/' + draft._id, 400, {});
    await b('exchanges', 400, { targetBookId: draft._id, extraAmount: 200 });
    const filtered = await guest('books?category=Fiction&condition=Good&minPrice=40&maxPrice=100&sort=low&limit=1', 200);
    assert.equal(filtered.books[0]._id, book._id);
    assert.equal(filtered.total, 1);
    await b(path + '/save', 200, { saved: true }, 'PUT');
    assert.equal((await b('books?saved=true', 200)).total, 1);
    const other = (await b('books', 201, await withPhotos(listing))).book;
    await a('books/' + other._id + '/save', 200, { saved: true }, 'PUT');
    assert.equal((await b('books?matches=true', 200)).total, 1);
    const order = published.photos.map(p => p.key).reverse();
    const paused = (await a(path, 200, { order, status: 'Paused' }, 'PATCH')).book;
    assert.equal(paused.photos[0].key, order[0]);
    await guest(path, 404);
    await guest(published.imageURL.slice(1), 404);
    assert.equal((await b('books?matches=true', 200)).total, 0);
    await b(path, 403, undefined, 'DELETE');
    await a(path, 204, undefined, 'DELETE');
  });
  await t.test('private wishlist, ranked reciprocal pairs and admin report triage', async () => {
    await guest('books/library', 401);
    const mine = await Book.create({ ...listing, ownerId: buyer.id, city: 'Delhi' });
    const targets = await Book.create([['Goa', 120], ['Delhi', 180], ['Delhi', 125]].map(([city, price]) =>
      ({ ...listing, ownerId: owner.id, city, price })));
    const target = targets[2];
    const path = 'books/' + target.id;
    for (const t of targets) await b('books/' + t.id + '/save', 200, { saved: true }, 'PUT');
    await a('books/' + mine.id + '/save', 200, { saved: true }, 'PUT');
    const library = await b('books/library', 200);
    assert.deepEqual(library.matches.filter(m => m.offered._id === mine.id).map(m => m.wanted._id),
      [target.id, targets[1].id, targets[0].id]);
    assert.equal((await c('books/library', 200)).matches.length, 0);
    await a(path + '/report', 403, { reason: 'own' });
    await b(path + '/report', 400, { reason: ' ' });
    await b(path + '/report', 204, { reason: 'Misleading description' });
    await b(path + '/report', 204, { reason: 'Wrong edition' });
    await b('admin/reports', 403);
    const moderator = await User.findOne({ email: 'c@example.com' });
    await User.updateOne({ _id: moderator._id }, { role: 'admin', adminApproved: true });
    try {
      const { reports } = await c('admin/reports', 200);
      assert.equal(reports.filter(r => r.book === target.id).length, 1);
      const chat = reports.find(r => r.kind === 'chat');
      assert.ok(chat);
      await c('admin/reports/chat/' + chat._id, 204, { resolution: 'reviewed' }, 'PATCH');
      const route = 'admin/reports/listing/' + reports.find(r => r.book === target.id)._id;
      await b(route, 403, { resolution: 'paused' }, 'PATCH');
      await c(route, 204, { resolution: 'paused' }, 'PATCH');
      await c(route, 409, { resolution: 'dismissed' }, 'PATCH');
      await guest(path, 404);
      assert.equal((await c('admin/reports?closed=true', 200)).reports.length, 2);
      const after = await b('books/library', 200);
      assert.deepEqual(after.wishlist.find(row => row._id === target.id), { _id: target.id, unavailable: true });
      assert.ok(!after.matches.some(m => m.wanted._id === target.id));
      await b(path + '/save', 200, { saved: false }, 'PUT');
      assert.ok(!(await b('books/library', 200)).wishlist.some(row => row._id === target.id));
    } finally {
      await User.updateOne({ _id: moderator._id }, { role: 'user', adminApproved: false });
    }
  });
  await t.test('cash direction, stale replies, atomic swap and protected confirmations', async () => {
    const second = (await b('books', 201, await withPhotos(listing))).book;
    const data = { targetBookId: book._id, offeredBookId: second._id, extraAmount: 15, payer: 'seller' };
    const offer = (await b('exchanges', 201, data)).exchange;
    assert.equal(offer.payerId, owner.id);
    await b('exchanges', 409, data);
    const path = 'exchanges/' + offer._id;
    await a(path + '/counter', 200, { revision: 1, extraAmount: 5, payer: 'requester' });
    await a(path + '/accept', 403, { revision: 2 });
    await b(path + '/accept', 409, { revision: 1 });
    const rival = (await c('transactions/checkout/' + second._id, 201, {})).exchange;
    const { transaction: deal, exchange } = await b(path + '/accept', 200, { revision: 2 });
    assert.equal(exchange.history.length, 2);
    assert.equal(deal.payerId, buyer.id);
    assert.equal(deal.receiverId, owner.id);
    assert.equal(deal.amount, 5);
    assert.equal((await c('exchanges/' + rival._id, 200)).status, 'finalized');
    assert.equal(await Book.countDocuments({ reservationId: deal._id, forSale: false }), 2);
    await guest('books/' + book._id, 404);
    await a('books/' + book._id, 409, { price: 1 }, 'PATCH');
    const tx = 'transactions/' + deal._id;
    await c(tx, 404);
    await c(tx + '/confirm', 403, {});
    await b(tx + '/confirm', 200, {});
    await b(tx + '/confirm', 200, {});
    await a(tx + '/cancel', 409, {});
    await b('reviews', 403, { transactionId: deal._id, rating: 4 });
    assert.equal((await a(tx + '/confirm', 200, {})).transaction.deliveryStatus, 'complete');
    assert.equal(await Book.countDocuments({ status: 'Completed', forSale: false }), 2);
    await c('reviews', 403, { transactionId: deal._id, rating: 5 });
    await b('reviews', 400, { transactionId: deal._id, rating: 4.5 });
    await b('reviews', 201, { transactionId: deal._id, rating: 4, comment: 'Helpful' });
    const [review] = JSON.parse(await guest('reviews/' + owner.id, 200));
    assert.equal(review.comment, 'Helpful');
    assert.equal(review.transactionId, undefined);
    assert.equal((await User.findById(owner.id)).rating, 4);
    await b('reviews', 409, { transactionId: deal._id, rating: 4 });
  });
  await t.test('competing buyers and duplicate acceptance retries', async () => {
    const target = (await a('books', 201, await withPhotos({ ...listing, negotiable: true }))).book;
    const checkout = 'transactions/checkout/' + target._id;
    const first = (await b(checkout, 201, { amount: 80 })).exchange;
    const other = (await c(checkout, 201, {})).exchange;
    const accept = offer => a('exchanges/' + offer._id + '/accept', null, { revision: 1 });
    const results = await Promise.all([accept(first), accept(other)]);
    assert.deepEqual([...results].sort(), [200, 409]);
    const winner = [first, other][results.indexOf(200)];
    assert.deepEqual(await Promise.all([accept(winner), accept(winner)]), [200, 200]);
    assert.equal(await Deal.countDocuments({ bookId: target._id }), 1);
    const deal = await Deal.findOne({ bookId: target._id });
    await a('transactions/' + deal.id + '/cancel', 200, {});
    await guest('books/' + target._id, 200);
  });
  await t.test('failed second claim rolls back, cancellation and timeout release both books', async () => {
    const target = (await a('books', 201, await withPhotos(listing))).book;
    const offered = (await b('books', 201, await withPhotos(listing))).book;
    const swap = async () => (await b('exchanges', 201, { targetBookId: target._id, offeredBookId: offered._id })).exchange;
    const stale = await swap();
    await b('books/' + offered._id, 200, { price: 130 }, 'PATCH');
    await a('exchanges/' + stale._id + '/accept', 409, { revision: 1 });
    assert.equal(await Deal.countDocuments({ bookId: target._id }), 0);
    await guest('books/' + target._id, 200);
    await b('exchanges/' + stale._id + '/withdraw', 200, { revision: 1 });
    for (const outcome of ['cancelled', 'expired', 'disputed']) {
      const offer = await swap();
      const deal = (await a('exchanges/' + offer._id + '/accept', 200, { revision: 1 })).transaction;
      const tx = 'transactions/' + deal._id;
      if (outcome === 'cancelled') await b(tx + '/cancel', 200, {});
      else {
        if (outcome === 'disputed') await a(tx + '/confirm', 200, {});
        await Deal.updateOne({ _id: deal._id }, { expiresAt: new Date(0) });
        await expireReservations();
      }
      assert.equal((await Deal.findById(deal._id)).deliveryStatus, outcome);
      assert.equal(await Book.countDocuments({ _id: { $in: [target._id, offered._id] }, forSale: true }), outcome === 'disputed' ? 0 : 2);
    }
  });
  await t.test('rotation, revocation, reset and suspension', async () => {
    const old = a.copy();
    await a('auth/refresh', 204, {});
    await old('auth/refresh', 401, {});
    await a('auth/logout', 204, {});
    await old('auth/me', 401);
    await a('auth/login', 200, data);
    await guest('auth/forgot', 204, data);
    const reset = { code: code('reset'), password: 'another-password', confirmPassword: 'another-password' };
    await guest('auth/reset', 204, reset);
    await guest('auth/reset', 400, reset);
    await a('auth/me', 401);
    await a('auth/login', 401, data);
    await a('auth/login', 200, { email: data.email, password: reset.password });
    await User.updateOne({ _id: owner.id }, { role: 'admin' });
    await a('admin/users', 403);
    await User.updateOne({ _id: owner.id }, { adminApproved: true });
    const users = await a('admin/users', 200);
    assert.doesNotMatch(users, /passwordHash|digest/);
    await a('admin/users/' + buyer.id + '/suspend', 200, {}, 'PATCH');
    await b('auth/me', 401);
    await b('auth/refresh', 401, {});
    await a('auth/logout-all', 204, {});
    await a('auth/me', 401);
  });
  await t.test('expired sessions and login throttling', async () => {
    await c('auth/me', 200);
    await mongoose.connection.collection('sessions').updateMany({}, { $set: { expiresAt: new Date(0) } });
    await c('auth/me', 401);
    await c('auth/refresh', 401, {});
    for (let n = 0; n < 9; n++) await guest('auth/login', 401, { email: 'missing@example.com', password });
    await guest('auth/login', 429, { email: 'missing@example.com', password });
  });
});
