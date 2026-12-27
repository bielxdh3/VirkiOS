import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Calculators and converters: known input through the UI, exact shown content.
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function choose(page: Page, option: string, nth = 0) {
  await page.locator('.c-select-input').nth(nth).click();
  await page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true }).click();
}

async function area(page: Page, expected: string, nth = 0) {
  const output = page.getByTestId('area-content').nth(nth);
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trimEnd()).toBe(expected);
}

const field = (page: Page, label: string) => page.getByLabel(label.trim(), { exact: true });

test.describe('Converters - chmod-calculator', () => {
  const tool = texts('chmod-calculator');

  async function shows(page: Page, octal: string, symbolic: string) {
    await expect(page.locator('.octal-result').nth(0)).toHaveText(octal);
    await expect(page.locator('.octal-result').nth(1)).toHaveText(symbolic);
  }

  test('follows the checkboxes, both text inputs and the umask', async ({ page }) => {
    await page.goto('/chmod-calculator');
    // Owner read and write, group read, public read.
    for (const index of [0, 3, 1, 2]) {
      await page.getByRole('checkbox').nth(index).click();
    }
    await shows(page, '644', 'rw-r--r--');
    await expect(field(page, tool['label-octal'])).toHaveValue('133');
    await expect(field(page, tool['label-symbolic'])).toHaveValue('umask u=rw,g=r,o=r');
    await page.getByPlaceholder(tool['placeholder-put-your-octal-permissions-here']).fill('755');
    await shows(page, '755', 'rwxr-xr-x');
    await page.getByPlaceholder(tool['placeholder-put-your-symbolic-permissions-here']).fill('rwsr-sr-t');
    await shows(page, '7755', 'rwsr-sr-t');
  });

  test('shows special bits without execute as capital letters', async ({ page }) => {
    await page.goto('/chmod-calculator');
    await page.getByPlaceholder(tool['placeholder-put-your-octal-permissions-here']).fill('7644');
    await shows(page, '7644', 'rwSr-Sr-T');
    await page.getByPlaceholder(tool['placeholder-put-your-octal-permissions-here']).fill('000');
    await page.getByPlaceholder(tool['placeholder-put-your-symbolic-permissions-here']).fill('rwSr--r--');
    await shows(page, '4644', 'rwSr--r--');
  });

  test('reports invalid permission strings', async ({ page }) => {
    await page.goto('/chmod-calculator');
    await page.getByPlaceholder(tool['placeholder-put-your-octal-permissions-here']).fill('888');
    await expect(page.getByText(tool['message-invalid-octal-permission-string'])).toBeVisible();
    await page.getByPlaceholder(tool['placeholder-put-your-symbolic-permissions-here']).fill('abc');
    await expect(page.getByText(tool['message-invalid-symbolic-permission-string'])).toBeVisible();
  });
});

test.describe('Converters - mac-address-converter', () => {
  const tool = texts('mac-address-converter');

  test('shows every format of an address', async ({ page }) => {
    await page.goto('/mac-address-converter');
    await page.getByPlaceholder(tool['placeholder-type-mac-address']).fill('00:1A:2B:3C:4D:5E');
    for (const [label, value] of [
      ['label-canonical-ietf-format', '00:1a:2b:3c:4d:5e'],
      ['label-canonical-format', '00.1A.2B.3C.4D.5E'],
      ['label-canonical-ieee-format', '00-1A-2B-3C-4D-5E'],
      ['label-cisco', '001a.2b3c.4d5e'],
      ['label-hex', '1a2b3c4d5e'],
      ['label-decimal', '112394521950'],
      ['label-eui-64-canonical-ietf-format', '00:1a:2b:ff:fe:3c:4d:5e'],
      ['label-eui-64-canonical-ieee-format', '00-1A-2B-FF-FE-3C-4D-5E'],
      ['label-eui-64-cisco', '001a.2bff.fe3c.4d5e'],
      ['label-eui-64-ipv6-canonical-ietf-format', '02:1a:2b:ff:fe:3c:4d:5e'],
      ['label-eui-64-ipv6-canonical-ieee-format', '02-1A-2B-FF-FE-3C-4D-5E'],
      ['label-eui-64-ipv6-cisco', '021a.2bff.fe3c.4d5e'],
      ['label-link-local-ipv6', 'fe80::21a:2bff:fe3c:4d5e'],
    ]) {
      await expect(field(page, tool[label]), label).toHaveValue(value);
    }
  });

  test('reports an invalid address', async ({ page }) => {
    await page.goto('/mac-address-converter');
    await page.getByPlaceholder(tool['placeholder-type-mac-address']).fill('zz:zz');
    await expect(page.getByRole('alert').or(page.locator('.c-alert'))).toContainText('Invalid MAC address: zz:zz');
  });
});

