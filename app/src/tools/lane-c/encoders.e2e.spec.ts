import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Encoders, converters and parsers: known input through the UI, exact shown content.
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function choose(page: Page, option: string) {
  await page.locator('.c-select-input').click();
  await page.locator('.c-select-dropdown-option').getByText(option, { exact: true }).click();
}

async function area(page: Page, expected: string, nth = 0) {
  const output = page.getByTestId('area-content').nth(nth);
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trimEnd()).toBe(expected);
}

test.describe('Encoders - url-encoder', () => {
  const tool = texts('url-encoder');
  const input = 'a b/\'(*)!|é?#[x]';

  for (const [kind, expected] of [
    ['label-uricomponent', 'a%20b%2F\'(*)!%7C%C3%A9%3F%23%5Bx%5D'],
    ['label-rfc3986-uricomponent', 'a%20b%2F%27%28%2A%29%21%7C%C3%A9%3F%23%5Bx%5D'],
    ['label-rfc5987-link-content-disposition', 'a%20b%2F%27%28%2A%29!|%C3%A9%3F%23%5Bx%5D'],
    ['label-uri', 'a%20b/\'(*)!%7C%C3%A9?#%5Bx%5D'],
    ['label-rfc3986-uri', 'a%20b/%27%28%2A%29%21%7C%C3%A9?#[x]'],
  ]) {
    test(`encodes as ${kind}`, async ({ page }) => {
      await page.goto('/url-encoder');
      await choose(page, tool[kind]);
      await page.getByPlaceholder(tool['placeholder-the-string-to-encode']).fill(input);
      await expect(page.getByPlaceholder(tool['placeholder-your-string-encoded'])).toHaveValue(expected);
    });
  }

  test('decodes and reports text that cannot be decoded', async ({ page }) => {
    await page.goto('/url-encoder');
    const source = page.getByPlaceholder(tool['placeholder-the-string-to-decode']);
    const decoded = page.getByPlaceholder(tool['placeholder-your-string-decoded']);
    await source.fill('%E2%9C%93%20a%2Fb');
    await expect(decoded).toHaveValue('✓ a/b');
    await source.fill('%');
    await expect(decoded).toHaveValue('');
    await expect(page.locator('.feedback')).toHaveText(tool['message-impossible-to-parse-this-string']);
  });
});

test.describe('Encoders - html-entities', () => {
  test('escapes and unescapes every special character', async ({ page }) => {
    const tool = texts('html-entities');
    const plain = '<a href="x">\'&\'</a>';
    const escaped = '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;';
    await page.goto('/html-entities');
    await page.getByPlaceholder(tool['placeholder-the-string-to-escape']).fill(plain);
    await expect(page.getByPlaceholder(tool['placeholder-your-string-escaped'])).toHaveValue(escaped);
    await page.getByPlaceholder(tool['placeholder-the-string-to-unescape']).fill(escaped);
    await expect(page.getByPlaceholder(tool['placeholder-your-string-unescaped'])).toHaveValue(plain);
  });
});

test.describe('Encoders - slugify-string', () => {
  test('slugifies with the default and a chosen separator', async ({ page }) => {
    const tool = texts('slugify-string');
    await page.goto('/slugify-string');
    await page.getByPlaceholder(tool['placeholder-put-your-string-here-ex-my-file-path']).fill('  Héllo World & Friends! 42');
    const slug = page.getByPlaceholder(tool['placeholder-you-slug-will-be-generated-here-ex-my-file-path']);
    await expect(slug).toHaveValue('hello-world-and-friends-42');
    await page.getByPlaceholder(tool['placeholder-put-separator-char-here']).fill('_');
    await expect(slug).toHaveValue('hello_world_and_friends_42');
  });
});

