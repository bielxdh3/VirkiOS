import { expect, test } from '@playwright/test';

test('curl-generator: exact commands for methods, bodies, headers, and options', async ({ page }) => {
  await page.goto('/curl-generator');

  const url = page.locator('.tool-content .n-form-item').filter({ hasText: 'Url:' }).locator('input');
  await url.fill('https://example.test/items');
  const method = page.locator('.tool-content .n-form-item').filter({ hasText: 'Method:' }).locator('.n-select');
  const output = page.getByTestId('area-content');
  const chooseMethod = async (value: string) => {
    await method.click();
    await page.locator('.n-base-select-option:visible').getByText(value, { exact: true }).click();
  };

  for (const verb of ['GET', 'POST', 'PUT', 'DELETE', 'PATCH']) {
    await chooseMethod(verb);
    await expect(output).toHaveText(`curl -X ${verb} "https://example.test/items"`);
  }

  await page.getByPlaceholder('Enter JSON body', { exact: true }).fill('{"answer":42}');
  const header = page.locator('.tool-content .c-card').filter({ hasText: 'HTTP Headers:' });
  await header.getByPlaceholder('Header', { exact: true }).fill('X-Request-Id');
  await header.getByPlaceholder('Value', { exact: true }).fill('lane-c');
  const jsonCommand =
    `curl -X PATCH "https://example.test/items" -H "X-Request-Id: lane-c" ` +
    `-H "Content-Type: application/json" --data '{"answer":42}'`;
  await expect(output).toHaveText(jsonCommand);

  const flags = [
    '--compressed',
    '--compressed-ssh',
    '--fail',
    '--fail-early',
    '--head',
    '--include',
    '--insecure',
    '--ipv4',
    '--ipv6',
    '--list-only',
    '--location',
    '--location-trusted',
    '--no-keepalive',
    '--show-error',
    '--silent',
    '--ssl',
    '--sslv2',
    '--sslv3',
    '--verbose',
  ];
  const options = page.locator('.tool-content .c-card').filter({ hasText: 'Options:' }).locator('.n-checkbox');
  await expect(options).toHaveCount(flags.length);
  for (let i = 0; i < flags.length; i++) {
    await options.nth(i).click();
  }
  const allFlags = flags.join(' ');
  await expect(output).toHaveText(`${jsonCommand} ${allFlags}`);

  await page.locator('.tool-content .n-radio').filter({ hasText: 'Multipart Form-Data' }).click();
  const form = page.locator('.tool-content .c-card').filter({ hasText: 'Form entries:' });
  await form.getByPlaceholder('Key', { exact: true }).fill('item');
  await form.getByPlaceholder('Value', { exact: true }).fill('record');
  await expect(output).toHaveText(
    `curl -X PATCH "https://example.test/items" -H "X-Request-Id: lane-c" -F "item=record" ${allFlags}`,
  );
});