test.describe('Converters - ip-range-to-cidr', () => {
  const tool = texts('ip-range-to-cidr');

  async function range(page: Page, start: string, end: string) {
    await page.getByPlaceholder(tool['placeholder-start-ipv4-6-address']).fill(start);
    await page.getByPlaceholder(tool['placeholder-end-ipv4-6-address']).fill(end);
  }

  for (const [start, end, blocks] of [
    ['192.168.1.1', '192.168.1.6', ['192.168.1.1/32', '192.168.1.2/31', '192.168.1.4/31', '192.168.1.6/32']],
    ['10.0.0.0', '10.0.0.255', ['10.0.0.0/24']],
    ['2001:db8::', '2001:db8::3', ['2001:db8::/126']],
  ] as const) {
    test(`covers ${start} to ${end}`, async ({ page }) => {
      await page.goto('/ip-range-to-cidr');
      await range(page, start, end);
      await expect(page.getByTestId('result').locator('li')).toHaveText([...blocks]);
    });
  }

  test('explains a reversed range, mixed versions and a bad address', async ({ page }) => {
    await page.goto('/ip-range-to-cidr');
    await range(page, '10.0.0.9', '10.0.0.1');
    await expect(page.getByText(tool['title-invalid-combination-of-start-and-end-ipv4-6-address'])).toBeVisible();
    await page.getByRole('button', { name: tool['tag-switch-start-and-end-ipv4-6-address'] }).click();
    await expect(page.getByTestId('result').locator('li')).toHaveText(['10.0.0.1/32', '10.0.0.2/31', '10.0.0.4/30', '10.0.0.8/31']);
    await range(page, '10.0.0.1', '2001:db8::1');
    await expect(page.getByText(tool['title-invalid-combination-of-ip-version-4-6'])).toBeVisible();
    await range(page, 'nope', '10.0.0.1');
    await expect(page.getByText(tool['message-invalid-ipv4-6-address'])).toBeVisible();
    await expect(page.getByTestId('result')).toHaveCount(0);
  });
});

test.describe('Converters - integers-to-ip', () => {
  const tool = texts('integers-to-ip');

  for (const [base, value] of [
    ['label-binary', '11000000101010000000000100000001'],
    ['label-octal', '30052000401'],
    ['label-decimal', '3232235777'],
    ['label-hexadecimal', 'C0A80101'],
  ]) {
    test(`converts from ${base}`, async ({ page }) => {
      await page.goto('/integers-to-ip');
      const input = page.getByPlaceholder(tool['placeholder-put-your-number-here-ex-3232235777']);
      await input.fill('0');
      await choose(page, tool[base]);
      await input.fill(value);
      await expect(field(page, tool['label-formatted-ipv4'])).toHaveValue('192.168.1.1');
      await expect(field(page, tool['label-formatted-ipv6'])).toHaveValue('::c0a8:101');
    });
  }

  test('accepts a prefix and reports a digit outside the base', async ({ page }) => {
    await page.goto('/integers-to-ip');
    const input = page.getByPlaceholder(tool['placeholder-put-your-number-here-ex-3232235777']);
    await input.fill('0x0A000001');
    await expect(field(page, tool['label-formatted-ipv4'])).toHaveValue('10.0.0.1');
    await input.fill('12g');
    await expect(field(page, tool['label-formatted-ipv4'])).toHaveValue(/Invalid digit/);
  });
});

