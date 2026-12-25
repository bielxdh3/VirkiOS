import { expect, test } from '@playwright/test';

// A service worker would answer before page.route sees the request.
test.use({ serviceWorkers: 'block' });

test('the portal still starts when the optional config requests never answer', async ({ page }) => {
  let hanging = 0;
  await page.route(/\/(tools-filter|external-tools|tools-settings)\.json$/, () => {
    hanging++;
  });
  await page.goto('/uuid-generator');
  // The fetches abort after 5 s; only then can the tool render.
  await expect(page.getByRole('button', { name: 'Refresh' })).toBeVisible({ timeout: 20_000 });
  expect(hanging).toBe(3);
});
