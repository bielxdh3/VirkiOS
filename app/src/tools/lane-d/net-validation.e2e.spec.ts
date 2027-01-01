import { type Page, expect, test } from '@playwright/test';

const textInput = (page: Page) => page.locator('[data-test="input"] textarea').first();
const runButton = (page: Page) => page.locator('[data-test="run"]');

async function expectInvalidInput(page: Page, input: string, what: string, todo: string) {
  await textInput(page).fill(input);
  await runButton(page).click();
  const why = page.locator('.vk-why span');
  await expect(why.nth(0)).toHaveText(`What happened: ${what}`);
  await expect(why.nth(1)).toHaveText(`What to do: ${todo}`);
  await expect(page.locator('[data-test="output"]')).toHaveCount(0);
}

const what = 'What you typed is not something this tool can use.';

test.describe('Tool - DNS test input validation', () => {
  test('rejects a name that is not a domain for the selected record type', async ({ page }) => {
    await page.goto('/dns-tester');
    await expectInvalidInput(page, 'not a domain', what, 'Type a domain such as example.com, or an IP address when the type is PTR.');
  });
});

test.describe('Tool - Globalping input validation', () => {
  test('ping rejects a target that is not a site or IP', async ({ page }) => {
    await page.goto('/globalping-ping');
    await expectInvalidInput(page, 'not a host', what, 'Type a site name (example.com) or a public IP address.');
  });

  test('MTR rejects a target that is not a site or IP', async ({ page }) => {
    await page.goto('/globalping-mtr');
    await expectInvalidInput(page, 'not a host', what, 'Type a site name (example.com) or a public IP address.');
  });
});

test.describe('Tool - IP lookup input validation', () => {
  test('rejects a value that is not an IP address', async ({ page }) => {
    await page.goto('/ipapi-is-lookup');
    await expectInvalidInput(page, 'not-an-ip', what, 'Type an IP address such as 8.8.8.8, or leave the box empty.');
  });
});

test.describe('Tool - Whois lookup input validation', () => {
  test('rejects text that is not a domain, IP or AS number', async ({ page }) => {
    await page.goto('/rdap-whois');
    await expectInvalidInput(page, 'not a domain', what, 'Type a domain (example.com), an IP address (8.8.8.8) or an AS number (AS15169).');
  });
});

test.describe('Tool - DNS query input validation', () => {
  test('shows the domain message and disables the query on empty input', async ({ page }) => {
    await page.goto('/dns-query');
    const domain = page.getByLabel('Domain name', { exact: true });
    const feedback = page.locator('.c-input-text.error .feedback');
    const query = page.getByRole('button', { name: 'Query DNS', exact: true });

    await domain.fill('not a domain');
    await expect(feedback).toHaveText('Please enter a valid domain name');
    await expect(feedback).toBeVisible();

    await domain.fill('example.com');
    await expect(feedback).toHaveCount(0);
    await expect(query).toBeEnabled();

    await domain.fill('');
    await expect(feedback).toHaveText('Please enter a valid domain name');
    await expect(query).toBeDisabled();
  });
});

test.describe('Tool - TCP port tester input validation', () => {
  test('refuses a port the public service does not check', async ({ page }) => {
    await page.goto('/tcp-udp-port-tester?target=example.com&port=9999');
    await page.getByRole('button', { name: 'Check TCP port', exact: true }).click();
    const alert = page.locator('.n-alert').filter({ hasText: 'This port cannot be checked.' });
    await expect(alert).toHaveText('This port cannot be checked. Use one of the ports listed above.');
    await expect(page.locator('.n-card-title', { hasText: 'Result' })).toHaveCount(0);
  });
});

test.describe('Tool - Ping target limit', () => {
  test('explains a CIDR that expands past four addresses without sending requests', async ({ page }) => {
    await page.goto('/ping');
    await page.locator('textarea').first().fill('10.0.0.0/29');
    await page.getByRole('button', { name: 'Ping All', exact: true }).click();

    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    const cells = rows.first().locator('td');
    await expect(cells.nth(0)).toHaveText('10.0.0.0/29');
    await expect(cells.nth(1)).toHaveText('-');
    await expect(cells.nth(2)).toHaveText('Unreachable');
    await expect(cells.nth(3)).toHaveText('-');
    await expect(cells.nth(4)).toHaveText('-');
    await expect(cells.nth(5)).toHaveText('Enter no more than 4 IPs, CIDRs, or host names per run.');
  });
});

test.describe('Tool - Server tool controls', () => {
  test('URL redirection checker waits for a URL and reveals preview bytes with the body switch', async ({ page }) => {
    await page.goto('/url-redirection-checker');
    const inspect = page.getByRole('button', { name: 'Inspect Redirect Chain', exact: true });
    await expect(inspect).toBeDisabled();

    await page.getByPlaceholder('https://example.com', { exact: true }).fill('https://example.com');
    await expect(inspect).toBeEnabled();

    await expect(page.getByText('Preview Bytes:', { exact: true })).toHaveCount(0);
    await page.locator('.n-switch').click();
    await expect(page.getByText('Preview Bytes:', { exact: true })).toBeVisible();
  });

  test('multi link downloader enables starting only with links and Clear removes them', async ({ page }) => {
    await page.goto('/multi-link-downloader');
    const start = page.getByRole('button', { name: 'Start Download', exact: true });
    const clear = page.getByRole('button', { name: 'Clear', exact: true });
    const links = page.locator('textarea').first();

    await expect(start).toBeDisabled();
    await links.fill('https://example.com/a');
    await expect(start).toBeEnabled();

    await clear.click();
    await expect(links).toHaveValue('');
    await expect(start).toBeDisabled();
  });
});