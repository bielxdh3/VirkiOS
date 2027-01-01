import { expect, test } from '@playwright/test';

test('countdown: all four duration fields produce the exact saved share link', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/countdown');

  const fields = page.locator('.tool-content .n-input-number input');
  await expect(fields).toHaveCount(4);
  for (const [index, value] of ['1', '2', '3', '4'].entries()) {
    await fields.nth(index).fill(value);
    await fields.nth(index).press('Enter');
    await expect(fields.nth(index)).toHaveValue(value);
  }

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const savedCountdown = page.getByRole('link', { name: '1 days 2h 3m 4s', exact: true });
  await expect(savedCountdown).toBeVisible();
  await expect(savedCountdown).toHaveAttribute('href', /\/countdown\?d=1&h=2&m=3&s=4$/);
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeEnabled();
});
