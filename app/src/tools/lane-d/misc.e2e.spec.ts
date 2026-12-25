import { type Page, expect, test } from '@playwright/test';

const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const output = (page: Page) => page.getByTestId('area-content');

test.describe('Tool - X-VR-SpamCause decoder', () => {
  test('decodes a header value', async ({ page }) => {
    await page.goto('/x-vr-spamcause-decoder');
    await box(page, 'Encoded X-VR-SPAMCAUSE:').fill('gggrdhgvpeduee');

    await expect.poll(async () => (await output(page).innerText()).trim()).toBe('Vade=12');
  });

  test('shows a clear error for a truncated value', async ({ page }) => {
    await page.goto('/x-vr-spamcause-decoder');
    await box(page, 'Encoded X-VR-SPAMCAUSE:').fill('gggrd');

    await expect(page.getByText('The value is incomplete: it must have an even number of characters.')).toBeVisible();
    await expect(output(page)).toHaveText('');
  });
});

test.describe('Tool - WPA PSK generator', () => {
  async function compute(page: Page, ssid: string, passphrase: string) {
    await page.goto('/wpa-psk-generator');
    await box(page, 'SSID').fill(ssid);
    await box(page, 'Passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Compute', exact: true }).click();
  }

  test('derives the IEEE 802.11i test vector', async ({ page }) => {
    await compute(page, 'IEEE', 'password');
    await expect(output(page)).toHaveText('f42c6fc52df0ebef9ebb4b90b38a5f902e83fe1b135a70e23aed762e9710a12e');
  });

  test('requires an SSID', async ({ page }) => {
    await page.goto('/wpa-psk-generator');
    await expect(page.getByText('SSID must not be empty.', { exact: true })).toBeVisible();
  });

  test('rejects a passphrase shorter than WPA allows', async ({ page }) => {
    await compute(page, 'IEEE', 'short');
    await expect(
      page.getByText('The passphrase must have 8 to 63 characters, or be 64 hexadecimal digits.'),
    ).toBeVisible();
    await expect(output(page)).toHaveText('');
  });
});

test.describe('Tool - UUID converter outputs', () => {
  const labels = ['UUID', 'HEX notation (upper)', 'HEX notation (lower)', 'RFC Version'];
  const expected = [
    '005056a3-e753-1eee-97a1-e5eb141bb52c',
    '005056A3E7531EEE97A1E5EB141BB52C',
    '005056a3e7531eee97a1e5eb141bb52c',
    '1',
  ];

  for (const input of ['005056a3-e753-1eee-97a1-e5eb141bb52c', '005056A3E7531EEE97A1E5EB141BB52C']) {
    test(`shows every notation for ${input}`, async ({ page }) => {
      await page.goto('/uuid-converter');
      await box(page, 'Your Input').fill(input);

      // The canonical field keeps the case of a hyphenated input and lowers a condensed one.
      const results = page.locator('input[readonly]');
      await expect(results).toHaveCount(labels.length);
      for (const [index, value] of expected.entries()) {
        await expect(results.nth(index)).toHaveValue(value);
      }
    });
  }

  test('shows a clear error and empty outputs for an invalid UUID', async ({ page }) => {
    await page.goto('/uuid-converter');
    await box(page, 'Your Input').fill('005056a3-nope');

    await expect(page.getByText('This is not a valid UUID.', { exact: true })).toBeVisible();
    for (const index of [0, 1, 2, 3]) {
      await expect(page.locator('input[readonly]').nth(index)).toHaveValue('');
    }
  });
});

