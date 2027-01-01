import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const field = (page: Page, id: string) => page.getByTestId(id).locator('input');
const output = (page: Page) => page.getByTestId('converter-output');

async function preset(page: Page, label: string) {
  await page.getByTestId('signal-preset').click();
  await page.locator('.c-select-dropdown-option').filter({ has: page.getByText(label, { exact: true }) }).click();
}

const values = (page: Page) => page.locator('input').evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value));

async function enter(page: Page, id: string, value: string) {
  await field(page, id).fill(value);
  await field(page, id).press('Enter');
}

test('analog-scaling-calculator: scales both ways and rejects a reversed range', async ({ page }) => {
  await page.goto('/analog-scaling-calculator');
  await enter(page, 'converter-input', '20736');
  await expect(page.getByTestId('converter-output')).toHaveText('75 %');
  await page.getByTestId('swap-direction').click();
  await enter(page, 'converter-input', '33.3');
  await expect(page.getByTestId('converter-output')).toHaveText('9206.784');
  await enter(page, 'engineering-min', '200');
  await expect(page.getByText('The engineering min must be lower than the engineering max.')).toBeVisible();
  await expect(page.getByTestId('converter-output')).toHaveText('—');
});

test('analog-scaling-calculator: every preset scales its full scale', async ({ page }) => {
  const tool = texts('analog-scaling-calculator');
  await page.goto('/analog-scaling-calculator');
  const cases: [string, string, string][] = [
    ['preset-siemens-unipolar', '27648', '100 %'],
    ['preset-siemens-bipolar', '0', '50 %'],
    ['preset-schneider', '2500', '25 %'],
    ['preset-12-bits', '4095', '100 %'],
    ['preset-15-bits', '32767', '100 %'],
    ['preset-16-bits', '65535', '100 %'],
  ];
  for (const [key, signal, expected] of cases) {
    await preset(page, tool[key]);
    await enter(page, 'converter-input', signal);
    await expect(output(page)).toHaveText(expected);
  }
});

test('voltage-0-10v-converter: scales a voltage and warns below the live zero', async ({ page }) => {
  await page.goto('/voltage-0-10v-converter');
  await enter(page, 'converter-input', '2.5');
  await expect(page.getByTestId('converter-output')).toHaveText('25 %');
  for (const [label, expected] of [['0-10 V', '50 %'], ['2-10 V', '37.5 %'], ['0-5 V', '100 %'], ['1-5 V', '100 %'], ['±10 V', '75 %']]) {
    await preset(page, label);
    await enter(page, 'converter-input', '5');
    await expect(output(page)).toHaveText(expected);
  }
  await preset(page, '2-10 V');
  await enter(page, 'converter-input', '1');
  await expect(page.getByTestId('input-status')).toContainText('live zero');
  await preset(page, '0-10 V');
  await enter(page, 'converter-input', '2.5');
  await page.getByTestId('swap-direction').click();
  await expect(field(page, 'converter-input')).toHaveValue('25');
  await expect(output(page)).toHaveText('2.5 V');
  await enter(page, 'converter-input', '80');
  await expect(output(page)).toHaveText('8 V');

  await page.getByTestId('swap-direction').click();
  await expect(field(page, 'converter-input')).toHaveValue('8');
  await expect(output(page)).toHaveText('80 %');
  await preset(page, en.analogSignalConverter.texts['preset-custom']);
  await enter(page, 'signal-min', '1');
  await enter(page, 'signal-max', '5');
  await enter(page, 'converter-input', '3');
  await expect(output(page)).toHaveText('50 %');
  await page.getByTestId('swap-direction').click();
  await expect(field(page, 'converter-input')).toHaveValue('50');
  await expect(output(page)).toHaveText('3 V');
  await enter(page, 'converter-input', '25');
  await expect(output(page)).toHaveText('2 V');
  await enter(page, 'signal-min', '5');
  await expect(page.getByText(en.analogSignalConverter.texts['error-signal-range'])).toBeVisible();
  await expect(output(page)).toHaveText('—');
});

