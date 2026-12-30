import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

test('json-diff: same, changed, added and removed values, big numbers, only differences and invalid text', async ({ page }) => {
  await page.goto('/json-diff');
  const left = page.getByTestId('leftJson');
  const right = page.getByTestId('rightJson');
  const result = () => page.getByTestId('diff-result').innerText();

  await left.fill('{"foo":"bar"}');
  await right.fill('{ "foo": "bar" }');
  await expect.poll(result).toBe('The provided JSONs are the same');

  await left.fill('{"foo":"bar","old":true}');
  await right.fill('{"foo":"buz","new":null}');
  await expect.poll(result).toBe('{\nfoo: "bar""buz",\nold: true,\nnew: null,\n},');

  // Past what a double holds, the two numbers must still be told apart.
  await left.fill('{"n":12345678901234567890,"same":1}');
  await right.fill('{"n":12345678901234567891,"same":1}');
  await expect.poll(result).toBe('{\nn: 1234567890123456789012345678901234567891,\nsame: 1,\n},');
  await page.getByRole('switch').click();
  await expect.poll(result).toBe('{\nn: 1234567890123456789012345678901234567891,\n},');

  await right.fill('{"n":');
  await expect(page.getByText(texts('json-diff')['message-invalid-json-format'])).toBeVisible();
  await expect(page.getByTestId('diff-result')).toBeHidden();
});

async function field(page: Page, label: string) {
  return page.locator('.n-form-item', { has: page.getByText(label, { exact: true }) }).locator('input');
}

test('eth-transaction-decoder: every field of a transfer, nonce zero, and the reason for bad input', async ({ page }) => {
  const tool = texts('eth-transaction-decoder');
  const dead = '0x000000000000000000000000000000000000dEaD';
  const data = `0xa9059cbb${'0'.repeat(24)}${'0'.repeat(36)}dead${'0'.repeat(61)}3e8`;
  const abi = JSON.stringify([{ type: 'function', name: 'transfer', inputs: [{ name: 'to', type: 'address' }, { name: 'amount', type: 'uint256' }], outputs: [] }]);
  const from = `0x${'1'.repeat(40)}`;
  const to = `0x${'2'.repeat(40)}`;
  await page.goto('/eth-transaction-decoder');
  const abiInput = page.getByPlaceholder(tool['placeholder-paste-abi-json-here']);
  const txInput = page.locator('textarea').nth(1);
  await abiInput.fill(abi);
  await txInput.fill(JSON.stringify({ from, to, data, value: '1000000000000000000', gas: '21000', gasPrice: '5000000000', nonce: 0 }));
  const expected = {
    'label-from': from,
    'label-to': to,
    'label-value': '1.0',
    'label-gas': '21000',
    'label-gas-price': '5.0 gwei',
    'label-nonce': '0',
    'label-method': 'transfer',
    'label-signature': 'transfer(address,uint256)',
  };
  for (const [key, value] of Object.entries(expected)) {
    await expect(await field(page, tool[key])).toHaveValue(value);
  }
  await expect(page.locator('body')).toContainText(`"${dead}",`);
  await expect(page.locator('body')).toContainText('"0x3e8"');

  // Raw call data has no sender, fee or nonce.
  await txInput.fill(data);
  await expect(await field(page, tool['label-from'])).toHaveValue('N/A');
  await expect(await field(page, tool['label-nonce'])).toHaveValue('N/A');
  await expect(await field(page, tool['label-value'])).toHaveValue('0');

  await txInput.fill('{"data":"1234"}');
  await expect(page.getByText('Transaction data must start with 0x')).toBeVisible();
  await abiInput.fill('not json');
  await expect(page.getByText(/JSON5/)).toBeVisible();
});
