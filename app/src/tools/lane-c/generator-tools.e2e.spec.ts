import { type Locator, type Page, expect, test } from '@playwright/test';

async function seedRandom(page: Page, seed = 0) {
  await page.addInitScript((initialSeed) => {
    const state = window as unknown as { __laneCSeed: number };
    const storedSeed = sessionStorage.getItem('__laneCSeed');
    state.__laneCSeed = storedSeed === null ? initialSeed : Number(storedSeed);
    Object.defineProperty(window.crypto, 'getRandomValues', {
      configurable: true,
      value: (array: { fill: (value: number) => void }) => {
        array.fill(state.__laneCSeed);
        return array;
      },
    });
  }, seed);
}

async function setSeed(page: Page, seed: number) {
  await page.evaluate((nextSeed) => {
    (window as unknown as { __laneCSeed: number }).__laneCSeed = nextSeed;
    sessionStorage.setItem('__laneCSeed', String(nextSeed));
  }, seed);
}

async function reloadWithSeed(page: Page, seed: number) {
  await setSeed(page, seed);
  await page.reload();
}

async function setNumber(input: Locator, value: string) {
  await input.fill(value);
  await input.press('Enter');
}

async function refresh(page: Page) {
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
}

const switchFor = (page: Page, label: string) =>
  page.locator('.tool-content .n-form-item').filter({ hasText: label }).locator('.n-switch');

test('nanoid-generator: every alphabet option, lookalike filter, length and count produces exact IDs', async ({ page }) => {
  await seedRandom(page, 0);
  await page.goto('/nanoid-generator');
  const output = page.locator('.uuid-display textarea');
  await expect(output).toHaveValue('a'.repeat(21));

  const length = page.locator('.tool-content .n-input-number input').nth(0);
  const quantity = page.locator('.tool-content .n-input-number input').nth(1);
  await setNumber(length, '5');
  await setNumber(quantity, '3');
  await expect(output).toHaveValue('aaaaa\naaaaa\naaaaa');

  const lookalikes = page.locator('.tool-content .column > div').filter({ hasText: 'Exclude lookalikes' }).locator('.n-switch');
  await setSeed(page, 40);
  await lookalikes.click();
  await expect(output).toHaveValue(/^[^1lI0Oo]{5}\n[^1lI0Oo]{5}\n[^1lI0Oo]{5}$/);
  await setSeed(page, 0);
  await lookalikes.click();
  await expect(output).toHaveValue('aaaaa\naaaaa\naaaaa');

  const toggle = async (label: string, expected: string) => {
    const labelNode = page.locator('.tool-content .column > div').filter({ hasText: label }).locator('.n-switch');
    await labelNode.click();
    await expect(output).toHaveValue([expected.repeat(5), expected.repeat(5), expected.repeat(5)].join('\n'));
  };

  const numbersSwitch = page.locator('.tool-content .column > div').filter({ hasText: 'Numbers' }).locator('.n-switch');
  await numbersSwitch.click();
  await expect(output).toHaveValue('aaaaa\naaaaa\naaaaa');
  await lookalikes.click();
  await expect(output).toHaveValue('aaaaa\naaaaa\naaaaa');
  await lookalikes.click();
  await numbersSwitch.click();

  await toggle('Lowercase', 'A');
  await toggle('Uppercase', '0');
  await toggle('Numbers', '-');
  await toggle('Symbols', '5');
});

