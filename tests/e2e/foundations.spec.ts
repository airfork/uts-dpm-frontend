import { test, expect } from '@playwright/test';

for (const width of [320, 390, 768, 1280]) {
  test('local theme and point display at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/redesign-gallery');
    const sample = page.getByTestId('uts-foundations-fixture');
    await expect(sample).toHaveCSS('background-color', 'rgb(253, 254, 254)');
    await expect(sample.locator('h1')).toHaveCSS('font-weight', '700');
    await expect(sample.locator('#points-heading')).toHaveCSS('font-weight', '700');
    await expect(sample.getByRole('button', { name: 'Use dark theme' })).toHaveCSS(
      'font-weight',
      '600'
    );
    await expect(sample.getByRole('list', { name: 'Point amounts' })).toHaveCSS(
      'font-variant-numeric',
      'tabular-nums'
    );
    await expect(
      sample.getByRole('list', { name: 'Point amounts' }).getByRole('listitem')
    ).toHaveText(['+2 pts', '−1 pt', '0 pts', 'Unavailable']);
    expect(
      await sample.evaluate(async (el) => {
        const faces = await document.fonts.load('600 16px "Source Sans 3"');
        return faces.length > 0 && getComputedStyle(el).fontFamily.includes('Source Sans 3');
      })
    ).toBe(true);
    const toggle = sample.getByRole('button', { name: 'Use dark theme' });
    await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(sample).toHaveCSS('background-color', 'rgb(23, 34, 57)');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => localStorage.getItem('theme'))).toBeNull();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    await page.getByRole('button', { name: 'Use light theme' }).click();
    await expect(sample).toHaveAttribute('data-theme', 'light');
  });
}
