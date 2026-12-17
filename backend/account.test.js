import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { MongoMemoryServer } from 'mongodb-memory-server-core';
import mongoose from 'mongoose';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import User from './models/User.js';

test('account lifecycle and marketplace permissions', { timeout: 120000 }, async t => {
  const db = await MongoMemoryServer.create();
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
      assert.equal(res.status, expected, method + ' ' + path + ' returned ' + res.status);
      for (const item of res.headers.getSetCookie()) {
        assert.match(item, /HttpOnly/);
        const [key, value] = item.split(';')[0].split('=');
        jar[key] = value;
      }
      return text.startsWith('{') ? JSON.parse(text) : text;
    }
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
    const request = { targetBookId: book._id, requesterId: owner.id, extraAmount: 50 };
    await a('exchanges', 400, request);
    await b('exchanges', 403, { ...request, offeredBookId: book._id });
    offer = (await b('exchanges', 201, request)).exchange;
    assert.equal(offer.requesterId._id, buyer.id);
    await c('exchanges/' + offer._id, 403);
    await b('exchanges/' + offer._id + '/accept', 403, {});
    await a('chats/' + offer._id, 403);
    await a('exchanges/' + offer._id + '/counter', 200, { extraAmount: 55 });
    await a('exchanges/' + offer._id + '/counter-accept', 403, {});
    await b('exchanges/' + offer._id + '/counter-decline', 200, {});
    await a('transactions/checkout/' + book._id, 400, {});
    const deal = (await b('transactions/checkout/' + book._id, 201, { amount: 1 })).transaction;
    assert.equal(deal.amount, 70);
    await c('transactions/' + deal._id, 404);
    await b('reviews', 403, { transactionId: deal._id, rating: 4 });
    await b('transactions/' + deal._id + '/dispatch', 404, {}, 'PATCH');
    await a('transactions/' + deal._id + '/dispatch', 200, {}, 'PATCH');
    await b('transactions/' + deal._id + '/received', 200, {}, 'PATCH');
    await b('reviews', 201, { transactionId: deal._id, rating: 4 });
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