test('amortization-calculator: computes the payment and reports bad values', async ({ page }) => {
  const tool = texts('amortization-calculator');
  await page.goto('/amortization-calculator');
  const cells = page.locator('tbody tr td');
  await expect(cells.first()).toContainText('$1,199.10');
  await expect(cells.nth(1)).toContainText('$431,676.38');
  const amount = page.getByLabel('Loan Amount');
  await amount.fill('100000');
  await expect(cells.first()).toContainText('$599.55');
  await amount.fill('0');
  await amount.blur();
  await expect(page.getByText(tool['message-loan-amount-must-be-positive'])).toBeVisible();
  await page.getByLabel('Loan Term').fill('12.5');
  await page.getByLabel('Loan Term').blur();
  await expect(page.getByText(tool['message-loan-term-must-be-positive-integer'])).toBeVisible();
  await page.getByLabel('Interest Rate').fill('101');
  await page.getByLabel('Interest Rate').blur();
  await expect(page.getByText(tool['message-interest-rate-must-be-between-1-and-100'])).toBeVisible();
});

test('color-converter: writes every format and reports an invalid one', async ({ page }) => {
  await page.goto('/color-converter');
  await page.getByTestId('input-name').fill('olive');
  const expected = {
    'input-hex': '#808000',
    'input-rgb': 'rgb(128, 128, 0)',
    'input-hsl': 'hsl(60, 100%, 25%)',
    'input-hwb': 'hwb(60 0% 50%)',
    'input-cmyk': 'device-cmyk(0% 0% 100% 50%)',
    'input-lch': 'lch(52.15% 56.81 99.57)',
  };
  for (const [id, value] of Object.entries(expected)) {
    await expect(page.getByTestId(id)).toHaveValue(value);
  }
  await page.getByTestId('input-hex').fill('not a colour');
  await expect(page.getByText(/Invalid .+ format\./)).toBeVisible();
});

test('date-time-converter: writes every format and reports an invalid date', async ({ page }) => {
  const tool = texts('date-time-converter');
  await page.goto('/date-converter');
  const input = page.getByTestId('date-time-converter-input');
  await input.fill('2023-04-12T23:10:24+02:00');
  const expected = {
    'ISO 8601 UTC': '2023-04-12T21:10:24.000Z',
    'ISO 9075': '2023-04-12 23:10:24',
    'Unix timestamp': '1681333824',
    'RFC 7231': 'Wed, 12 Apr 2023 21:10:24 GMT',
    'Timestamp': '1681333824000',
    'Mongo ObjectID': '64371e400000000000000000',
    'Excel date/time': '45028.88222222222',
  };
  for (const [id, value] of Object.entries(expected)) {
    await expect(page.getByTestId(id)).toHaveValue(value);
  }
  await input.fill('not a date');
  await expect(page.getByText(tool['message-this-date-is-invalid-for-this-format'])).toBeVisible();
});

test('ipv4-range-expander: rounds the range to a block and reports bad addresses', async ({ page }) => {
  const tool = texts('ipv4-range-expander');
  await page.goto('/ipv4-range-expander');
  const start = page.getByPlaceholder('Start IPv4 address...');
  const end = page.getByPlaceholder('End IPv4 address...');
  await start.fill('192.168.1.1');
  await end.fill('192.168.7.255');
  await expect(page.getByTestId('start-address.new')).toHaveText('192.168.0.0');
  await expect(page.getByTestId('addresses-in-range.old')).toHaveText('1,791');
  await expect(page.getByTestId('cidr.new')).toHaveText('192.168.0.0/21');
  await end.fill('192.168.0.255');
  await expect(page.getByText(tool['title-invalid-combination-of-start-and-end-ipv4-address'])).toBeVisible();
  await end.fill('300.1.1.1');
  await expect(page.getByText(tool['message-invalid-ipv4-address'])).toBeVisible();
  await expect(page.getByTestId('result')).toHaveCount(0);
});

test('list-converter: applies every text option', async ({ page }) => {
  await page.goto('/list-converter');
  const input = page.getByTestId('input');
  const output = page.getByTestId('area-content');
  await input.fill('1\n2\n2\n4\n3');
  // Duplicates are removed unless the switch is turned off.
  await expect(output).toHaveText('1, 2, 4, 3');
  await page.getByTestId('removeDuplicates').click();
  await expect(output).toHaveText('1, 2, 2, 4, 3');
  await page.getByTestId('removeDuplicates').click();
  await page.getByTestId('itemPrefix').fill('\'');
  await page.getByTestId('itemSuffix').fill('\'');
  await expect(output).toHaveText('\'1\', \'2\', \'4\', \'3\'');
  await input.fill('(\'test\',\'test2\')');
  await page.getByTestId('outputAsColumn').check();
  await page.getByTestId('splitBySeparator').fill(',');
  await page.getByTestId('listPrefix').fill('(');
  await page.getByTestId('listSuffix').fill(')');
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trim()).toBe('test\ntest2');
});

