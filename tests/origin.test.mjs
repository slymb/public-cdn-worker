import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../worker.js';

const publicEnv = { B2_ENDPOINT: 'https://storage.example.test/files' };

function runtime(t, env) {
  const saved = globalThis.caches;
  const cache = new Map();
  globalThis.caches = { default: {
    match: async req => cache.get(req.url)?.clone(),
    put: async (req, res) => cache.set(req.url, res)
  }};
  t.after(() => { globalThis.caches = saved; });
  const origin = t.mock.method(globalThis, 'fetch', async () =>
    new Response('ok'));
  const get = (path, method = 'GET', extra = {}) => worker.fetch(
    new Request('https://cdn.example.test/' + path, { method, headers: { Cookie: 'sample=1', ...extra } }),
    env, { waitUntil() {} });
  return { origin, get, cache };
}

test('missing or unsupported origins are rejected', async t => {
  const env = {};
  const { get, origin } = runtime(t, env);
  assert.equal((await get('data.zip')).status, 502);
  Object.assign(env, publicEnv, { ORIGIN_MODE: 'unknown' });
  assert.equal((await get('data.zip')).status, 502);
  assert.equal(origin.mock.callCount(), 0);
});


for (const [filename, type, dest] of [
  ['blue-hour.jpg', 'image/jpeg', 'image'],
  ['blue-hour.mp4', 'video/mp4', 'video'],
  ['credits.txt', 'text/plain', ''],
]) {
  test('default delivery and cache preserve '+type, async t => {
    const { get, origin, cache } = runtime(t, publicEnv);
    const bytes = dest
      ? await readFile(new URL('../demo/assets/'+filename, import.meta.url))
      : Buffer.from('Sample text');
    origin.mock.mockImplementation(async () => new Response(bytes, {headers:{'Content-Type':type}}));
    for (let i=0; i<2; i++) {
      const response = await get('media-files/'+filename, 'GET', {
        'Sec-Fetch-Dest':dest || 'empty', 'Sec-Fetch-Site':'cross-site', Accept:type
      });
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Content-Type'), type);
      assert.equal(response.headers.get('Cache-Control'), 'public, max-age=604800');
      assert.equal(response.headers.get('Content-Disposition'), dest ? 'inline' : null);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), bytes);
    }
    assert.equal(cache.size, 1);
    assert.equal(origin.mock.callCount(), 1);
    assert.equal(origin.mock.calls[0].arguments[0], publicEnv.B2_ENDPOINT+'/media-files/'+filename);
    if (dest !== 'image') assert.equal(origin.mock.calls[0].arguments[1].cf.image, undefined);
  });
}

test('image transformations fall back to the original file', async t => {
  const { get, origin } = runtime(t, { ...publicEnv, MAX_WIDTH:'720' });
  origin.mock.mockImplementationOnce(async () => new Response(null, {status:502}));
  origin.mock.mockImplementationOnce(async () => new Response('original', {headers:{'Content-Type':'image/jpeg'}}), 1);
  const result = await get('lake-view.jpg', 'GET', {Accept:'image/webp'});
  assert.equal(await result.text(), 'original');
  assert.equal(origin.mock.calls[0].arguments[1].cf.image.width, 720);
  assert.equal(origin.mock.calls[0].arguments[1].cf.image.format, 'webp');
  assert.equal(origin.mock.calls[1].arguments[1].cf.image, undefined);
});

test('direct views use the optional viewer only when enabled for same-site visits', async t => {
  const env = { ...publicEnv };
  const { get, origin } = runtime(t, env);
  origin.mock.mockImplementation(async () => new Response('clip', {headers:{'Content-Type':'video/mp4'}}));
  const headers = { 'Sec-Fetch-Site':'same-site', 'Sec-Fetch-Dest':'document', Accept:'text/html' };
  assert.equal(await (await get('film.mp4','GET', headers)).text(), 'clip');
  env.USE_MEDIA_WRAPPER = 'true';
  assert.match(await (await get('film.mp4','GET', headers)).text(), /<video /);
  assert.equal(origin.mock.callCount(), 1);
});

test('caches only successful ZIP downloads', async t => {
  const { get, origin, cache } = runtime(t, publicEnv);
  origin.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
  assert.equal((await get('release.zip')).status, 404);
  assert.equal(cache.size, 0);
  assert.equal(await (await get('release.zip')).text(), 'ok');
  assert.equal(await (await get('release.zip')).text(), 'ok');
  assert.equal(origin.mock.callCount(), 2);
  for (const call of origin.mock.calls) assert.equal(call.arguments[1].cache, 'no-store');
});
test('always refreshes update feeds', async t => {
  const { get, origin, cache } = runtime(t, publicEnv);
  for (const method of ['GET', 'HEAD', 'GET']) {
    const feed = await get('stable/appcast.xml', method);
    assert.equal(feed.headers.get('cache-control'), 'no-store');
    assert.equal(feed.status, 200);
  }
  assert.equal(cache.size, 0);
  assert.equal(origin.mock.callCount(), 3);
  for (const call of origin.mock.calls) assert.equal(call.arguments[1].cache, 'no-store');
});

