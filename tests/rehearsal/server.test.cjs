const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { mapApi, createServer } = require('./server.cjs');

test('requires exactly one production destination and never patches input files', () => {
  const live = 'https://api.utsdpm.com/api';
  const scripts = new Map([['/bundle.js', Buffer.from(live)]]);
  assert.throws(() => mapApi(new Map()), /destination/);
  assert.throws(() => mapApi(new Map([['/a.js', Buffer.from(live + live)]])), /destination/);
  assert.equal(mapApi(scripts).get('/bundle.js').toString(), 'http://localhost:8080/api');
  assert.equal(scripts.get('/bundle.js').toString(), live);
});

test('loopback server fences assets, deep links and outbound connections', async (t) => {
  const server = createServer(new Map([['/index.html', Buffer.from('entry')]]));
  server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const port = server.address().port;
  const get = async (path, host = 'localhost:4200', method = 'GET') => {
    const response = await new Promise((resolve, reject) =>
      http
        .request({ hostname: '127.0.0.1', port, path, method, headers: { host } }, resolve)
        .on('error', reject)
        .end()
    );
    response.resume();
    return response;
  };
  for (const route of ['/datagen', '/login?return=abc', '/approvals', '/users/2', '/access']) {
    const page = await get(route);
    assert.equal(page.statusCode, 200);
    assert.match(page.headers['content-security-policy'], /connect-src http:\/\/localhost:8080/);
  }
  assert.equal((await get('/', 'example.invalid')).statusCode, 403);
  assert.equal((await get('/', 'localhost:4200', 'POST')).statusCode, 405);
  assert.equal((await get('/missing.js')).statusCode, 404);
  assert.equal((await get('/../package.json')).statusCode, 404);
});

test('refuses a missing pin or any change in path or bytes before local mapping', () => {
  const { digest, verify } = require('./server.cjs');
  const files = new Map([
    ['/b', Buffer.from('b')],
    ['/a', Buffer.from('a')],
  ]);
  const expected = digest(files);
  assert.throws(() => verify(files, undefined));
  verify(new Map([...files].reverse()), expected);
  for (const bad of [
    new Map([['/a', Buffer.from('a')]]),
    new Map([
      ['/a', Buffer.from('z')],
      ['/b', Buffer.from('b')],
    ]),
    new Map([
      ['/a', Buffer.from('a')],
      ['/c', Buffer.from('b')],
    ]),
  ]) {
    assert.throws(() => verify(bad, expected));
  }
});
