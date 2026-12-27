import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { requireTransactions } from './deployment.js';
import { MongoMemoryServer, MongoMemoryReplSet } from 'mongodb-memory-server-core';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from './models/User.js';
import { deliverLink } from './mail.js';

test('HTTPS mail propagates delivery failures without printing tokens', async t => {
  const previous = process.env.RESEND_API_KEY;
  t.after(() => {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  });
  process.env.RESEND_API_KEY = 'fixture';
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  await deliverLink('reader@example.com', 'verify', 'https://example.com/verify#sample', 60);
  const [endpoint, options] = mock.mock.calls[0].arguments;
  assert.equal(endpoint, 'https://api.resend.com/emails');
  assert.equal(options.headers.Authorization, 'Bearer fixture');
  assert.match(JSON.parse(options.body).text, /verify#sample/);
  mock.mock.mockImplementation(async () => Response.json({ message: 'You can only send testing emails to your own email address' }, { status: 403 }));
  await assert.rejects(deliverLink('reader@example.com', 'verify', 'https://example.com/verify#sample', 60), { restricted: true });
  mock.mock.mockImplementation(async () => new Response(null, { status: 403 }));
  await assert.rejects(deliverLink('reader@example.com', 'reset', 'sample', 15), /delivery failed/);
});

const built = existsSync(new URL('../frontend/dist/index.html', import.meta.url));
test('production service serves React, protects API routes and issues secure cookies', {
  skip: built ? false : 'Build frontend first to enable production checks',
  timeout: 120000
}, async t => {
  const db = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = db.getUri('booklink_preview');
  const origin = 'https://example.onrender.com';
  const server = spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env, NODE_ENV: 'production', MONGODB_URI: db.getUri('legacy'), JWT_SECRET: randomUUID(),
      BOOKLINK_DB_NAME: 'booklink_preview',
      HOST: '127.0.0.1', PORT: '0', TRUST_PROXY_HOPS: '1', FRONTEND_URL: '', RENDER_EXTERNAL_URL: origin,
      CLOUDINARY_CLOUD_NAME: 'fixture', CLOUDINARY_API_KEY: 'fixture', CLOUDINARY_API_SECRET: 'fixture',
      RESEND_API_KEY: 'fixture', SMTP_URL: '', MAIL_FROM: 'test@example.com'
    }, stdio: ['ignore', 'pipe', 'inherit']
  });
  t.after(async () => {
    if (server.exitCode === null) {
      const stopped = once(server, 'exit');
      server.kill();
      await stopped;
    }
    await mongoose.disconnect();
    await db.stop();
  });
  const port = await new Promise((resolve, reject) => {
    let output = '';
    server.on('exit', () => reject(Error('Production server stopped')));
    server.stdout.on('data', data => {
      output += data;
      const match = output.match(/listening on port (\d+)/);
      if (match) resolve(match[1]);
    });
  });
  const get = (path, options) => fetch('http://127.0.0.1:' + port + path, options);
  const html = await (await get('/')).text();
  assert.match(html, /<div id="root"/);
  assert.equal(await (await get('/books/123')).text(), html);
  const bundle = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  const script = await get(bundle);
  assert.equal(script.status, 200);
  assert.doesNotMatch(await script.text(), /localhost:4000|Books-Demo-42|Choose a demo reader/);
  for (const [body, code] of [['{', 400], ['[]', 400], [JSON.stringify({ text: 'x'.repeat(66000) }), 413]]) {
    const response = await get('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
    assert.equal(response.status, code);
    assert.ok((await response.json()).error);
  }
  assert.equal((await get('/assets/missing.js')).status, 404);
  assert.equal((await get('/api/missing')).status, 404);
  assert.equal((await get('/api/health')).status, 200);
  assert.equal((await get('/api/books', { headers: { Origin: 'https://other.example' } })).status, 403);
  await mongoose.connect(uri);
  const { seedPreview } = await import('./preview.js');
  await seedPreview();
  const catalog = await (await get('/api/books')).json();
  assert.equal(catalog.total, 8);
  assert.ok(catalog.books.every(book => book.sample && !book.ownerId.email));
  const email = 'test@example.com';
  const password = randomUUID();
  await User.create({ name: 'Test', email, passwordHash: await bcrypt.hash(password, 4), accountVerified: true });
  const login = await get('/api/auth/login', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Forwarded-For': '192.0.2.10' },
    body: JSON.stringify({ email, password })
  });
  assert.equal(login.status, 200);
  const cookies = login.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  for (const cookie of cookies) {
    assert.match(cookie, /; Secure/);
    assert.match(cookie, /; HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
  }
  const me = await get('/api/auth/me', { headers: { Cookie: cookies.map(c => c.split(';')[0]).join('; ') } });
  assert.equal((await me.json()).user.email, email);
  const Cookie = cookies.map(c => c.split(';')[0]).join('; ');
  const request = async (path, demo = false, body) => {
    const r = await get('/api/' + path, { headers: { Cookie, 'Content-Type': 'application/json', 'X-Demo-Reader': demo ? '1' : '0' },
      method: body ? 'POST' : 'GET', body: JSON.stringify(body) });
    assert.ok(r.ok, path + ' returned ' + r.status);
    if (r.status !== 204) return r.json();
  };
  await request('auth/practice', false, {});
  await request('auth/practice', false, {});
  const reader = (await request('auth/me', true)).user;
  assert.equal(reader.demo, true);
  assert.equal(reader.role, 'user');
  assert.equal((await request('books', true)).total, 10);
  assert.equal((await (await get('/api/books')).json()).total, 8);
  assert.equal((await request('books/library')).matches.length, 1);
  assert.equal((await request('chats')).threads.length, 2);
  const offers = await request('exchanges');
  assert.equal(offers.length, 2);
  const swap = offers.find(o => o.offeredBookId);
  assert.equal((await get('/api/books/' + swap.targetBookId._id)).status, 404);
  const { transaction } = await request('exchanges/' + swap._id + '/accept', false, { revision: 1 });
  const confirm = 'transactions/' + transaction._id + '/confirm';
  await request(confirm, true, {});
  assert.equal((await request(confirm, false, {})).transaction.deliveryStatus, 'complete');
  await request('reviews', true, { transactionId: transaction._id, rating: 4 });
  const reviews = 'reviews/' + transaction.sellerId;
  assert.equal((await request(reviews)).length, 1);
  assert.deepEqual(await (await get('/api/' + reviews)).json(), []);
  assert.equal((await User.findById(transaction.sellerId)).totalReviews, 0);
  const logout = await get('/api/auth/logout', { method: 'POST', headers: { Cookie: cookies.map(c => c.split(';')[0]).join('; ') } });
  assert.equal(logout.status, 204);
});

test('production database check rejects standalone MongoDB', async t => {
  const db = await MongoMemoryServer.create();
  const client = mongoose.createConnection(db.getUri());
  t.after(async () => { await client.close(); await db.stop(); });
  await client.asPromise();
  await assert.rejects(requireTransactions(client.db), /replica set/);
});