test('public images still use image transformations', async t => {
  const { get, origin } = runtime(t, publicEnv);
  await get('photo.jpg');
  assert.equal(origin.mock.calls[0].arguments[1].cf.image.quality, 50);
});

test('resumes installer downloads without caching partial bytes', async t => {
  const { get, origin, cache } = runtime(t, publicEnv);
  const headers = { Range: 'bytes=2-', 'If-Range': '"v1"', Authorization: 'Bearer fixture' };
  origin.mock.mockImplementationOnce(async (input, options) => {
    const sent = input instanceof Request ? input.headers : options.headers;
    assert.equal(sent.get('Range'), 'bytes=2-');
    assert.equal(sent.get('If-Range'), '"v1"');
    assert.equal(sent.has('Cookie'), false);
    assert.notEqual(sent.get('Authorization'), headers.Authorization);
    return new Response('cd', { status: 206, headers: { 'Content-Range': 'bytes 2-3/4' } });
  });
  const res = await get('App-1.dmg', 'GET', headers);
  assert.equal(res.status, 206);
  assert.equal(await res.text(), 'cd');
  assert.equal(res.headers.get('Content-Range'), 'bytes 2-3/4');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  origin.mock.mockImplementationOnce(async () =>
    new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */4' } }));
  const failed = await get('App-1.apk', 'GET', { Range: 'bytes=5-' });
  assert.equal(failed.status, 416);
  assert.equal(failed.headers.get('Content-Range'), 'bytes */4');
  assert.equal((await get('App-1.zip', 'GET', { Range: 'bytes=1-2,4-' })).status, 400);
  assert.equal(origin.mock.callCount(), 2);
  assert.equal(cache.size, 0);
});

test('changing storage roots cannot return a previous cached release', async t => {
  const env = { ...publicEnv };
  const { get, origin } = runtime(t, env);
  await get('app.zip');
  env.B2_ENDPOINT += '/other';
  await get('app.zip');
  assert.equal(origin.mock.callCount(), 2);
});

test('media restrictions apply before cache and origin access', async t => {
  const { get, origin } = runtime(t, { ...publicEnv, ALLOWED_DOMAINS: 'example.test' });
  assert.equal((await get('photo.jpg', 'GET', { Referer: 'https://example.test/' })).status, 200);
  assert.equal((await get('photo.jpg', 'GET', { Referer: 'https://unrelated.test/' })).status, 404);
  assert.equal(origin.mock.callCount(), 1);
});

test('release redirects and missing feeds are never cached', async t => {
  const { get, origin, cache } = runtime(t, publicEnv);
  origin.mock.mockImplementationOnce(async () => Response.redirect('https://other.example.test'));
  assert.equal((await get('release.pkg')).status, 502);
  origin.mock.mockImplementationOnce(async () => new Response(null, { status: 404 }));
  assert.equal((await get('appcast.xml')).status, 404);
  assert.equal(cache.size, 0);
});

test('strips whole prefix segments only and preserves hyphenated releases', async t => {
  const config = { ...publicEnv, CDN_PREFIX: '/app' };
  const { get, origin } = runtime(t, config);
  const file = 'My-App-1.17.0-beta.2-arm64-mac.zip';
  const root = '/files';
  for (const [prefix, path, expected] of [
    ['/app', 'app-beta/' + file, '/app-beta/' + file],
    ['app/', 'app/' + file, '/' + file],
    ['/app', 'app-12.zip', '/app-12.zip'],
    ['/app', 'app/stable/App-12.zip', '/stable/App-12.zip'],
  ]) {
    config.CDN_PREFIX = prefix;
    assert.equal((await get(path)).status, 200);
    const input = origin.mock.calls.at(-1).arguments[0];
    assert.equal(new URL(input.url ?? input).pathname, root + expected);
  }
  assert.equal((await get('app')).status, 404);
  assert.equal(origin.mock.callCount(), 4);
});

test('reads changed channel feeds immediately and leaves unrelated YAML cacheable', async t => {
  const { get, origin, cache } = runtime(t, publicEnv);
  for (const name of ['appcast-beta.xml', 'latest-mac.yml', 'latest-linux-arm64.yml', 'latest.yml']) {
    for (const version of ['1.17.0', '1.17.1']) {
      origin.mock.mockImplementationOnce(async () => new Response(version));
      const result = await get('stable/' + name);
      assert.equal(await result.text(), version);
      assert.equal(result.headers.get('cache-control'), 'no-store');
      assert.equal(origin.mock.calls.at(-1).arguments[1].cache, 'no-store');
    }
  }
  assert.equal(cache.size, 0);
  await get('stable/not-latest-mac.yml');
  assert.equal(cache.size, 1);
});
