import { expect, test } from '@playwright/test';

test('captures the most-used tools and footer at desktop and mobile widths', async ({ page }, testInfo) => {
  await page.route('**/api/v1/stats/top*', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tools: [] }),
  }));

  for (const viewport of [
    { name: 'desktop-1280', width: 1280, height: 800 },
    { name: 'mobile-375', width: 375, height: 812 },
  ]) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');

    const mostUsed = page.locator('[data-test="most-used"]');
    const footer = page.locator('[data-test="site-footer"]');
    await expect(mostUsed).toBeVisible();
    await expect(mostUsed.locator('a')).toHaveCount(8);
    await expect(footer).toBeVisible();
    if (viewport.width <= 640) {
      const creditIntro = footer.locator('.credit-intro');
      await expect(creditIntro).toHaveCSS('display', 'inline-flex');
      await expect(creditIntro).toHaveCSS('align-items', 'center');
      await expect(creditIntro).toHaveCSS('min-height', '44px');
    }
    expect(await footer.locator('a').evaluateAll((links) =>
      links.every((link) => getComputedStyle(link).whiteSpace === 'nowrap'))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await mostUsed.screenshot({ path: testInfo.outputPath(`home-${viewport.name}.png`) });
    await footer.screenshot({ path: testInfo.outputPath(`footer-${viewport.name}.png`) });
  }
});
