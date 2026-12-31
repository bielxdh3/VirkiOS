import { expect, test } from '@playwright/test';

test.use({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  locale: 'en-GB',
  timezoneId: 'Europe/Paris',
});

test('device-information: reports every screen, browser, and timezone value exactly', async ({ page }) => {
  await page.goto('/device-information');
  expect(await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))).toEqual({
    width: 1280,
    height: 720,
  });

  const browser = await page.evaluate(() => ({
    screenSize: `${window.screen.availWidth} x ${window.screen.availHeight}`,
    orientation: window.screen.orientation.type,
    orientationAngle: `${window.screen.orientation.angle}°`,
    colorDepth: `${window.screen.colorDepth} bits`,
    pixelRatio: `${window.devicePixelRatio} dppx`,
    windowSize: `${window.innerWidth} x ${window.innerHeight}`,
    vendor: window.navigator.vendor,
    languages: window.navigator.languages.join(', '),
    platform: window.navigator.platform,
    userAgent: window.navigator.userAgent,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    utcOffset: `${new Date().getTimezoneOffset()} minutes`,
  }));

  const expected = [
    ['Screen size', browser.screenSize],
    ['Orientation', browser.orientation],
    ['Orientation angle', browser.orientationAngle],
    ['Color depth', browser.colorDepth],
    ['Pixel ratio', browser.pixelRatio],
    ['Window size', browser.windowSize],
    ['Browser vendor', browser.vendor],
    ['Languages', browser.languages],
    ['Platform', browser.platform],
    ['User agent', browser.userAgent],
    ['Time zone name', browser.timezone],
    ['UTC offset', browser.utcOffset],
  ] as const;
  const rows = page.locator('.information');
  await expect(rows).toHaveCount(expected.length);
  for (const [index, [label, value]] of expected.entries()) {
    await expect(rows.nth(index).locator('.label')).toHaveText(label);
    await expect(rows.nth(index).locator('.value')).toHaveText(value);
  }
});

test('dead-pixel: every color and next/previous input advances the full-screen pattern', async ({ page }) => {
  await page.goto('/dead-pixel');
  const start = page.getByRole('button', { name: 'Start Dead Pixel', exact: true });
  await start.click();

  const iframe = page.locator('.dead-pixel-iframe');
  await expect(iframe).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true);
  const body = page.frameLocator('.dead-pixel-iframe').locator('body');
  const background = async () => body.evaluate((element) => getComputedStyle(element).backgroundColor);

  await expect.poll(background).toBe('rgb(255, 255, 255)');
  await body.press('ArrowRight');
  await expect.poll(background).toBe('rgb(0, 0, 0)');
  await body.press('ArrowDown');
  await expect.poll(background).toBe('rgb(255, 0, 0)');
  await body.press('Space');
  await expect.poll(background).toBe('rgb(0, 255, 0)');
  await body.click();
  await expect.poll(background).toBe('rgb(0, 0, 255)');
  await body.press('ArrowRight');
  await expect.poll(background).toBe('rgb(255, 255, 255)');
  await body.press('ArrowLeft');
  await expect.poll(background).toBe('rgb(0, 0, 255)');
  await body.press('ArrowUp');
  await expect.poll(background).toBe('rgb(0, 255, 0)');

  await body.press('Escape');
  await expect(iframe).toHaveCount(0);
  await expect(start).toBeVisible();
});
