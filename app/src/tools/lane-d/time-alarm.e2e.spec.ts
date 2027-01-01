import { expect, test } from '@playwright/test';

test('time-alarm: starts, stops, toggles fullscreen, finishes and restores history links', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  await page.goto('/time-alarm?alarmAt=11:00:05');

  const timeInput = page.locator('.tool-content .n-time-picker input').first();
  await expect(timeInput).toHaveValue('11:00:05');
  await expect(page.locator('p').filter({ hasText: /Alarm at:/ })).toContainText('Jan 01 2026 11:00:05');
  await expect(page.getByText('History', { exact: true })).toHaveCount(0);

  const start = page.getByRole('button', { name: 'Start', exact: true });
  const stop = page.getByRole('button', { name: 'Stop', exact: true });
  const fullscreen = page.getByRole('button', { name: 'Toggle Fullscreen', exact: true });
  const modal = page.locator('.n-modal');
  await expect(stop).toBeDisabled();
  await expect(fullscreen).toBeDisabled();
  await expect(modal).toBeHidden();

  await start.click();
  await expect(stop).toBeEnabled();
  await expect(fullscreen).toBeEnabled();

  const historyCard = page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: 'History' }) });
  await expect(historyCard).toBeVisible();
  const firstLink = historyCard.getByRole('link', { name: '11:00:05', exact: true });
  await expect(firstLink).toHaveAttribute('href', /\/time-alarm\?alarmAt=11%3A00%3A05$/);

  await fullscreen.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id ?? '')).toBe('fullScreenElement');
  await fullscreen.click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement?.id ?? '')).toBe('');

  await page.clock.runFor(2000);
  await expect(modal).toBeHidden();
  await stop.click();
  await expect(stop).toBeDisabled();
  await page.clock.runFor(10_000);
  await expect(modal).toBeHidden();

  await timeInput.fill('11:00:15');
  await timeInput.press('Enter');
  await expect(timeInput).toHaveValue('11:00:15');
  await start.click();
  await page.clock.runFor(1000);
  await expect(modal).toBeHidden();
  await page.clock.runFor(4000);
  await expect(modal).toBeVisible();
  await expect(modal).toContainText('Timer finished');
  await expect(modal).toContainText('Timer ellapsed!');
  await modal.getByRole('button', { name: 'OK', exact: true }).click();
  await expect(modal).toBeHidden();
  await expect(stop).toBeDisabled();

  const links = historyCard.getByRole('link');
  await expect(links).toHaveCount(2);
  await expect(links.nth(0)).toHaveText('11:00:15');
  await expect(links.nth(1)).toHaveText('11:00:05');
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/time-alarm' && url.searchParams.get('alarmAt') === '11:00:15'),
    links.nth(0).click(),
  ]);
  await expect(timeInput).toHaveValue('11:00:15');
  await expect(page.getByRole('link', { name: '11:00:05', exact: true })).toBeVisible();
  await Promise.all([
    page.waitForURL((url) => url.pathname === '/time-alarm' && url.searchParams.get('alarmAt') === '11:00:05'),
    page.getByRole('link', { name: '11:00:05', exact: true }).click(),
  ]);
  await expect(timeInput).toHaveValue('11:00:05');
});