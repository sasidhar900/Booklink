import assert from 'node:assert/strict';

export async function verify(url) {
  const start = performance.now();
  const login = async name => {
    let cookie = '';
    async function call(path, body, expected = 200) {
      const response = await fetch(url + '/api/' + path, {
        method: body ? 'POST' : 'GET',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      assert.equal(response.status, expected, path + ' returned ' + response.status);
      const cookies = response.headers.getSetCookie();
      if (cookies.length) cookie = cookies.map(c => c.split(';')[0]).join('; ');
      if (response.headers.get('content-type')?.includes('json')) return response.json();
    }
    const { user } = await call('auth/login', { email: name + '@example.com', password: 'Books-Demo-42' });
    assert.equal(user.role, 'user');
    await call('admin/reports', undefined, 403);
    return call;
  };
  const html = await (await fetch(url + '/dashboard')).text();
  assert.match(html, /id="root"/);
  const asset = html.match(/src="(\/assets\/[^"]+\.js)"/)[1];
  assert.equal((await fetch(url + asset)).status, 200);
  const mira = await login('mira');
  const ravi = await login('ravi');
  const catalog = await mira('books?limit=48');
  assert.equal(catalog.total, 34);
  assert.equal((await mira('transactions')).filter(d => d.deliveryStatus === 'complete').length, 2);
  const { matches } = await mira('books/library');
  const match = matches.find(m => m.wanted.title === 'Operating Systems');
  assert.equal(match.offered.title, 'Data Structures');
  const cover = await fetch(url + '/api' + match.wanted.imageURL);
  assert.equal(cover.headers.get('content-type'), 'image/webp');
  assert.ok((await cover.arrayBuffer()).byteLength > 100);
  const { threads } = await mira('chats');
  assert.equal(threads.length, 2);
  assert.equal((await mira('chats/' + threads[0]._id)).messages.length, 2);
  const { exchange } = await mira('exchanges', {
    targetBookId: match.wanted._id, offeredBookId: match.offered._id, extraAmount: 50, payer: 'requester'
  }, 201);
  const { transaction } = await ravi('exchanges/' + exchange._id + '/accept', { revision: 1 });
  assert.equal(transaction.deliveryStatus, 'reserved');
  assert.equal((await mira('books/library')).matches.length, 0);
  const confirm = 'transactions/' + transaction._id + '/confirm';
  assert.equal((await mira(confirm, {})).transaction.deliveryStatus, 'reserved');
  assert.equal((await ravi(confirm, {})).transaction.deliveryStatus, 'complete');
  await mira('reviews', { transactionId: transaction._id, rating: 5, comment: 'Smooth handoff' }, 201);
  assert.equal((await ravi('reviews/' + transaction.sellerId))[0].rating, 5);
  console.log('Demo smoke test passed: compiled app, both accounts, catalog, photos, chat, swap, handoff and review in ' +
    Math.round(performance.now() - start) + ' ms.');
}