test.describe('Tool - TTL calculator', () => {
  const field = (page: Page, label: string) =>
    page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

  test('converts a duration to seconds', async ({ page }) => {
    await page.goto('/ttl-calculator');
    for (const [label, value] of [
      ['Days', '1'],
      ['Hours', '2'],
      ['Minutes', '3'],
      ['Seconds', '4'],
    ]) {
      await field(page, label).locator('input').fill(value);
      await field(page, label).locator('input').blur();
    }

    await expect(page.getByText('93784', { exact: true })).toBeVisible();
  });

  test('converts seconds to a readable duration and refuses text', async ({ page }) => {
    await page.goto('/ttl-calculator');
    const input = page.locator('.c-card').filter({ hasText: 'TTL to Time' }).last().locator('input');
    await input.fill('93784');
    await input.blur();
    await expect(page.getByText('1 day 2 hours 3 minutes 4 seconds', { exact: true })).toBeVisible();

    await input.fill('abc');
    await input.blur();
    await expect(input).toHaveValue('93784');
  });
});

test.describe('Tool - VAT validator', () => {
  const row = (page: Page, label: string) =>
    page.locator('.c-key-value-list__item').filter({ has: page.getByText(label, { exact: true }) })
      .locator('.c-key-value-list__value');

  test('describes a valid Belgian number', async ({ page }) => {
    await page.goto('/vat-validator');
    await page.getByTestId('vat-input').fill('BE 0411.905.847');

    for (const [label, value] of [
      ['Is VAT Number valid ?', 'Yes'],
      ['Is VAT Number valid format ?', 'Yes'],
      ['Cleaned VAT Number', 'BE0411905847'],
      ['Country (name)', 'Belgium'],
      ['Country (ISO2)', 'BE'],
      ['Country (ISO3)', 'BEL'],
      ['Country (ISO Num)', '056'],
    ]) {
      await expect(row(page, label)).toHaveText(value);
    }
    await expect(page.getByText('Invalid VAT Number.')).toHaveCount(0);
  });

  test('shows a clear error for a wrong checksum', async ({ page }) => {
    await page.goto('/vat-validator');
    await page.getByTestId('vat-input').fill('BE0411905848');

    await expect(page.getByText('Invalid VAT Number.', { exact: true })).toBeVisible();
    await expect(row(page, 'Is VAT Number valid ?')).toHaveText('No');
  });
});

test.describe('Tool - YouTube thumbnail', () => {
  const qualities = ['maxresdefault', 'sddefault', 'hqdefault', 'mqdefault', 'default'];
  const pixel = Buffer.from('R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==', 'base64');

  test.beforeEach(async ({ page }) => {
    await page.route('https://i.ytimg.com/**', route =>
      route.request().url().endsWith('/maxresdefault.jpg') && route.request().url().includes('nomaxres_01')
        ? route.fulfill({ status: 404, body: '' })
        : route.fulfill({ contentType: 'image/gif', body: pixel }),
    );
    await page.goto('/youtube-thumbnail');
  });

  for (const input of [
    'dQw4w9WgXcQ',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://youtu.be/dQw4w9WgXcQ',
    'youtube.com/shorts/dQw4w9WgXcQ',
    'https://www.youtube.com/embed/dQw4w9WgXcQ',
    'https://m.youtube.com/live/dQw4w9WgXcQ',
  ]) {
    test(`lists every size for ${input}`, async ({ page }) => {
      await box(page, 'YouTube URL or video ID').fill(input);
      const urls = qualities.map(quality => `https://i.ytimg.com/vi/dQw4w9WgXcQ/${quality}.jpg`);

      await expect(page.locator('code')).toHaveText('dQw4w9WgXcQ');
      for (const [index, url] of urls.entries()) {
        await expect(page.locator(`img[alt="${qualities[index]}"]`)).toHaveAttribute('src', url);
        await expect(page.getByRole('link', { name: 'Open', exact: true }).nth(index)).toHaveAttribute('href', url);
        const download = page.getByRole('link', { name: 'Download', exact: true }).nth(index);
        await expect(download).toHaveAttribute('href', url);
        await expect(download).toHaveAttribute('download', `dQw4w9WgXcQ-${qualities[index]}.jpg`);
      }
    });
  }

  test('says when a size is not available', async ({ page }) => {
    await box(page, 'YouTube URL or video ID').fill('nomaxres_01');

    await expect(page.getByText('Not available for this video', { exact: true })).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'Open', exact: true })).toHaveCount(4);
  });

  test('shows a clear error for a text without a video ID', async ({ page }) => {
    await box(page, 'YouTube URL or video ID').fill('https://example.com/watch?v=dQw4w9WgXcQ');

    await expect(page.getByText('Could not find a valid YouTube video ID in this text', { exact: true })).toBeVisible();
    await expect(page.locator('img[src*="ytimg"]')).toHaveCount(0);
  });
});