test('random-numbers-generator: both modes, case, denied characters, length and count produce exact output', async ({ page }) => {
  await seedRandom(page, 0);
  await page.goto('/random-numbers-generator');
  const output = page.locator('.number-display textarea');
  await expect(output).toHaveValue('0'.repeat(64));

  await setSeed(page, 10);
  await page.reload();
  await expect(output).toHaveValue('a'.repeat(64));
  await switchFor(page, 'To uppercase digits').click();
  await expect(output).toHaveValue('A'.repeat(64));

  const length = page.locator('.tool-content .n-input-number input').nth(0);
  const count = page.locator('.tool-content .n-input-number input').nth(1);
  await setNumber(length, '4');
  await setNumber(count, '2');
  await expect(output).toHaveValue('AAAA\nAAAA');

  await page.locator('.tool-content .n-radio').filter({ hasText: /^\s*Decimal\s*$/ }).click();
  await expect(output).toHaveValue('0000\n0000');

  const denied = page.getByPlaceholder('Put denied characters here...');
  await denied.fill('0');
  await expect(output).toHaveValue('2222\n2222');

  await denied.fill('');
  await page.locator('.tool-content .n-radio').filter({ hasText: 'Hexadecimal' }).click();
  await expect(output).toHaveValue('AAAA\nAAAA');
  await denied.fill('a');
  await expect(output).toHaveValue('BBBB\nBBBB');
});

test('token-generator: every alphabet switch, ambiguity and denied characters produces exact output', async ({ page }) => {
  await seedRandom(page, 0);
  await page.goto('/token-generator');
  const output = page.getByPlaceholder('The token...');
  await expect(output).toHaveValue('A'.repeat(64));
  await refresh(page);
  await expect(output).toHaveValue('A'.repeat(64));

  const length = page.locator('.tool-content .n-input-number input').nth(0);
  const count = page.locator('.tool-content .n-input-number input').nth(1);
  await setNumber(length, '5');
  await setNumber(count, '3');
  const exact = (char: string) => [char.repeat(5), char.repeat(5), char.repeat(5)].join('\n');
  await expect(output).toHaveValue(exact('A'));

  const denied = page.getByPlaceholder('Put characters to deny from token');
  await denied.fill('A');
  await expect(output).toHaveValue(exact('B'));
  await denied.fill('');
  await expect(output).toHaveValue(exact('A'));

  await switchFor(page, 'Uppercase (ABC...)').click();
  await expect(output).toHaveValue(exact('a'));
  await switchFor(page, 'Lowercase (abc...)').click();
  await expect(output).toHaveValue(exact('2'));
  await switchFor(page, 'Lowercase (abc...)').click();
  await expect(output).toHaveValue(exact('a'));
  await switchFor(page, 'Uppercase (ABC...)').click();
  await expect(output).toHaveValue(exact('A'));

  await reloadWithSeed(page, 52);
  await setNumber(length, '5');
  await setNumber(count, '3');
  await expect(output).toHaveValue(exact('6'));
  const allowAmbiguous = switchFor(page, 'Allows Visually Ambigous Characters');
  await allowAmbiguous.click();
  await expect(output).toHaveValue(exact('0'));
  await allowAmbiguous.click();
  await expect(output).toHaveValue(exact('6'));

  await reloadWithSeed(page, 48);
  await setNumber(length, '5');
  await setNumber(count, '3');
  await expect(output).toHaveValue(exact('2'));
  await switchFor(page, 'Numbers (123...)').click();
  await expect(output).toHaveValue(exact('A'));
  await switchFor(page, 'Numbers (123...)').click();
  await expect(output).toHaveValue(exact('2'));

  await reloadWithSeed(page, 56);
  await setNumber(length, '5');
  await setNumber(count, '3');
  await expect(output).toHaveValue(exact('A'));
  await switchFor(page, 'Symbols (!-;...)').click();
  await expect(output).toHaveValue(exact('.'));
  await switchFor(page, 'Symbols (!-;...)').click();
  await expect(output).toHaveValue(exact('A'));
});