test.describe('Converters - cidr-in-cidr', () => {
  const tool = texts('cidr-in-cidr');

  async function compare(page: Page, base: string, other: string) {
    await page.getByPlaceholder(tool['placeholder-the-ipv4-6-cidr']).fill(base);
    await page.getByPlaceholder(tool['placeholder-the-an-ipv4-6-cidr-range-mask-wildcard']).fill(other);
  }

  test('decides inclusion and lists the base subnet', async ({ page }) => {
    await page.goto('/cidr-in-cidr');
    const included = page.getByText(tool['tag-included'], { exact: true });
    const excluded = page.getByText(tool['tag-not-included'], { exact: true });
    await compare(page, '192.168.0.1/24', '192.168.1.1');
    await expect(excluded).toBeVisible();
    await compare(page, '192.168.0.1/24', '192.168.0.200');
    await expect(included).toBeVisible();
    await expect(page.locator('tbody tr td')).toHaveText(['192.168.0.0/24', '192.168.0.0', '192.168.0.255']);
    await compare(page, '10.0.0.*', '10.0.0.128/25');
    await expect(included).toBeVisible();
    await compare(page, '2001:db8::/32', '2001:db9::1');
    await expect(excluded).toBeVisible();
    await compare(page, '2001:db8::/32', '2001:db8:1::/48');
    await expect(included).toBeVisible();
  });

  test('reports a range it cannot parse', async ({ page }) => {
    await page.goto('/cidr-in-cidr');
    await compare(page, 'nope', '10.0.0.1');
    await expect(page.locator('.feedback')).toHaveText(tool['message-we-cannot-parse-this-cidr-ip-range-mask-wildcard-check-the-format']);
  });
});

test.describe('Converters - duplicate-line-finder', () => {
  const tool = texts('duplicate-line-finder');

  test('lists repeated lines, applies the cleaning regex and reports a bad one', async ({ page }) => {
    await page.goto('/duplicate-line-finder');
    const input = page.getByPlaceholder(tool['placeholder-your-string-to-list-duplicated-lines']);
    const regex = page.getByPlaceholder(tool['placeholder-your-cleaning-regex']);
    await input.fill('a\nb\na\nc\nb\n\n');
    await area(page, 'a\nb');
    await input.fill('x1\nx2\ny');
    await regex.fill('\\d');
    await area(page, 'x');
    await regex.fill('(');
    await expect(page.locator('.feedback')).toContainText('Invalid regex: ');
    await area(page, '');
  });
});

test.describe('Converters - middle-endian-converter', () => {
  const tool = texts('middle-endian-converter');

  async function pick(page: Page, nth: number, option: string) {
    await page.locator('.n-base-selection').nth(nth).click();
    await page.locator('.n-base-select-option', { hasText: option }).click();
  }

  for (const [bits, kind, input, big, little] of [
    ['label-16-bit', 'label-byte-swapped', '3412', '1234', '3412'],
    ['label-16-bit', 'label-word-swapped', '3412', '3412', '1234'],
    ['label-32-bit', 'label-byte-swapped', '3412ABCD', '1234CDAB', 'ABCD3412'],
    ['label-32-bit', 'label-word-swapped', '3412ABCD', 'ABCD3412', '1234CDAB'],
    ['label-64-bit', 'label-byte-swapped', '0123456789ABCDEF', '23016745AB89EFCD', 'CDEF89AB45670123'],
    ['label-64-bit', 'label-word-swapped', '0123456789ABCDEF', '45670123CDEF89AB', 'AB89EFCD23016745'],
  ]) {
    test(`converts ${bits} ${kind}`, async ({ page }) => {
      await page.goto('/middle-endian-converter');
      await pick(page, 0, tool[bits]);
      await pick(page, 1, tool[kind]);
      await page.getByPlaceholder(tool['placeholder-enter-hex-e-g-3412abcd']).fill(input);
      const number = BigInt(`0x${little}`);
      await expect(field(page, tool['label-big-endian'])).toHaveValue(`0x${big}`);
      await expect(field(page, tool['label-little-endian'])).toHaveValue(`0x${little}`);
      await expect(field(page, tool['label-decimal'])).toHaveValue(number.toString(10));
      await expect(field(page, tool['label-octal'])).toHaveValue(`0o${number.toString(8)}`);
      await expect(field(page, tool['label-hexadecimal'])).toHaveValue(`0x${number.toString(16).toUpperCase()}`);
    });
  }

  test('reports bad hexadecimal and a wrong length', async ({ page }) => {
    await page.goto('/middle-endian-converter');
    const input = page.getByPlaceholder(tool['placeholder-enter-hex-e-g-3412abcd']);
    await input.fill('xyz');
    await expect(page.getByText('Invalid hex input. Only 0-9 and A-F allowed.')).toBeVisible();
    await input.fill('12');
    await expect(page.getByText('Input must be 8 hex characters for 32-bit.')).toBeVisible();
  });
});

