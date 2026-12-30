import { expect, test } from '@playwright/test';

test('cron-alarm: selected time and weekdays produce the exact saved schedule', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/cron-alarm');

  const time = page.locator('.tool-content .n-time-picker input').first();
  await time.fill('18:45:00');
  await time.press('Enter');
  await expect(time).toHaveValue('18:45:00');

  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  for (const day of weekdays) {
    const checkbox = page.getByRole('checkbox', { name: day, exact: true });
    await expect(checkbox).toBeChecked();
    await checkbox.click();
    await expect(checkbox).not.toBeChecked();
  }
  await page.getByRole('checkbox', { name: 'Monday', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Wednesday', exact: true }).click();

  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const savedAlarm = page.getByRole('link', { name: 'At: 18:45:00 ; Days: 1,3', exact: true });
  await expect(savedAlarm).toBeVisible();
  await expect(savedAlarm).toHaveAttribute('href', /\/cron-alarm\?at=18%3A45%3A00&days=1%2C3$/);
});