test.describe('Tool - Password strength', () => {
  const line = (page: Page, label: string) => page.getByText(label).locator('..');

  test('reports every estimate for a common password', async ({ page }) => {
    await page.goto('/zxcvbn-password-strength');
    await page.getByPlaceholder('Enter your password').fill('password');

    await expect(page.getByText('Very Weak', { exact: true })).toBeVisible();
    await expect(line(page, '(1e10/s):')).toHaveText(/\(1e10\/s\):\s*less than a second$/);
    await expect(line(page, '(1e4/s):')).toHaveText(/\(1e4\/s\):\s*less than a second$/);
    await expect(line(page, 'online throttling crack time (100/hour):')).toHaveText(/:\s*2 minutes$/);
    await expect(line(page, 'online no throttling crack time (10/s):')).toHaveText(/:\s*less than a second$/);
    await expect(page.getByText('This is a heavily used password.', { exact: true })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'Add more words that are less common.' })).toBeVisible();
  });

  test('rates a long random password as very strong without advice', async ({ page }) => {
    await page.goto('/zxcvbn-password-strength');
    await page.getByPlaceholder('Enter your password').fill('xQ7#vL2!pZ9@kM4$wT8^bN3&');

    await expect(page.getByText('Very Strong', { exact: true })).toBeVisible();
    for (const label of ['(1e10/s):', '(1e4/s):', '(100/hour):', 'online no throttling crack time (10/s):']) {
      await expect(line(page, label)).toHaveText(/:\s*centuries$/);
    }
    await expect(page.getByText('Warning', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Suggestions', { exact: true })).toHaveCount(0);
  });
});

test.describe('Tool - Zalgo', () => {
  const marks = /[\u0300-\u0361]/g;

  // The Copy button is what hands the generated text to the user, so read the result from the clipboard.
  async function generate(page: Page, key: 'ArrowLeft' | 'ArrowRight', presses: number, text: string) {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto('/zalgo');
    await page.getByRole('slider').focus();
    // The slider only listens to arrow keys; it starts at 8 and stops at 1.
    for (let press = 0; press < presses; press++) {
      await page.keyboard.press(key);
    }
    await box(page, 'Text to decorate with Zalgo').fill(text);
    await page.getByRole('button', { name: 'Generate', exact: true }).click();
    await page.getByRole('button', { name: 'Copy', exact: true }).click();
    return page.evaluate(() => navigator.clipboard.readText());
  }

  test('decorates each letter at the lowest intensity and cleans it back', async ({ page }) => {
    const zalgo = await generate(page, 'ArrowLeft', 10, 'abc');
    // Intensity 1 gives exactly one middle, one top and one bottom mark per letter.
    expect(zalgo.match(marks)).toHaveLength(9);
    expect(zalgo.replace(marks, '')).toBe('abc');

    await box(page, 'Zalgo text to clean').fill(zalgo);
    await page.getByRole('button', { name: 'Clean', exact: true }).click();
    await expect(output(page)).toHaveText('abc');
  });

  test('adds far more marks at a high intensity', async ({ page }) => {
    const zalgo = await generate(page, 'ArrowRight', 100, 'abcdefghij');
    // Ten letters at up to 108 marks above and below; 500 is far below the random average of 1000.
    expect(zalgo.match(marks)!.length).toBeGreaterThan(500);
    expect(zalgo.replace(marks, '')).toBe('abcdefghij');
  });
});
