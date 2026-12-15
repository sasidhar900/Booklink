import { test } from 'node:test';
import assert from 'node:assert/strict';
import { metadata } from './isbn.js';

test('ISBN lookup checks identifiers, falls back on quota errors and allows manual entry', async t => {
  const isbn = '9780140328721';
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({
    items: [{ volumeInfo: { title: 'Example', authors: ['Reader'], industryIdentifiers: [{ identifier: isbn }] } }]
  }));
  assert.equal(await metadata('invalid'), null);
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await metadata(isbn)).title, 'Example');
  request.mock.mockImplementation(async url => String(url).includes('googleapis')
    ? new Response(null, { status: 429 })
    : Response.json({ ['ISBN:' + isbn]: { title: 'Example', authors: [{ name: 'Reader' }] } }));
  assert.equal((await metadata(isbn)).source, 'Open Library');
  request.mock.mockImplementation(async () => { throw Error('Offline'); });
  assert.equal(await metadata(isbn), null);
});
