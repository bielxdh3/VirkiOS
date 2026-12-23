import { expect, test } from '@playwright/test';

test.use({
  viewport: { width: 375, height: 812 },
  isMobile: true,
  hasTouch: true,
});

test.describe('Tool - UUID generator version selection', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/uuid-generator');
  });

  test('wraps the version options and lets touch select v7 at 375px', async ({ page }) => {
    const firstOption = await page.getByTestId('NIL').boundingBox();
    const v6 = await page.getByTestId('v6').boundingBox();
    const v7 = page.getByTestId('v7');
    const v7Bounds = await v7.boundingBox();

    if (!firstOption || !v6 || !v7Bounds) {
      throw new Error('The UUID version options must be visible at 375px.');
    }

    expect(v7Bounds.y).toBeGreaterThan(firstOption.y);
    expect(v6.x + v6.width).toBeLessThanOrEqual(375);
    expect(v7Bounds.x + v7Bounds.width).toBeLessThanOrEqual(375);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByTestId('v4')).toHaveAttribute('aria-pressed', 'true');

    await v7.tap();
    await expect(v7).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('v4')).toHaveAttribute('aria-pressed', 'false');
  });

  test('lets keyboard users tab to v7 and activate it at 375px', async ({ page }) => {
    const v6 = page.getByTestId('v6');
    const v7 = page.getByTestId('v7');

    await v6.focus();
    await page.keyboard.press('Tab');
    await expect(v7).toBeFocused();
    await page.keyboard.press('Space');

    await expect(v7).toHaveAttribute('aria-pressed', 'true');
  });
});
