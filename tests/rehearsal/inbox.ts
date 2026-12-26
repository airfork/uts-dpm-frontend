import { expect, type Browser, type TestInfo } from '@playwright/test';
import type { mailbox } from '../e2e/fixtures/paired';

const templates = new Map([
  ['Welcome to UTS DPM', 'welcome'],
  ['Reset your UTS DPM password', 'reset'],
  ['A new DPM is available', 'approval'],
  ['Your UTS point balance', 'balance'],
  ['A DPM has been reversed', 'reversal'],
]);
const seen = new Set<string>();

// Read only the synthetic sink after each scenario. Never persist message bodies or access URLs.
export async function inspectInbox(
  browser: Browser,
  info: TestInfo,
  messages: Awaited<ReturnType<typeof mailbox>>
) {
  for (const message of messages) {
    const name = templates.get(message.subject);
    if (!name || seen.has(name)) continue;
    expect(message.text).toContain('UTS DPM');
    const local = message.text.match(/http:\/\/localhost:4200\/\S*/)?.[0];
    expect(local).toBeTruthy();
    expect(message.html.includes(local!)).toBe(true);
    const page = await browser.newPage({ javaScriptEnabled: false, serviceWorkers: 'block' });
    try {
      await page.route('**/*', (route) => route.abort());
      await page.setContent(message.html);
      await expect(page.getByRole('link')).toHaveCount(1);
      const action = page.getByRole('link');
      expect((await action.getAttribute('href')) === local).toBe(true);
      await action.evaluate((link) => link.setAttribute('href', 'http://localhost:4200/'));
      await expect(page.locator('body')).toContainText('UTS DPM');
      for (const width of [320, 1280])
        for (const colorScheme of ['light', 'dark'] as const) {
          await page.emulateMedia({ colorScheme });
          await page.setViewportSize({ width, height: 700 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth)
          ).toBeLessThanOrEqual(width);
          await expect(page.getByRole('link')).toBeVisible();
          await page.screenshot({
            path: info.outputPath('mail-' + name + '-' + width + '-' + colorScheme + '.png'),
            fullPage: true,
          });
        }
      seen.add(name);
    } finally {
      await page.close();
    }
  }
}
