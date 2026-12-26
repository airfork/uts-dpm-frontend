// Review evidence for the December prototypes only. Successful assertions reproduce
// observed behavior, including defects. This never opens the production app.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const assert = require('node:assert/strict');

async function replay(browser, root) {
  const page = await browser.newPage({
    locale: 'en-US',
    timezoneId: 'America/New_York',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(4000);
  await page.route(/^https?:/, route => route.abort());
  await page.clock.setFixedTime(new Date('2026-12-25T18:00:00Z'));
  const size = (width, height) => page.setViewportSize({ width, height });
  const open = async name => {
    await page.goto(pathToFileURL(join(root, 'uts-' + name + '.html')).href);
    await page.evaluate(() => document.fonts.ready.then(() => true));
  };
  const click = async (...selectors) => {
    for (const selector of selectors) await page.locator(selector).first().click();
  };

  await size(320, 640);
  await open('system-81df');
  await click('button:text-is("Filled")');
  await page.fill('#type', 'Customer');
  for (const key of ['ArrowDown', 'Enter', 'Tab']) await page.keyboard.press(key);
  const widths = await page.locator('#type').evaluate(e => [e.clientWidth, e.scrollWidth]);
  assert.equal(await page.inputValue('#type'), 'Customer commendation');
  assert.ok(widths[0] < widths[1]);
  console.log('Selected type, available vs needed', widths);

  await open('mail-96c2');
  await click('[data-letter="dpm"]');
  await page.selectOption('#mailCase', 'adjust');
  await click('#messageBody a', '#fillExample', '#enter');
  const record = page.locator('.mineEntry[open]');
  await page.locator('#mine:visible .mineEntry[open][data-record="14"]').waitFor();
  const { y } = await record.boundingBox();
  assert.ok(y > 640);
  await size(844, 390);
  await page.locator('.mineEntry[open][data-record="9"]').waitFor();
  console.log('Email record 14 opens at y', y, 'then changes to 9');

  await size(390, 680);
  await open('verified-actions-e4f7');
  await page.selectOption('#example', 'missing');
  await click('#statusCheck');
  await page.locator('#statusCheck:has-text("Retry submission")').waitFor();
  await click('#expireDemo', '#populateLogin', '#enter');
  assert.equal(await page.inputValue('#block'), 'EB4');
  await click('#statusCheck');
  await page.locator('#receipt:has-text("Received for review")').waitFor();
  await click('#reviewNav');
  await page.fill('#match', 'EB4');
  assert.equal(await page.locator('#queue .item').count(), 1);
  console.log('Same-account timeout and retry left one EB4 item');

  await open('excel-3da9');
  await click('#manager', '#newNav', '#sample', '#send', '#reviewNav', '.item', '.deny');
  const underTap = () => page.evaluate(() => document.elementFromPoint(342, 453).textContent.trim());
  assert.equal(await underTap(), 'Confirm denial');
  await page.locator('#accept').waitFor({ state: 'detached' });
  assert.equal(await underTap(), 'Approve');
  await page.mouse.click(342, 453);
  const receipt = await page.innerText('#decision');
  assert.match(receipt, /approved/);
  console.log('Same location after refresh', receipt);

  await size(1280, 800);
  await open('excel-3da9');
  for (const value of ['all', 'custom']) await page.selectOption('#preset', value);
  await page.fill('#through', '2026-12-25');
  await page.focus('#from');
  await page.keyboard.type('1201');
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('#from').evaluate(e => e.validity.badInput));
  assert.equal(await page.innerText('#sheetName'), '38 DPMs');
  const [file] = await Promise.all([page.waitForEvent('download'), click('#download')]);
  assert.equal(await file.failure(), null);
  await page.fill('#from', '2026-12-01');
  assert.equal(await page.innerText('#sheetName'), '12 DPMs');
  console.log('Incomplete start allowed', file.suggestedFilename(), 'with 38 vs 12 DPMs');
}

if (!process.argv[2]) throw new Error('Pass the directory containing the four original HTML studies.');
chromium.launch().then(async browser => {
  try {
    await replay(browser, process.argv[2]);
  } finally {
    await browser.close();
  }
}).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
