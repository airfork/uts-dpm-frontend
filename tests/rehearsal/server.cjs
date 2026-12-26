// Local release checks only. Serve the optimized artifact without modifying it on disk.
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, lstatSync } = require('node:fs');
const http = require('node:http');
const { createHash } = require('node:crypto');
const { join, extname } = require('node:path');

function mapApi(files) {
  const live = 'https://api.utsdpm.com/api';
  const mapped = new Map(files);
  let count = 0;
  for (const [path, data] of files) {
    if (!path.endsWith('.js')) continue;
    const source = data.toString();
    if (!source.includes(live)) continue;
    count += source.split(live).length - 1;
    mapped.set(path, Buffer.from(source.replace(live, 'http://localhost:8080/api')));
  }
  assert.equal(count, 1, 'Expected exactly one API destination in production scripts');
  return mapped;
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};

function createServer(files) {
  return http.createServer((req, res) => {
    if (req.headers.host !== 'localhost:4200') return res.writeHead(403).end();
    if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405).end();
    const path = req.url.split('?')[0];
    // Match history routes. Return a real failure for broken asset references.
    const key = files.has(path) || extname(path) ? path : '/index.html';
    const body = files.get(key);
    if (!body) return res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': types[extname(key)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src http://localhost:8080; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; form-action 'self'; base-uri 'self'; object-src 'none'",
    });
    res.end(body);
  });
}

// Hash a deterministic list of [URL path, file hash] pairs before substituting localhost.
function digest(files) {
  const pairs = Array.from(files.keys())
    .sort()
    .map((path) => [path, createHash('sha256').update(files.get(path)).digest('hex')]);
  return createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
}

function verify(files, expected) {
  assert.equal(digest(files), expected, 'Missing or mismatched DPM_WEB_SHA256');
}

if (require.main === module) {
  require('../check-gallery-build.cjs');
  const root = 'dist/uts-dpm/browser';
  const files = new Map();
  for (const path of readdirSync(root, { recursive: true })) {
    const full = join(root, path);
    const entry = lstatSync(full);
    assert(!entry.isSymbolicLink());
    if (entry.isFile()) files.set('/' + path.replaceAll('\\', '/'), readFileSync(full));
  }
  assert(files.has('/index.html'));
  if (process.argv[2] === '--digest') {
    console.log(digest(files));
  } else {
    verify(files, process.env.DPM_WEB_SHA256);
    createServer(mapApi(files)).listen(4200, '127.0.0.1');
  }
}
module.exports = { mapApi, createServer, digest, verify };
