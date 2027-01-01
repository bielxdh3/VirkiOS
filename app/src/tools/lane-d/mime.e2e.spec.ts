import { type Locator, type Page, expect, test } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const encodeInput = (page: Page) => page.getByLabel('String to encode', { exact: true });
const decodeInput = (page: Page) => page.getByLabel('Encoded string to decode', { exact: true });

async function expectAreaText(area: Locator, expected: string) {
  await expect
    .poll(async () => {
      if ((await area.count()) === 0) {
        return '';
      }
      return (await area.first().innerText()).trim();
    })
    .toBe(expected);
}

const errorAlert = (page: Page) =>
  page.locator('.c-alert').filter({ hasText: 'Invalid encoded word. Use a valid RFC 2047 word' });

test.describe('Tool - MIME Encoding Converter', () => {
  test('encodes unicode text in Q and B formats and clears empty input', async ({ page }) => {
    await page.goto('/mime-converter');
    const encode = card(page, 'Encode string in Encoded-Word format');
    const outputs = encode.getByTestId('area-content');

    await encodeInput(page).fill('Café ☕');
    await expectAreaText(outputs.nth(0), '=?UTF-8?Q?Caf=C3=A9_=E2=98=95?=');
    await expectAreaText(outputs.nth(1), '=?UTF-8?B?Q2Fmw6kg4piV?=');

    await encodeInput(page).fill('Hello World');
    await expectAreaText(outputs.nth(0), '=?UTF-8?Q?Hello_World?=');
    await expectAreaText(outputs.nth(1), '=?UTF-8?B?SGVsbG8gV29ybGQ=?=');

    await encodeInput(page).fill('');
    await expect
      .poll(async () => (await outputs.allInnerTexts()).map(text => text.trim()).filter(Boolean))
      .toEqual([]);
  });

  test('decodes Q, B, joined and plain text values', async ({ page }) => {
    await page.goto('/mime-converter');
    const decode = card(page, 'Decode string in Encoded-Word format');
    const output = decode.getByTestId('area-content');

    await decodeInput(page).fill('=?UTF-8?Q?Caf=C3=A9_=E2=98=95?=');
    await expectAreaText(output, 'Café ☕');

    await decodeInput(page).fill('=?UTF-8?B?Q2Fmw6kg4piV?=');
    await expectAreaText(output, 'Café ☕');

    await decodeInput(page).fill('Subject: =?UTF-8?Q?Caf=C3=A9?= =?UTF-8?Q?_Time?=');
    await expectAreaText(output, 'Subject: Café Time');

    await decodeInput(page).fill('plain subject');
    await expectAreaText(output, 'plain subject');
  });

  test('shows a clear error and clears the output for malformed encoded words', async ({ page }) => {
    await page.goto('/mime-converter');
    const decode = card(page, 'Decode string in Encoded-Word format');
    const output = decode.getByTestId('area-content');

    await decodeInput(page).fill('=?UTF-8?Q?Caf=C3=A9');
    await expect(errorAlert(page)).toBeVisible();
    await expect(output).toHaveCount(0);

    await decodeInput(page).fill('=?UTF-8?B?not-base64?=');
    await expect(errorAlert(page)).toBeVisible();
    await expect(output).toHaveCount(0);

    await decodeInput(page).fill('=?UTF-8?Q?Caf=C3=A9?=');
    await expect(errorAlert(page)).toHaveCount(0);
    await expectAreaText(output, 'Café');
  });
});