test.describe('Converters - list-comparer', () => {
  const tool = texts('list-comparer');

  async function result(page: Page, same: string[], only1: string[], only2: string[]) {
    for (const [nth, expected] of [same, only1, only2].entries()) {
      await expect
        .poll(async () => (await page.getByTestId('area-content').nth(nth).innerText()).split('\n').filter(Boolean).sort())
        .toEqual(expected);
    }
  }

  async function lists(page: Page, first: string, second: string) {
    await field(page, tool['label-list-1']).fill(first);
    await field(page, tool['label-list-2']).fill(second);
  }

  test('compares with and without trimming and case', async ({ page }) => {
    await page.goto('/list-comparer');
    await lists(page, 'a\n b \nC', 'b\nc\nd');
    await result(page, ['b'], ['C', 'a'], ['c', 'd']);
    await page.getByRole('switch').nth(1).click();
    await result(page, ['b', 'c'], ['a'], ['d']);
    await page.getByRole('switch').nth(0).click();
    await result(page, ['c'], [' b ', 'a'], ['b', 'd']);
  });

  for (const separator of [',', '.', '+', '|']) {
    test(`splits on the ${separator} separator`, async ({ page }) => {
      await page.goto('/list-comparer');
      await page.getByPlaceholder(tool['placeholder-additional-separator']).fill(separator);
      await lists(page, `a${separator}b`, 'b\nz');
      await result(page, ['b'], ['a'], ['z']);
    });
  }
});

test.describe('Converters - distinct-words', () => {
  test('counts each word once and shows no row for empty text', async ({ page }) => {
    const tool = texts('distinct-words');
    await page.goto('/distinct-words');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(0);
    await page.getByPlaceholder(tool['placeholder-enter-text']).fill('the cat, the dog. The end!');
    await expect(rows).toHaveText([/^the\s*2$/, /^cat\s*1$/, /^dog\s*1$/, /^The\s*1$/, /^end\s*1$/]);
  });
});

test.describe('Converters - which-day', () => {
  const tool = texts('which-day');

  async function set(page: Page, label: string, value: string) {
    const input = page.locator('.n-form-item', { hasText: new RegExp(`^${label.trim()}`) }).locator('input');
    await input.fill(value);
    await input.blur();
  }

  async function ask(page: Page, day: string, month: string, start: string, end: string) {
    await page.goto('/which-day');
    await set(page, tool['label-start-year'], start);
    await set(page, tool['label-end-year'], end);
    await set(page, tool['label-day-in-month'], day);
    await set(page, tool['label-month'], month);
  }

  const rows = (page: Page) => page.locator('.n-data-table-tbody tr');

  test('lists the weekday of a date for each year', async ({ page }) => {
    await ask(page, '1', '1', '2024', '2025');
    await expect(rows(page)).toHaveText([/^2024\s*Monday$/, /^2025\s*Wednesday$/]);
  });

  test('skips years without 29 February', async ({ page }) => {
    await ask(page, '29', '2', '2023', '2028');
    await expect(rows(page)).toHaveText([/^2024\s*Thursday$/, /^2028\s*Tuesday$/]);
  });

  test('reports a date that never exists', async ({ page }) => {
    await ask(page, '31', '4', '2024', '2025');
    await expect(page.getByText('This date does not exist in the chosen years.')).toBeVisible();
    await expect(rows(page).filter({ hasText: '2024' })).toHaveCount(0);
  });
});