test.describe('Encoders - tab-to-spaces', () => {
  const tool = texts('tab-to-spaces');
  const input = 'a\tb\n\tc   d';

  async function open(page: Page) {
    await page.goto('/tab-to-spaces');
    await page.getByPlaceholder(tool['placeholder-paste-text-with-tabs-here']).fill(input);
  }

  test('expands tabs to the chosen tab stop and normalizes inner spacing', async ({ page }) => {
    await open(page);
    await area(page, 'a   b\n    c   d');
    const size = page.locator('.n-input-number input');
    await size.fill('2');
    await size.blur();
    await area(page, 'a b\n  c   d');
    await page.getByRole('switch').nth(1).click();
    await area(page, 'a b\n  c d');
  });

  test('converts only leading tabs when asked', async ({ page }) => {
    await open(page);
    await page.getByRole('switch').nth(0).click();
    await area(page, 'a\tb\n    c   d');
  });
});

test.describe('Encoders - roman-numeral-converter', () => {
  const tool = texts('roman-numeral-converter');

  test('converts numbers to Roman and rejects numbers out of range', async ({ page }) => {
    await page.goto('/roman-numeral-converter');
    const input = page.locator('.n-input-number input');
    const result = page.locator('.result').first();
    for (const [number, roman] of [['1', 'I'], ['1999', 'MCMXCIX'], ['3999', 'MMMCMXCIX']]) {
      await input.fill(number);
      await input.blur();
      await expect(result).toHaveText(roman);
    }
    await input.fill('4000');
    await input.blur();
    await expect(page.getByText('We can only convert numbers between 1 and 3,999')).toBeVisible();
    await expect(result).toHaveText('');
  });

  test('converts Roman to numbers and rejects a malformed numeral', async ({ page }) => {
    await page.goto('/roman-numeral-converter');
    const input = page.locator('.c-input-text input');
    const result = page.locator('.result').nth(1);
    await input.fill('MMXXIV');
    await expect(result).toHaveText('2024');
    await input.fill('IIII');
    await expect(page.locator('.feedback')).toHaveText(tool['message-the-input-you-entered-is-not-a-valid-roman-number']);
    await expect(result).toHaveText('');
  });
});

test.describe('Encoders - temperature-converter', () => {
  // The boiling point of water on each scale.
  const boiling: Record<string, number> = {
    'Kelvin': 373.15,
    'Celsius': 100,
    'Fahrenheit': 212,
    'Rankine': 671.67,
    'Delisle': 0,
    'Newton': 33,
    'Réaumur': 80,
    'Rømer': 60,
  };
  const field = (page: Page, scale: string) => page.locator('.n-input-group', { hasText: scale }).locator('input');

  for (const source of Object.keys(boiling)) {
    test(`converts from ${source} to every other scale`, async ({ page }) => {
      await page.goto('/temperature-converter');
      // Start away from the boiling point so that typing it is always a change.
      await field(page, source).fill('7');
      await field(page, source).fill(String(boiling[source]));
      await field(page, source).blur();
      for (const [scale, value] of Object.entries(boiling)) {
        await expect.poll(async () => Number(await field(page, scale).inputValue()), { message: scale }).toBeCloseTo(value, 6);
      }
    });
  }

  test('does not accept a temperature below absolute zero', async ({ page }) => {
    await page.goto('/temperature-converter');
    await field(page, 'Celsius').fill('-300');
    await field(page, 'Celsius').blur();
    await expect.poll(async () => Number(await field(page, 'Celsius').inputValue())).toBeCloseTo(-273.15, 6);
  });
});

test.describe('Encoders - basic-auth-generator', () => {
  test('shows the header for the typed user and password', async ({ page }) => {
    await page.goto('/basic-auth-generator');
    await page.getByPlaceholder(en.tools['basic-auth-generator'].yourusername).fill('aladdin');
    await page.getByPlaceholder(en.tools['basic-auth-generator'].yourpassword).fill('open:sesamé');
    const expected = `Authorization: Basic ${Buffer.from('aladdin:open:sesamé').toString('base64')}`;
    await expect(page.locator('.header .n-statistic-value__content')).toHaveText(expected);
  });
});

