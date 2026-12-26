import { MongoMemoryReplSet } from 'mongodb-memory-server-core';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import mongoose from 'mongoose';
import { fixtures } from './fixtures.js';

if (process.env.NODE_ENV === 'production') throw Error('Demo is local only');
const check = process.argv.includes('--check');
const uploads = await mkdtemp(join(tmpdir(), 'booklink-demo-'));
let replica, server, closing;
function close() {
  return closing ??= (async () => {
    server?.closeAllConnections();
    server?.close();
    await mongoose.disconnect();
    await replica?.stop();
    await rm(uploads, { recursive: true, force: true });
  })();
}
try {
  replica = await MongoMemoryReplSet.create({ replSet: { count: 1, ip: '127.0.0.1' } });
  Object.assign(process.env, {
    NODE_ENV: 'demo', HOST: '127.0.0.1', PORT: check ? '0' : '4177', UPLOAD_DIR: uploads,
    MONGODB_URI: replica.getUri('booklink_demo'), JWT_SECRET: randomUUID(), RESERVATION_HOURS: '48',
    FRONTEND_URL: 'http://127.0.0.1:4177', TRUST_PROXY_HOPS: '', SMTP_URL: '', RESEND_API_KEY: '',
    CLOUDINARY_CLOUD_NAME: '', CLOUDINARY_API_KEY: '', CLOUDINARY_API_SECRET: ''
  });
  await mongoose.connect(process.env.MONGODB_URI);
  await fixtures();
  ({ server } = await import('../server.js'));
  if (!server.listening) await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port;
  if (check) {
    const { verify } = await import('./verify-demo.js');
    await verify(url);
    await close();
  } else {
    console.log('Fictional demo ready at ' + url + '/login — stop with Ctrl+C to discard changes.');
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => { await close(); process.exit(0); });
  }
} catch (error) {
  await close();
  throw error;
}