test.describe('Converters - mongo-objectid-converter', () => {
  test.use({ timezoneId: 'UTC' });
  const tool = texts('mongo-objectid-converter');

  test('converts an ObjectId to a date and reports an invalid one', async ({ page }) => {
    await page.goto('/mongo-objectid-converter');
    const input = page.getByPlaceholder(tool['placeholder-put-your-objectid-here']);
    await input.fill('6592ac1c0000000000000000');
    await area(page, '2024-01-01T12:12:12.000Z', 1);
    await expect(page.getByTestId('area-content').nth(0)).toContainText('2024');
    await input.fill('zz');
    await area(page, 'Invalid ObjectId', 0);
    await area(page, 'Invalid ObjectId', 1);
  });

  test('converts a date to an ObjectId and a query', async ({ page }) => {
    await page.goto('/mongo-objectid-converter');
    const date = page.locator('.n-date-picker input');
    await date.fill('2024-01-01 12:12:12');
    await date.press('Enter');
    await date.blur();
    await page.getByPlaceholder(tool['placeholder-put-your-table-name-here']).fill('comments');
    await area(page, '2024-01-01T12:12:12.000Z', 2);
    await area(page, '6592ac1c0000000000000000', 3);
    await area(page, 'ObjectId("6592ac1c0000000000000000")', 4);
    await area(page, 'db.comments.find({_id: {$gt: ObjectId("6592ac1c0000000000000000")}})', 5);
  });
});

test.describe('Converters - rem-px-converter', () => {
  test('converts both directions and shows nothing for an empty value', async ({ page }) => {
    const tool = texts('rem-px-converter');
    await page.goto('/rem-px-converter');
    const inputs = page.locator('.n-input-number input');
    await inputs.nth(0).fill('40');
    await inputs.nth(0).blur();
    await expect(field(page, tool['label-corresponding-rem-value'])).toHaveValue('2.500');
    await inputs.nth(1).fill('2.5');
    await inputs.nth(1).blur();
    await expect(field(page, tool['label-corresponding-px-value'])).toHaveValue('40.000');
    await inputs.nth(0).fill('');
    await inputs.nth(0).blur();
    await expect(field(page, tool['label-corresponding-rem-value'])).toHaveValue('');
  });
});

