// Run with the project's Playwright dependency and a Chromium installation.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const read = (name) => readFileSync(join(__dirname, name), 'utf8');
function inline() {
  const font = readFileSync(join(__dirname, 'source-sans-3.woff2')).toString('base64');
  const css = read('system.css')
    .replace("@import './theme.css';", () => read('theme.css'))
    .replace('source-sans-3.woff2', 'data:font/woff2;base64,' + font);
  return read('index.html')
    .replace(
      '<link rel="stylesheet" href="system.css" />',
      () => '<style>/* ' + read('OFL.txt') + ' */\n' + css + '</style>'
    )
    .replace(
      '<link rel="stylesheet" href="guide.css" />',
      () => '<style>' + read('guide.css') + '</style>'
    )
    .replace('<script src="guide.js"></script>', () => '<script>' + read('guide.js') + '</script>');
}
async function check() {
  const html = inline();
  assert(Buffer.byteLength(html) < 512 * 1024);
  for (const dependency of ['theme.css', 'system.css', 'guide.css', 'guide.js', 'source-sans-3.woff2'])
    assert(!html.includes(dependency), dependency);
  const browser = await chromium.launch();
  try {
    const p = await browser.newPage({
      viewport: { width: 1370, height: 1120 },
      reducedMotion: 'reduce',
      colorScheme: 'light',
    });
    p.setDefaultTimeout(2500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await p.goto(pathToFileURL(join(__dirname, 'index.html')).href);
    await p.locator('#theme svg').waitFor();
    await p.evaluate(() => document.fonts.ready);
    assert(await p.evaluate(() => document.fonts.check('600 16px "Source Sans 3"')));
    await p.setContent(
      '<iframe title="Guide" style="border:none" width="720" height="1050" sandbox="allow-scripts"></iframe>'
    );
    const frame = p.locator('iframe'),
      f = p.frames()[1];
    await f.setContent(html);
    await f.evaluate(() => document.fonts.ready);
    assert(await f.evaluate(() => document.fonts.check('600 16px "Source Sans 3"')));
    const el = (s) => f.locator(s),
      click = (s) => el(s).click(),
      text = (s) => el(s).innerText(),
      width = (w) => frame.evaluate((e, w) => (e.width = w), w);
    const page = (name) => click('button[aria-controls="' + name + '"]');
    const mode = (name) => f.getByRole('button', { name, exact: true }).click();
    const capture = async (name) => {
      if (process.env.UTS_SHOTS)
        await frame.screenshot({ path: join(process.env.UTS_SHOTS, name + '.png') });
    };
    function contrast(theme) {
      const tokens = getComputedStyle(document.querySelector('.uts'));
      const luminance = (role) => {
        const hex = tokens.getPropertyValue('--' + role).trim();
        const [r, g, b] = hex
          .slice(1)
          .match(/../g)
          .map((part) => {
            const n = parseInt(part, 16) / 255;
            return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
          });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const failures = [];
      const pair = (a, b, min) => {
        const values = [luminance(a), luminance(b)];
        const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
        if (!(ratio >= min)) failures.push([theme, a, b, ratio]);
      };
      for (const bg of ['paper', 'field', 'wash']) {
        for (const fg of ['text', 'muted', 'link', 'issue']) pair(fg, bg, 4.5);
        for (const fg of ['edge', 'focus']) pair(fg, bg, 3);
      }
      pair('text', 'selected', 4.5);
      pair('on-primary', 'primary', 4.5);
      pair('on-primary', 'hover', 4.5);
      pair('on-navy', 'navy', 4.5);
      pair('orange', 'navy', 3);
      return failures;
    }
    for (const theme of ['light', 'dark']) {
      assert.equal(await el('.uts').getAttribute('data-theme'), theme);
      assert.deepEqual(await f.evaluate(contrast, theme), []);
      for (const w of [320, 390, 640, 641, 680, 681, 768, 800, 1280]) {
        await width(w);
        for (const [tab, cases] of Object.entries({
          fields: ['Empty', 'Filled', 'Errors'],
          lists: ['History', 'Empty history', 'AutoGen'],
          decisions: ['Approval', 'Missing receipt', 'Reset'],
          styles: [],
        })) {
          await page(tab);
          for (const c of cases.length ? cases : ['Styles']) {
            if (c !== 'Styles') await mode(c);
            if (c === 'Empty') {
              for (const [selector, expected] of [
                ['#choices .lookup', 52],
                ['#start', 46],
                ['#notes', 94],
                ['#send', 46],
              ]) {
                const height = await el(selector)
                  .first()
                  .evaluate((e) => e.offsetHeight);
                assert.equal(height, expected, [theme, w, selector, height].join(' '));
              }
            }
            if (c === 'History') assert.equal(await el('#size').isVisible(), w > 680);
            if (c === 'Empty history') {
              assert(await el('#emptyHistory').isVisible());
              assert.match(await text('#balance'), /\+4 pts/);
              assert(await el('#rows').isHidden());
              assert(await el('.pager').isHidden());
              assert(await el('#breakdown').isHidden());
              await click('#balance');
              assert.match(await text('#breakdown'), /reset/);
              await click('#balance');
            }
            if (c === 'AutoGen')
              assert.equal(
                await el('.scroll').evaluate((e) => e.scrollHeight > e.clientHeight),
                w > 640
              );
            const overflow = await f.evaluate(() =>
              Array.from(
                document.querySelectorAll(
                  'body,.wrap,section,button,.control,.lookup,.choice span,.modes,.scroll'
                )
              )
                .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
                .map((e) => e.id || e.className || e.tagName)
            );
            assert.deepEqual(overflow, [], [theme, w, c, overflow].join(' '));
            if (
              (w === 390 && theme === 'light') ||
              (w === 320 && theme === 'dark') ||
              (w === 800 && theme === 'light')
            )
              await capture('uts-' + w + '-' + c);
          }
        }
      }
      await click('#theme');
      console.log(theme, '9 widths, 10 examples and contrast pairs passed');
    }
    await width(390);
    await page('fields');
    await mode('Empty');
    await click('#send');
    assert.equal(await f.evaluate(() => document.activeElement.id), 'driver');
    await mode('Filled');
    const input = el('#driver');
    await click('#driverChoice');
    await input.press('Escape');
    assert.equal(await input.getAttribute('aria-expanded'), 'false');
    await el('#driverChoice').press('Enter');
    await input.press('Tab');
    assert.equal(await f.evaluate(() => document.activeElement.id), 'typeChoice');
    await el('#typeChoice').press('Tab');
    assert.equal(await f.evaluate(() => document.activeElement.id), 'date');
    await click('#driverChoice');
    await input.fill('Alex Kim');
    await p.emulateMedia({ forcedColors: 'active' });
    await input.press('ArrowDown');
    await input.press('ArrowDown');
    assert.equal(await input.getAttribute('aria-activedescendant'), 'driverOption2');
    assert.equal(
      await el('#driverOption2').evaluate((e) => getComputedStyle(e).outlineStyle),
      'solid'
    );
    await input.press('Enter');
    await p.emulateMedia({ forcedColors: 'none' });
    assert.equal(await text('#driverHint'), 'alex.kim2@example.org');
    await click('#clear');
    await click('#receipt button');
    assert.equal(await text('#driverHint'), 'alex.kim2@example.org');
    await click('#driverChoice');
    await input.fill('Avery Lindqvist');
    await input.press('Escape');
    await click('#send');
    assert.match(await text('#driverError'), /Select/);
    await input.click();
    await input.press('ArrowDown');
    await input.press('Enter');
    await click('#typeChoice');
    await el('#type').fill('Customer');
    await el('#type').press('ArrowDown');
    await el('#type').press('Enter');
    await width(320);
    await capture('uts-320-long-selection');
    assert.equal(await text('#typeValue'), 'Customer commendation');
    assert.equal(await text('#typeHint'), '+2 pts');
    assert.match(await text('#notesHint'), /Drivers see.*Exports/);
    await el('#start').fill('23:15');
    await el('#start').press('Tab');
    assert.equal(await el('#start').inputValue(), '2315');
    await el('#end').fill('01:30');
    await click('#send');
    assert.match(
      await text('#receipt'),
      /Sent for review.*Avery Lindqvist.*Customer commendation.*\+2 pts.*Block 11.*Ref/
    );
    await page('lists');
    await mode('History');
    await click('#next');
    assert.equal(await el('.record').count(), 2);
    await click('#prev');
    await click('#rows button:first-child');
    assert(await el('#detail0').isVisible());
    await width(800);
    await el('#size').selectOption('25');
    assert.equal(await el('.record').count(), 12);
    await click('#row11');
    await width(390);
    await el('#row10:first-child').waitFor();
    assert(await el('#detail11').isVisible());
    assert.equal(await f.evaluate(() => document.activeElement.id), 'row11');
    assert.match(await text('#detail11'), /Entered Aug 12/);
    await mode('AutoGen');
    assert.equal(await el('tbody tr').count(), 20);
    assert.equal(await text('#batchCounts'), '20 shifts · 16 positive · 4 negative · 0 zero');
    assert.equal(await text('tbody tr:first-child td:last-child'), '+1 pt');
    assert.equal(await text('tbody tr:nth-child(3) td:last-child'), '−10 pts');
    await page('decisions');
    await mode('Approval');
    await click('#edit');
    for (const bad of ['-51', '51', '0.5', '']) {
      await el('#amount').fill(bad);
      assert(await el('#approve').isDisabled());
      assert.match(await text('#amountError'), /−50 to \+50/);
    }
    for (const valid of ['-50', '0', '50']) {
      await el('#amount').fill(valid);
      assert(await el('#approve').isEnabled());
    }
    await click('#approve');
    assert.match(await text('#confirm'), /Avery Lindqvist.*Block EB2[\s\S]*−1 pt to \+50 pts/);
    await el('#cancel').press('Escape');
    assert.equal(await el('#amount').inputValue(), '50');
    await el('#amount').fill('-2');
    await click('#approve');
    assert.match(await text('#confirm'), /−2/);
    await click('#cancel');
    await click('#deny');
    assert.match(await text('#confirm'), /discarded/);
    await click('#apply');
    assert.match(await text('#decision'), /stays at \+4/);
    await click('#restart');
    await click('#edit');
    await el('#amount').fill('-2');
    await click('#approve');
    await click('#apply');
    assert.match(await text('#decision'), /now \+2/);
    await mode('Missing receipt');
    await click('#another');
    assert(await el('#driver').isVisible());
    await page('decisions');
    assert.match(await text('#decision'), /Ref DPM-1205/);
    await click('#check');
    assert(await el('#check').isDisabled());
    await el('#restart').waitFor();
    await mode('Reset');
    assert.match(await text('#decision'), /pending DPMs stay open/);
    assert(await el('#reset').isDisabled());
    await el('#challenge').fill('RESET');
    await click('#reset');
    assert.match(await text('#decision'), /7 balances reset/);
    // Exercise the browser's default font setting, including rem breakpoints.
    const cdp = await p.context().newCDPSession(p);
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
    await page('fields');
    await mode('Filled');
    await click('#typeChoice');
    await el('#type').fill('customer');
    await el('#type').press('ArrowDown');
    await el('#type').press('Enter');
    for (const w of [320, 390]) {
      await width(w);
      await page('fields');
      assert.equal(await el('#typeValue').evaluate((e) => getComputedStyle(e).fontSize), '36px');
      assert.match(await text('#typeValue'), /Customer commendation/);
      for (const selector of ['#typeChoice', '#driverChoice']) {
        assert(
          await el(selector).evaluate(
            (e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight
          )
        );
      }
      await page('decisions');
      await mode('Approval');
      await click('#edit');
      assert(await el('#amount').evaluate((e) => e.getBoundingClientRect().right <= innerWidth));
      await mode('Reset');
      assert(await el('#challenge').evaluate((e) => e.getBoundingClientRect().right <= innerWidth));
      assert(await f.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    console.log(
      'Forced colors, committed values, responsive selection, ±50 range and 2× text checks passed'
    );
    assert.deepEqual(errors, []);
    console.log(
      'Standalone, embedded, offline, keyboard selection, draft, pagination, batch, decisions and recovery passed'
    );
    if (process.env.UTS_PREVIEW) writeFileSync(process.env.UTS_PREVIEW, html);
  } finally {
    await browser.close();
  }
}
check().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