test('otp-code-generator-and-validator: writes the codes and reports a bad secret', async ({ page }) => {
  const tool = texts('otp-code-generator-and-validator');
  await page.addInitScript(() => {
    Date.now = () => 1609477200000;
  });
  await page.goto('/otp-generator');
  const secret = page.getByPlaceholder(tool['placeholder-paste-your-totp-secret']);
  await secret.fill('ITTOOLS');
  await expect(page.getByPlaceholder(tool['placeholder-secret-in-hex-will-be-displayed-here'])).toHaveValue('44e6e72e02');
  await expect(page.getByTestId('previous-otp')).toHaveText('028034');
  await expect(page.getByTestId('current-otp')).toHaveText('162195');
  await expect(page.getByTestId('next-otp')).toHaveText('452815');
  await secret.fill('!!!');
  await expect(page.getByText(tool['message-secret-should-be-a-base32-string'])).toBeVisible();
  await secret.fill('');
  await expect(page.getByText(tool['message-please-set-a-secret'])).toBeVisible();
});

test('password-strength-analyser: estimates the time to crack', async ({ page }) => {
  await page.goto('/password-strength-analyser');
  await page.getByTestId('password-input').fill('ABCabc123!@#');
  await expect(page.getByTestId('crack-duration')).toHaveText('15,091 millennia, 3 centuries');
});

test('hash-text: writes the known digests of a text', async ({ page }) => {
  await page.goto('/hash-text?encoding=Hex');
  await page.getByPlaceholder('Your string to hash...').fill('abc');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining([
    '900150983cd24fb0d6963f7d28e17f72',
    'a9993e364706816aba3e25717850c26c9cd0d89d',
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    '024d0127',
  ]));
});

test('markdown-preview: renders headings and emphasis', async ({ page }) => {
  await page.goto('/markdown-preview');
  await page.getByTestId('markdown-input').fill('# Hello World\n\n**Bold** and *italic*');
  const preview = page.getByTestId('markdown-preview');
  await expect(preview.locator('h1')).toHaveText('Hello World');
  await expect(preview.locator('strong')).toHaveText('Bold');
  await expect(preview.locator('em')).toHaveText('italic');
});

test('integer-base-converter: converts a number and reports a bad digit', async ({ page }) => {
  const tool = texts('integer-base-converter');
  await page.goto('/base-converter');
  const input = page.getByPlaceholder(tool['placeholder-put-your-number-here-ex-42']);
  await input.fill('255');
  await expect.poll(() => values(page)).toEqual(expect.arrayContaining(['11111111', '377', 'ff']));
  await input.fill('abc');
  await expect(page.getByText(/Invalid digit ".+" for base 10\./)).toBeVisible();
});

test('list-converter: trims, lowers, sorts, filters and unwraps items', async ({ page }) => {
  const tool = texts('list-converter');
  await page.goto('/list-converter');
  const input = page.getByTestId('input');
  const shows = (expected: string) => expect.poll(async () => (await page.getByTestId('area-content').innerText()).replace(/\r/g, '')).toBe(expected);
  const toggle = (key: string) => page.locator('.n-form-item').filter({ hasText: tool[key] }).last().getByRole('switch').click();
  await input.fill('B\n a \nc\na');
  await shows('B, a, c');
  await toggle('label-trim-list-items');
  await shows('B,  a , c, a');
  await toggle('label-trim-list-items');
  await toggle('label-convert-to-lowercase');
  await shows('b, a, c');
  await toggle('label-keep-line-breaks');
  await shows('b, \na, \nc');
  await toggle('label-keep-line-breaks');
  await page.getByTestId('itemsSeparator').fill(' | ');
  await shows('b | a | c');
  await page.getByTestId('sortList').click();
  await page.locator('.c-select-dropdown-option').filter({ hasText: tool['label-sort-ascending'] }).click();
  await shows('a | b | c');
  await page.getByTestId('filterRegex').fill('[ab]');
  await shows('a | b');
  await page.getByTestId('notFilterRegex').fill('b');
  await shows('a');
  await page.getByTestId('notFilterRegex').fill('');
  await input.fill('xay\nxby');
  await page.getByTestId('filterRegex').fill('');
  await page.getByTestId('removeItemPrefix').fill('x');
  await page.getByTestId('removeItemSuffix').fill('y');
  await shows('a | b');
});
