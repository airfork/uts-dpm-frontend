const assert = require('node:assert/strict');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');
const root = 'dist/uts-dpm';
const inputs = Object.keys(JSON.parse(readFileSync(join(root, 'stats.json'), 'utf8')).inputs).map(
  (name) => name.replaceAll('\\', '/')
);
assert(
  inputs.some((name) => name.endsWith('src/main.ts')),
  'unexpected build metadata'
);
for (const name of inputs) {
  assert.doesNotMatch(name, /src\/app\/(design-preview\/|preview\.routes\.development\.ts)/);
}
const browser = join(root, 'browser');
const scripts = readdirSync(browser, { recursive: true }).filter((name) => name.endsWith('.js'));
assert(scripts.length > 0, 'no browser scripts checked');
for (const name of scripts) {
  const js = readFileSync(join(browser, name), 'utf8');
  assert.doesNotMatch(js, /design-preview|redesign-gallery|uts-foundations-fixture/, name);
}

const entry = readFileSync(join(browser, 'index.html'), 'utf8');
const icons = [...entry.matchAll(/<link\b[^>]*rel="(?:apple-touch-)?icon"[^>]*href="([^"]+)"/g)];
assert(icons.length, 'no app icons in production entry page');
for (const [, file] of icons) {
  assert(readFileSync(join(browser, file)).length, `Missing production icon ${file}`);
}