test.describe('Encoders - arpa-decoder', () => {
  test('decodes IPv4 and IPv6 names and reports an invalid one', async ({ page }) => {
    await page.goto('/arpa-decoder');
    const input = page.getByPlaceholder(texts('arpa-decoder')['placeholder-e-g-10-1-168-192-in-addr-arpa-or-xxxx-ip6-arpa']);
    await input.fill('10.1.168.192.in-addr.arpa');
    await area(page, '192.168.1.10');
    await input.fill(`1.${'0.'.repeat(23)}8.b.d.0.1.0.0.2.ip6.arpa.`);
    await area(page, '2001:db8::1');
    await input.fill('hello');
    await expect(page.getByTestId('area-content')).toContainText(/^# \w*Error/);
  });
});

test.describe('Encoders - punycode-converter', () => {
  test('converts both directions and reports invalid punycode', async ({ page }) => {
    const tool = texts('punycode-converter');
    await page.goto('/punycode-converter');
    const encoded = page.getByPlaceholder(tool['placeholder-put-your-punycode-domain-name-or-email-to-decode']);
    await encoded.fill('xn--mnchen-3ya.de');
    await area(page, 'münchen.de', 0);
    await page.getByPlaceholder(tool['placeholder-put-your-international-domain-or-email-name-here']).fill('info@münchen.de');
    await area(page, 'info@xn--mnchen-3ya.de', 1);
    // The other three dots a domain can use, as Chinese and Japanese keyboards type them.
    for (const [domain, decoded] of [['xn--mnchen-3ya。de', 'münchen.de'], ['xn--fiqs8s．cn', '中国.cn'], ['www｡xn--mnchen-3ya', 'www.münchen']]) {
      await encoded.fill(domain);
      await area(page, decoded, 0);
    }
    await encoded.fill('www。xn--zz!');
    await area(page, 'RangeError: Invalid input', 0);
    await encoded.fill('xn--zz!');
    await area(page, 'RangeError: Invalid input', 0);
  });
});

test.describe('Encoders - safelink-decoder', () => {
  test('extracts the original address and rejects other addresses', async ({ page }) => {
    await page.goto('/safelink-decoder');
    const input = page.getByPlaceholder(en.tools['safelink-decoder']['input-placeholder']);
    await input.fill('https://nam01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fa%3Fb%3D1&data=x');
    await area(page, 'https://example.com/a?b=1');
    await input.fill('https://example.com');
    await area(page, `Error: ${en.tools['safelin-decoder'].text['invalid-safelinks-url-provided']}`);
  });
});

test.describe('Encoders - levenshtein-calculator', () => {
  test('shows distance, relative distance and similarity', async ({ page }) => {
    const tool = texts('levenshtein-calculator');
    await page.goto('/levenshtein-calculator');
    await page.getByPlaceholder(tool['placeholder-enter-first-string']).fill('kitten');
    await page.getByPlaceholder(tool['placeholder-enter-second-string']).fill('sitting');
    for (const [label, value] of [
      ['label-distance', '3'],
      ['label-relative-distance', String(3 / 7)],
      ['label-similarity', String(1 - 3 / 7)],
    ]) {
      await expect(page.getByLabel(tool[label], { exact: true })).toHaveValue(value);
    }
  });
});

test.describe('Encoders - luhn-validator', () => {
  const tool = texts('luhn-validator');
  const items = (page: Page) => page.locator('.c-key-value-list__value');

  async function type(page: Page, value: string) {
    await page.goto('/luhn-validator');
    await page.getByPlaceholder(tool['placeholder-enter-a-luhn-validated-value']).fill(value);
  }

  test('accepts a valid number and shows its key', async ({ page }) => {
    await type(page, '4539 1488 0343 6467');
    await expect(items(page)).toHaveText(['Yes', '7', '4539148803436467']);
    await expect(page.getByText(tool['tag-invalid-luhn-key'])).toHaveCount(0);
  });

  test('flags a wrong number and suggests the value with its check digit', async ({ page }) => {
    await type(page, '4539148803436468');
    await expect(items(page)).toHaveText(['No', '6', '45391488034364686']);
    await expect(page.getByText(tool['tag-invalid-luhn-key'])).toBeVisible();
    await expect(page.getByLabel(tool['label-probably-correct'], { exact: true })).toHaveValue('45391488034364686');
  });

  test('flags text without any digit', async ({ page }) => {
    await type(page, 'abc');
    await expect(items(page).first()).toHaveText('No');
    await expect(page.getByText(tool['tag-invalid-luhn-key'])).toBeVisible();
  });
});

test.describe('Encoders - url-parser', () => {
  const tool = texts('url-parser');

  test('splits a URL into its parts and repeated parameters', async ({ page }) => {
    await page.goto('/url-parser');
    await page.getByPlaceholder(tool['placeholder-your-url-to-parse']).fill('http://u:p@example.com:8080/a/b?x=1&x=2&y=z#top');
    for (const [label, value] of [
      ['Protocol', 'http:'],
      ['Username', 'u'],
      ['Password', 'p'],
      ['Hostname', 'example.com'],
      ['Host', 'example.com:8080'],
      ['Port', '8080'],
      ['Path', '/a/b'],
      ['Fragment', '#top'],
      ['Params', '?x=1&x=2&y=z'],
    ]) {
      await expect(page.getByLabel(label, { exact: true })).toHaveValue(value);
    }
    const params = page.locator('div.w-full, div[w-full]').filter({ has: page.locator('input[readonly]') }).locator('input');
    await expect.poll(() => params.evaluateAll(inputs => inputs.map(i => (i as HTMLInputElement).value)))
      .toEqual(['x[0]', '1', 'x[1]', '2', 'y', 'z']);
  });

  test('reports an invalid URL', async ({ page }) => {
    await page.goto('/url-parser');
    await page.getByPlaceholder(tool['placeholder-your-url-to-parse']).fill('nope');
    await expect(page.locator('.feedback')).toHaveText(tool['message-invalid-url']);
    await expect(page.getByLabel('Protocol', { exact: true })).toHaveValue('');
  });
});

test.describe('Encoders - email-normalizer', () => {
  test('normalizes each line and reports a line that is not an address', async ({ page }) => {
    const tool = en.tools['email-normalizer'];
    await page.goto('/email-normalizer');
    await page.getByPlaceholder(tool['input-placeholder']).fill('John.Doe+spam@Gmail.com\nnope');
    await expect(page.getByPlaceholder(tool['output-placeholder'])).toHaveValue('johndoe@gmail.com\nUnable to parse email: nope');
    await page.getByRole('button', { name: tool.button.clear, exact: true }).click();
    await expect(page.getByPlaceholder(tool['output-placeholder'])).toHaveValue('');
  });
});

test.describe('Encoders - ipv4-address-converter', () => {
  const tool = texts('ipv4-address-converter');

  test('shows every representation of an address', async ({ page }) => {
    await page.goto('/ipv4-address-converter');
    await page.getByPlaceholder(tool['placeholder-the-ipv4-address']).fill('10.1.2.3');
    for (const [label, value] of [
      ['label-decimal', '167838211'],
      ['label-hexadecimal', 'A010203'],
      ['label-binary', '1010000000010000001000000011'],
      ['label-ipv6', '0000:0000:0000:0000:0000:ffff:0a01:0203'],
      ['label-ipv6-short', '::ffff:0a01:0203'],
      ['label-ipv6-decimal', '::ffff:10.1.2.3'],
      ['label-6to4-prefix', '2002:0a01:0203::/48'],
      ['label-cidr-notation', '10.1.2.3/32'],
      ['label-arpa', '3.2.1.10.in-addr.arpa.'],
      ['label-ip-class', 'A'],
      ['label-type', 'Private Use'],
    ]) {
      await expect(page.getByLabel(tool[label].trim(), { exact: true }), label).toHaveValue(value);
    }
  });

  test('reports an invalid address and clears the results', async ({ page }) => {
    await page.goto('/ipv4-address-converter');
    await page.getByPlaceholder(tool['placeholder-the-ipv4-address']).fill('300.1.1.1');
    await expect(page.locator('.feedback')).toHaveText(tool['message-invalid-ipv4-address']);
    await expect(page.getByLabel(tool['label-decimal'].trim(), { exact: true })).toHaveCount(0);
  });
});