test.describe('Converters - base64-string-converter', () => {
  const tool = texts('base64-string-converter');
  // Expected bytes come from an independent codec (Python).
  const encodings: [string, string, string][] = [
  ["UTF-8", "héllo ✓", 'aMOpbGxvIOKckw=='],
  ["UTF-8 (Alias: UTF8)", "héllo ✓", 'aMOpbGxvIOKckw=='],
  ["UTF-16LE", "héllo ✓", 'aADpAGwAbABvACAAEyc='],
  ["UTF-16BE", "héllo ✓", 'AGgA6QBsAGwAbwAgJxM='],
  ["UTF-7", "é", 'K0FPay0='],
  ["UTF-7 (IMAP)", "é", 'JkFPay0='],
  ["UTF-32LE", "héllo ✓", 'aAAAAOkAAABsAAAAbAAAAG8AAAAgAAAAEycAAA=='],
  ["UTF-32BE", "héllo ✓", 'AAAAaAAAAOkAAABsAAAAbAAAAG8AAAAgAAAnEw=='],
  ["ISO-8859-1 (Latin-1)", "café ÿ", 'Y2Fm6SD/'],
  ["ISO-8859-2 (Central European)", "łódź", 's/NkvA=='],
  ["ISO-8859-3 (South European)", "ĝħŭ", '+LH9'],
  ["ISO-8859-4 (North European)", "āēķ", '4Lrz'],
  ["ISO-8859-5 (Cyrillic)", "Привет", 'v+DY0tXi'],
  ["ISO-8859-6 (Arabic)", "مرحبا", '5dHNyMc='],
  ["ISO-8859-7 (Greek)", "Ωμέγα", '2ezd4+E='],
  ["ISO-8859-8 (Hebrew)", "שלום", '+ezl7Q=='],
  ["ISO-8859-9 (Turkish)", "ğışİ", '8P3+3Q=='],
  ["ISO-8859-10 (Nordic)", "ŧŋđ", 'u7+5'],
  ["ISO-8859-13 (Baltic)", "ąčę", '4Ojm'],
  ["ISO-8859-14 (Celtic)", "ŵŷḃ", '8P6i'],
  ["ISO-8859-15 (Latin-9)", "€Šœ", 'pKa9'],
  ["ISO-8859-16 (Romanian)", "șțő", 'uv71'],
  ["Windows-1250 (Central European)", "Žluť €", 'jmx1nSCA'],
  ["Windows-1251 (Cyrillic)", "Привет €", 'z/Do4uXyIIg='],
  ["Windows-1252 (Western European)", "café €", 'Y2Fm6SCA'],
  ["Windows-1253 (Greek)", "Ωμέγα €", '2ezd4+EggA=='],
  ["Windows-1254 (Turkish)", "ğışİ €", '8P3+3SCA'],
  ["Windows-1255 (Hebrew)", "שלום ₪", '+ezl7SCk'],
  ["Windows-1256 (Arabic)", "مرحبا €", '49HNyMcggA=='],
  ["Windows-1257 (Baltic)", "ąčę €", '4OjmIIA='],
  ["Windows-1258 (Vietnamese)", "ơư ₫", '9f0g/g=='],
  ["KOI8-R (Russian)", "Привет", '8NLJ18XU'],
  ["KOI8-U (Ukrainian)", "Їжак є", 't9bByyCk'],
  ["GBK (Simplified Chinese)", "中文", '1tDOxA=='],
  ["GB2312 (Simplified Chinese)", "中文", '1tDOxA=='],
  ["GB18030 (Simplified Chinese)", "中文😀", '1tDOxJQ5/DY='],
  ["Big5 (Traditional Chinese)", "中文", 'pKSk5Q=='],
  ["Shift-JIS (Japanese)", "日本語", 'k/qWe4zq'],
  ["EUC-JP (Japanese)", "日本語", 'xvzL3Ljs'],
  ["MacRoman", "café ∑", 'Y2FmjiC3'],
  ["MacGreek", "Ωμέγα", 'v+3b5+E='],
  ["MacTurkish", "ğışİ", '293f3A=='],
  ["MacCyrillic", "Привет", 'j/Do4uXy'],
  ["MacCentralEurope", "łąčę", 'uIiLqw=='],
  ["MacIceland", "Þðý", '3t3g'],
  ];

  for (const [label, text, base64] of encodings) {
    test(`encodes and decodes ${label}`, async ({ page }) => {
      await page.goto('/base64-string-converter');
      await choose(page, label);
      await page.getByPlaceholder(tool['placeholder-put-your-string-here']).fill(text);
      await expect(page.getByPlaceholder(tool['placeholder-the-base64-encoding-of-your-string-will-be-here'])).toHaveValue(base64);
      await page.getByPlaceholder(tool['placeholder-your-base64-string']).fill(base64);
      await expect(page.getByPlaceholder(tool['placeholder-the-decoded-string-will-be-here'])).toHaveValue(text);
    });
  }

  test('uses the URL safe alphabet and reports invalid base64', async ({ page }) => {
    await page.goto('/base64-string-converter');
    await page.getByRole('switch').nth(0).click();
    await page.getByRole('switch').nth(1).click();
    await page.getByPlaceholder(tool['placeholder-put-your-string-here']).fill('>>>?');
    await expect(page.getByPlaceholder(tool['placeholder-the-base64-encoding-of-your-string-will-be-here'])).toHaveValue('Pj4-Pw');
    const source = page.getByPlaceholder(tool['placeholder-your-base64-string']);
    const decoded = page.getByPlaceholder(tool['placeholder-the-decoded-string-will-be-here']);
    await source.fill('Pj4-Pw');
    await expect(decoded).toHaveValue('>>>?');
    await source.fill('a');
    await expect(page.locator('.feedback')).toHaveText(tool['message-invalid-base64-string']);
    await expect(decoded).toHaveValue('');
  });
});
