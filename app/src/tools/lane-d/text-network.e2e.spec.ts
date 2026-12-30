import { type Page, expect, test } from '@playwright/test';

const box = (page: Page, name: string) => page.getByRole('textbox', { name, exact: true });
const output = (page: Page) => page.getByTestId('area-content');
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

test.describe('Tool - URL cleaner', () => {
  test('removes tracking parameters and keeps the others', async ({ page }) => {
    await page.goto('/url-cleaner');
    await box(page, 'Url to clean').fill('https://example.com/page?id=7&utm_source=news&fbclid=abc123');
    await expect(page.getByText('Was not clean')).toBeVisible();
    await expect(output(page)).toHaveText('https://example.com/page?id=7');
  });

  test('says a clean URL is clean', async ({ page }) => {
    await page.goto('/url-cleaner');
    await box(page, 'Url to clean').fill('https://example.com/page?id=7');
    await expect(page.getByText('Is clean')).toBeVisible();
    await expect(output(page)).toHaveText('https://example.com/page?id=7');
  });

  test('rejects text that is not a URL', async ({ page }) => {
    await page.goto('/url-cleaner');
    await box(page, 'Url to clean').fill('not a url');
    await expect(page.getByText('This is not a web address. Include the start, such as https://.')).toBeVisible();
    await expect(page.getByText('Is clean')).toBeHidden();
  });
});

test.describe('Tool - URL text fragment maker', () => {
  test('builds a link from every search field', async ({ page }) => {
    await page.goto('/url-text-fragment-maker');
    await box(page, 'Base url:').fill('https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a');
    await box(page, 'Start Search(es) (comma separated)').fill('The Referer');
    await box(page, 'Stop Search').fill('be sent');
    await box(page, 'Prefix').fill('downgrade:');
    await box(page, 'Suffix').fill('to origins');
    await expect(output(page)).toHaveText(
      'https://developer.mozilla.org/en-US/docs/Web/HTML/Element/a#:~:text=downgrade%3A-,The%20Referer,be%20sent,-to%20origins',
    );
  });

  test('adds one fragment for each comma separated search', async ({ page }) => {
    await page.goto('/url-text-fragment-maker');
    await box(page, 'Base url:').fill('https://example.com');
    await box(page, 'Start Search(es) (comma separated)').fill('Causes 1,linked 1');
    await expect(output(page)).toHaveText('https://example.com#:~:text=Causes%201&text=linked%201');
  });

  test('shows a clear error for an invalid base URL', async ({ page }) => {
    await page.goto('/url-text-fragment-maker');
    await box(page, 'Base url:').fill('example');
    await expect(output(page)).toHaveText('Error: Invalid url');
  });
});

test.describe('Tool - SharePoint URL decoder', () => {
  const input = (page: Page) => box(page, 'Your input SharePoint Url:');

  test('decodes the file path from a share link', async ({ page }) => {
    await page.goto('/sharepoint-decoder');
    await input(page).fill(
      'https://contoso.sharepoint.com/sites/x/Forms/AllItems.aspx?id=%2Fsites%2Fx%2FDoc%20A%2Edocx&viewid=1',
    );
    await expect(output(page)).toHaveText('https://contoso.sharepoint.com/sites/x/Doc A.docx');
  });

  for (const value of ['https://example.com/a', 'https://contoso.sharepoint.com/sites/x']) {
    test(`shows a clear error for ${value}`, async ({ page }) => {
      await page.goto('/sharepoint-decoder');
      await input(page).fill(value);
      await expect(output(page)).toHaveText('Error: Invalid SharePoint URL provided');
    });
  }
});

test.describe('Tool - Snowflake ID extractor', () => {
  test('extracts date, timestamp, machine and sequence', async ({ page }) => {
    await page.goto('/snowflake-id-extractor');
    await box(page, 'Snowflake ID').fill('1263785187301658678');
    await box(page, 'Epoch').fill('1420070400000');
    await expect(box(page, 'Local date')).toHaveValue('19/07/2024, 11:11:08');
    await expect(box(page, 'Timestamp')).toHaveValue('1721380268646');
    await expect(box(page, 'Machine ID')).toHaveValue('65');
    await expect(box(page, 'Sequence')).toHaveValue('54');
  });

  test('shows a clear error for a value that is not a number', async ({ page }) => {
    await page.goto('/snowflake-id-extractor');
    await box(page, 'Snowflake ID').fill('abc');
    await expect(page.getByText('The Snowflake ID and the epoch must be whole numbers.')).toBeVisible();
    await expect(box(page, 'Sequence')).toHaveValue('');
  });
});