test('passphrase-generator: word count, numbers, capitalization, separator, salt, count and length error', async ({ page }) => {
  await seedRandom(page, 0);
  await page.goto('/passphrase-generator');
  const output = page.locator('.passphrase-display textarea');
  await expect(output).toHaveValue(/^[a-z'’-]+$/);

  const inputs = page.locator('.tool-content .n-input-number input');
  await setNumber(inputs.nth(0), '3');
  await setNumber(inputs.nth(1), '1');
  await setNumber(inputs.nth(4), '2');
  await page.locator('.tool-content .n-form-item').filter({ hasText: 'Capitalize' }).locator('.n-switch').click();
  await page.getByPlaceholder('Put separator char').fill('|');
  await page.getByPlaceholder('Put characters to appended to end of passphrase').fill('!');

  await expect(output).toHaveValue(/!$/);
  const lines = (await output.inputValue()).split('\n');
  expect(lines).toHaveLength(2);
  for (const line of lines) {
    expect(line).toMatch(/^[A-Z][a-z|0-9'’-]*!$/);
    const tokens = line.slice(1, -1).split('|');
    expect(tokens.length).toBeGreaterThanOrEqual(3);
    const numbered = tokens.filter(token => /\d$/.test(token));
    expect(numbered).toHaveLength(1);
    const numberText = numbered[0]?.match(/\d+$/)?.[0] ?? '';
    expect(Number(numberText)).toBeGreaterThanOrEqual(1);
    expect(Number(numberText)).toBeLessThanOrEqual(100);
  }
});

test('passphrase-generator: impossible length window shows the exact message', async ({ page }) => {
  await seedRandom(page, 0);
  await page.goto('/passphrase-generator');
  const inputs = page.locator('.tool-content .n-input-number input');
  await setNumber(inputs.nth(0), '1');
  await setNumber(inputs.nth(2), '100');
  await setNumber(inputs.nth(3), '100');
  await expect(page.locator('.passphrase-display textarea')).toHaveValue(
    '# Cannot generate a passphrase of [100 - 100] characters with current settings, try to change words count',
  );
});

test('uuid-generator: every version, namespace, case, hyphen and invalid namespace produces exact output', async ({ page }) => {
  await seedRandom(page, 0);
  await page.addInitScript(() => {
    Date.now = () => 1609477200000;
    Object.defineProperty(window.crypto, 'randomUUID', {
      configurable: true,
      value: () => '00000000-0000-4000-8000-000000000000',
    });
  });
  await page.goto('/uuid-generator');
  const output = page.locator('.uuid-display textarea');
  await expect(output).toHaveValue('00000000-0000-4000-8000-000000000000');

  const quantity = page.locator('.tool-content .n-input-number input').first();
  await setNumber(quantity, '3');
  await expect(output).toHaveValue([
    '00000000-0000-4000-8000-000000000000',
    '00000000-0000-4000-8000-000000000000',
    '00000000-0000-4000-8000-000000000000',
  ].join('\n'));
  await setNumber(quantity, '1');

  await page.getByTestId('NIL').click();
  await expect(output).toHaveValue('00000000-0000-0000-0000-000000000000');

  const name = page.getByPlaceholder('Name', { exact: true });
  const namespace = page.getByPlaceholder('Namespace');
  await page.getByTestId('v3').click();
  await name.fill('example.com');
  await expect(output).toHaveValue('a0473a67-27a1-3c05-a2d1-5c134639347f');
  await page.getByRole('button', { name: 'DNS', exact: true }).click();
  await expect(output).toHaveValue('9073926b-929f-31c2-abc9-fad77ae3e8eb');
  await page.getByRole('button', { name: 'OID', exact: true }).click();
  await expect(output).toHaveValue('109f8204-164d-33ef-871d-d92c373e8c66');
  await page.getByRole('button', { name: 'X500', exact: true }).click();
  await expect(output).toHaveValue('11c2f001-e3a4-3ad0-90f7-88ac418c36b8');

  await namespace.fill('bad');
  await expect(page.getByText('Invalid UUID')).toBeVisible();
  await expect(output).toHaveValue('');
  await page.getByRole('button', { name: 'URL', exact: true }).click();
  await expect(output).toHaveValue('a0473a67-27a1-3c05-a2d1-5c134639347f');

  await page.getByTestId('v5').click();
  await expect(output).toHaveValue('a5cf6e8e-4cfa-5f31-a804-6de6d1245e26');
  await page.getByRole('button', { name: 'DNS', exact: true }).click();
  await expect(output).toHaveValue('cfbff0d1-9375-5685-968c-48ce8b15ae17');
  await page.getByRole('button', { name: 'OID', exact: true }).click();
  await expect(output).toHaveValue('eb6106fd-8a37-5395-b3f7-7cb93195fdba');
  await page.getByRole('button', { name: 'X500', exact: true }).click();
  await expect(output).toHaveValue('f014ed3c-177a-541e-a840-fc330670f8e8');

  const checkbox = (label: string) => page.locator('.tool-content .n-checkbox').filter({ hasText: label });
  await page.getByRole('button', { name: 'DNS', exact: true }).click();
  await expect(output).toHaveValue('cfbff0d1-9375-5685-968c-48ce8b15ae17');
  await checkbox('Uppercase').click();
  await expect(output).toHaveValue('CFBFF0D1-9375-5685-968C-48CE8B15AE17');
  await checkbox('No hyphen').click();
  await expect(output).toHaveValue('CFBFF0D193755685968C48CE8B15AE17');
  await checkbox('No hyphen').click();
  await checkbox('Uppercase').click();

  const patterns: [string, RegExp][] = [
    ['v1', /^[0-9a-f]{8}-[0-9a-f]{4}-1[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/],
    ['v4', /^00000000-0000-4000-8000-000000000000$/],
    ['v6', /^[0-9a-f]{8}-[0-9a-f]{4}-6[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/],
    ['v7', /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/],
  ];
  for (const [version, pattern] of patterns) {
    await page.getByTestId(version).click();
    await expect(output).toHaveValue(pattern);
  }
});

test('otp-code-generator-and-validator: TOTP, HOTP counters, epoch fields, key URI and validation errors', async ({ page }) => {
  await page.addInitScript(() => {
    Date.now = () => 1609477200000;
  });
  await page.goto('/otp-generator');
  const secret = page.getByPlaceholder('Paste your TOTP secret...');
  await secret.fill('ITTOOLS');
  await expect(page.getByPlaceholder('Secret in hex will be displayed here')).toHaveValue('44e6e72e02');
  await expect(page.getByTestId('previous-otp')).toHaveText('028034');
  await expect(page.getByTestId('current-otp')).toHaveText('162195');
  await expect(page.getByTestId('next-otp')).toHaveText('452815');
  await expect(page.getByPlaceholder('Epoch in sec will be displayed here')).toHaveValue('1609477200');
  await expect(page.getByPlaceholder('Iteration count will be displayed here')).toHaveValue('53649240');
  await expect(page.getByPlaceholder('Iteration count in hex will be displayed here')).toHaveValue('0000000003329f58');

  const hotp = page.getByPlaceholder('HOTP will be displayed here');
  await expect.poll(() => hotp.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual([
    '915652', '987523', '124592', '569044', '954498', '566932', '779412', '634670', '717002', '057459',
  ]);
  const counter = page.getByPlaceholder('Start counter for HOTP at...');
  await counter.fill('5');
  await expect.poll(() => hotp.evaluateAll(inputs => inputs.map(input => (input as HTMLInputElement).value))).toEqual([
    '566932', '779412', '634670', '717002', '057459', '738944', '736801', '117113', '395846', '928885',
  ]);
  await expect(page.getByText('HOTP 5:', { exact: true })).toBeVisible();

  const keyUri = page.getByRole('link', { name: 'Open Key URI in new tab' });
  await expect(keyUri).toHaveAttribute(
    'href',
    'otpauth://totp/IT-Tools:demo-user?issuer=IT-Tools&secret=ITTOOLS&algorithm=SHA1&digits=6&period=30',
  );

  await secret.fill('!!!');
  await expect(page.getByText('Secret should be a base32 string')).toBeVisible();
  await secret.fill('');
  await expect(page.getByText('Please set a secret')).toBeVisible();
  await secret.fill('ITTOOLS');
  await secret.locator('..').getByRole('button').click();
  await expect(secret).toHaveValue(/^[A-Z2-7]{16}$/);
  await expect(secret).not.toHaveValue('ITTOOLS');
});