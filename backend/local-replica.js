import 'dotenv/config';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MongoMemoryReplSet } from 'mongodb-memory-server-core';

if (process.env.NODE_ENV === 'production') throw Error('Local development only');
const dbPath = resolve('../.mongo-replica');
await mkdir(dbPath, { recursive: true });
const replica = await MongoMemoryReplSet.create({
  instanceOpts: [{ dbPath, port: 27018 }],
  replSet: { name: 'booklinkLocal', count: 1, storageEngine: 'wiredTiger', ip: '127.0.0.1' }
});
process.env.MONGODB_URI = replica.getUri('booklink_dev');
process.env.HOST = '127.0.0.1';
async function shutdown() {
  await replica.stop({ doCleanup: false, force: false });
  process.exit(0);
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
await import('./server.js');