test.describe('Tool - string obfuscator', () => {
  const input = (page: Page) => box(page, 'String to obfuscate:');
  const result = (page: Page) => page.locator('.break-anywhere, [break-anywhere]');
  const secret = '1234 5678 9012 3456';

  test('keeps the ends and the spaces', async ({ page }) => {
    await page.goto('/string-obfuscator');
    await input(page).fill(secret);
    await expect(result(page)).toHaveText('1234 **** **** 3456');
  });

  test('hides the spaces and follows the keep counts', async ({ page }) => {
    await page.goto('/string-obfuscator');
    await input(page).fill(secret);
    await page.getByRole('switch').click();
    await expect(result(page)).toHaveText('1234***********3456');

    const counts = page.locator('.n-input-number input');
    await counts.nth(0).fill('2');
    await counts.nth(0).press('Tab');
    await counts.nth(1).fill('0');
    await counts.nth(1).press('Tab');
    await expect(result(page)).toHaveText('12*****************');
  });
});

test.describe('Tool - Unicode to GSM-7', () => {
  const input = (page: Page) => box(page, 'Your text to encode to GSM-7');

  async function expectInfo(page: Page, values: Record<string, string>) {
    for (const [label, value] of Object.entries(values)) {
      await expect(box(page, label)).toHaveValue(value);
    }
  }

  test('converts typographic quotes and reports the SMS cost of the original', async ({ page }) => {
    await page.goto('/unicode-to-gsm7');
    await input(page).fill('Hello “world”');
    await expect(output(page).first()).toHaveText('Hello "world"');
    await expectInfo(page, {
      'Encoding:': 'UCS-2',
      'Message size:': '208',
      'Total size:': '208',
      'Segments count:': '1',
      'Non GSM-7 characters:': '“,”',
    });
  });

  test('keeps plain text as GSM-7', async ({ page }) => {
    await page.goto('/unicode-to-gsm7');
    await input(page).fill('Hello');
    await expect(output(page).first()).toHaveText('Hello');
    await expectInfo(page, {
      'Encoding:': 'GSM-7',
      'Message size:': '35',
      'Total size:': '35',
      'Segments count:': '1',
      'Non GSM-7 characters:': '',
    });
  });
});

test.describe('Tool - text statistics', () => {
  test('counts every statistic of a known text', async ({ page }) => {
    await page.goto('/text-statistics');
    await page.getByPlaceholder('Your text').fill('Hello World. Hi 42!');
    const values = page.locator('.n-statistic .n-statistic-value');
    // In page order: the three groups of the card, fifteen values.
    await expect(values).toHaveText([
      '19',
      '4',
      '2',
      '1',
      '19 Bytes',
      '4',
      '4',
      '1 second 200 ms',
      '16',
      '3',
      '9',
      '2',
      '2',
      '3',
      '4',
    ]);
  });
});

test.describe('Tool - UFW command generator', () => {
  const field = (page: Page, label: string) => formItem(page, label).locator('input');

  async function choose(page: Page, label: string, option: string) {
    await formItem(page, label).locator('.n-base-selection').click();
    await page.locator('.n-base-select-option').filter({ hasText: option }).click();
  }

  test('builds a command in the syntax ufw accepts', async ({ page }) => {
    await page.goto('/ufw-generator');
    await field(page, 'Port:').fill('80');
    await expect(output(page)).toHaveText('ufw allow in proto tcp to any port 80');
  });

  test('uses every field and option', async ({ page }) => {
    await page.goto('/ufw-generator');
    await choose(page, 'Action:', 'Deny');
    await choose(page, 'Direction:', 'Outgoing');
    await choose(page, 'Protocol:', 'UDP');
    await field(page, 'Port:').fill('1000');
    await field(page, 'Port to (range):').fill('2000');
    await field(page, 'From IP:').fill('192.168.1.10');
    await field(page, 'To IP:').fill('10.0.0.5');
    await field(page, 'Interface:').fill('eth0');
    await formItem(page, 'Logging:').getByRole('switch').click();
    await field(page, 'Comment:').fill("d'ns");
    await expect(output(page)).toHaveText(
      "ufw deny out on eth0 log proto udp from 192.168.1.10 to 10.0.0.5 port 1000:2000 comment 'dns'",
    );

    await choose(page, 'Action:', 'Reject');
    await choose(page, 'Direction:', 'Incoming');
    await expect(output(page)).toContainText('ufw reject in on eth0 log proto udp');
    await choose(page, 'Action:', 'Limit');
    await expect(output(page)).toContainText('ufw limit in on eth0');
    await choose(page, 'Protocol:', 'Any');
    await expect(output(page)).toHaveText('Error: A port range needs TCP or UDP.');
    await field(page, 'Port to (range):').fill('');
    await expect(output(page)).toHaveText(
      "ufw limit in on eth0 log from 192.168.1.10 to 10.0.0.5 port 1000 comment 'dns'",
    );
  });

  test('shows clear errors for a missing or invalid port', async ({ page }) => {
    await page.goto('/ufw-generator');
    await expect(output(page)).toHaveText('Error: Missing port');
    await field(page, 'Port:').fill('70000');
    await expect(output(page)).toHaveText(
      'Error: Ports must be whole numbers from 1 to 65535, and a range must go up.',
    );
  });
});
