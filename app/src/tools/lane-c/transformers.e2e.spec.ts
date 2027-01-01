import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Tools built on the shared input/output transformer: fill, read the shown text, and read the downloaded file.
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

async function shown(page: Page, expected: string, nth = 0) {
  const output = page.getByTestId('area-content').nth(nth);
  await expect.poll(async () => (await output.innerText()).replace(/\r/g, '').trim()).toBe(expected);
}

const fill = (page: Page, input: string, nth = 0) => page.getByTestId('input').nth(nth).fill(input);

async function downloaded(page: Page, expected: string) {
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: en.formatTransformer.download, exact: true }).click(),
  ]);
  expect(readFileSync(await file.path(), 'utf8').trim()).toBe(expected);
}

// The message shows under the input and nothing is produced.
async function rejected(page: Page, message: string, input: string) {
  await fill(page, input);
  await expect(page.locator('.feedback')).toHaveText(message);
  await shown(page, '');
}

interface Simple {
  tool: string;
  input: string;
  output: string;
  invalid?: [input: string, message: string];
  // Valid input that the target format cannot hold.
  unsupported?: string[];
  download?: boolean;
}

const simple: Simple[] = [
  {
    tool: 'json-minify',
    input: '{\n  "a": [1, 2],\n  "big": 12345678901234567890\n}',
    output: '{"a":[1,2],"big":12345678901234567890}',
    invalid: ['{', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'json-to-csv',
    input: '[{"a":1,"b":"x,y"},{"a":null,"c":{"d":true}}]',
    output: 'a,b,c.d\n1,"x,y",\nnull,,true',
    unsupported: ['1', '[1,2]', '[{"a":1},null]'],
    invalid: ['{', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'json-to-env',
    input: '{"name":"a b","port":80,"flag":true,"nothing":null,"obj":{"x":1},"empty":""}',
    output: 'NAME="a b"\nPORT=80\nFLAG=true\nNOTHING=""\nOBJ="{\\"x\\":1}"\nEMPTY=""',
    invalid: ['[1]', 'message-provided-json-is-not-a-valid-flat-object'],
    download: true,
  },
  {
    tool: 'json-to-yaml-converter',
    input: '{"a":1,"b":["x"]}',
    output: 'a: 1\nb:\n  - x',
    invalid: ['{', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'json-to-object',
    input: '{"a":1,"b":"x"}',
    output: '{\n  a: 1,\n  b: "x"\n}',
    invalid: ['{', 'message-provided-json-is-not-valid'],
  },
  {
    tool: 'json-to-toml',
    input: '{"a":"x","t":{"n":1}}',
    output: 'a = "x"\n\n[t]\nn = 1',
    unsupported: ['[1]'],
    invalid: ['{', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'json-to-toon',
    input: '{"users":[{"id":1,"name":"Alice"},{"id":2,"name":"Bob"}]}',
    output: 'users[2]{id,name}:\n  1,Alice\n  2,Bob',
    invalid: ['{', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'toon-to-json',
    input: 'tags[2]: a,b',
    output: '{\n  "tags": [\n    "a",\n    "b"\n  ]\n}',
    invalid: ['tags[3]: a', 'message-provided-json-is-not-valid'],
    download: true,
  },
  {
    tool: 'json-to-ts',
    input: '{"a":1,"b":"x"}',
    output: 'interface DataProps {\n  a: number;\n  b: string;\n}',
    unsupported: ['1'],
    invalid: ['{', 'message-provided-json-is-not-valid'],
  },
  {
    tool: 'php-array-to-json',
    input: 'array("a" => "b", "n" => 12);',
    output: '{\n  "a": "b",\n  "n": 12\n}',
    invalid: ['array(', 'message-provided-php-array-is-not-valid'],
  },
  { tool: 'shell-linearizer', input: 'docker run \\\n  -p 80:80 \\\n  nginx', output: 'docker run -p 80:80 nginx' },
  {
    tool: 'shell-formatter',
    input: '# web\ndocker run -p 80:80 nginx',
    output: '# web\ndocker run \\\n  -p 80:80 \\\n  nginx',
  },
];

for (const { tool, input, output, invalid, unsupported, download } of simple) {
  test.describe(`Transformer - ${tool}`, () => {
    test('shows and downloads the exact output', async ({ page }) => {
      await page.goto(`/${tool}`);
      await fill(page, input);
      await shown(page, output);
      if (download) {
        await downloaded(page, output);
      }
    });

    if (invalid) {
      test('rejects invalid input', async ({ page }) => {
        await page.goto(`/${tool}`);
        await rejected(page, texts(tool)[invalid[1]], invalid[0]);
      });
    }

    if (unsupported) {
      test('rejects valid input it cannot convert', async ({ page }) => {
        await page.goto(`/${tool}`);
        for (const value of unsupported) {
          // Start from a good input, so that each message is this value's own.
          await fill(page, input);
          await shown(page, output);
          await rejected(page, texts(tool)['message-provided-json-is-not-valid'], value);
        }
      });
    }
  });
}

test.describe('Transformer - json-flatten-nestify', () => {
  test('flattens, nests back and rejects invalid JSON', async ({ page }) => {
    const tool = texts('json-flatten-nestify');
    await page.goto('/json-flatten-nestify');
    await fill(page, '{"a":{"b":2},"c":"d"}');
    await shown(page, '{\n  "a.b": 2,\n  "c": "d"\n}');
    await downloaded(page, '{\n  "a.b": 2,\n  "c": "d"\n}');
    await page.getByText(tool['tag-unflatten-nestify'], { exact: true }).click();
    await fill(page, '{"a.b":2}');
    await shown(page, '{\n  "a": {\n    "b": 2\n  }\n}');
    await rejected(page, tool['message-provided-json-is-not-valid'], '{');
  });
});

test.describe('Transformer - yaml-flatten-nestify', () => {
  test('flattens, nests back and rejects invalid YAML', async ({ page }) => {
    const tool = texts('yaml-flatten-nestify');
    await page.goto('/yaml-flatten-nestify');
    await fill(page, 'a:\n  b: 5');
    await shown(page, 'a.b: 5');
    await downloaded(page, 'a.b: 5');
    await page.getByText(tool['tag-unflatten-nestify'], { exact: true }).click();
    await fill(page, 'a.b: 5');
    await shown(page, 'a:\n  b: 5');
    await rejected(page, tool['message-provided-yaml-is-not-valid'], 'a: [');
  });
});

test.describe('Transformer - json-string-converter', () => {
  const tool = texts('json-string-converter');

  test('stringifies text', async ({ page }) => {
    await page.goto('/json-string-converter');
    await fill(page, 'say "hi"\nbye');
    await shown(page, '"say \\"hi\\"\\nbye"');
  });

  for (const [name, input, output] of [
    ['a string', '"say \\"hi\\"\\nbye"', 'say "hi"\nbye'],
    ['an object', '{"a":[1,null]}', '{\n  "a": [\n    1,\n    null\n  ]\n}'],
    ['zero', '0', '0'],
    ['a big number without rounding', '{"id":12345678901234567890}', '{\n  "id": 12345678901234567890\n}'],
  ]) {
    test(`parses ${name}`, async ({ page }) => {
      await page.goto('/json-string-converter');
      await page.locator('.c-select-input').click();
      await page.locator('.c-select-dropdown-option', { hasText: tool['label-json-parse'] }).click();
      await fill(page, input);
      await shown(page, output);
      await expect(page.locator('.feedback')).toHaveCount(0);
    });
  }

  test('rejects text that is not JSON when parsing', async ({ page }) => {
    await page.goto('/json-string-converter');
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown-option', { hasText: tool['label-json-parse'] }).click();
    await rejected(page, tool['message-provided-text-is-not-valid-make-sure-your-json-is-in-double-quotes'], 'abc');
  });
});

test.describe('Transformer - csv-to-json', () => {
  for (const [name, delimiter] of [['semicolon', ';'], ['tab', '\t'], ['pipe', '|']]) {
    test(`reads ${name} separated values`, async ({ page }) => {
      await page.goto('/csv-to-json');
      await fill(page, `id${delimiter}name\n1${delimiter}a`);
      await shown(page, '[\n  {\n    "id": "1",\n    "name": "a"\n  }\n]');
    });
  }

  test('keeps text, types values on request and rejects a single line', async ({ page }) => {
    await page.goto('/csv-to-json');
    await fill(page, 'id,name,x\n1,"a,b",null');
    await shown(page, '[\n  {\n    "id": "1",\n    "name": "a,b",\n    "x": null\n  }\n]');
    await page.getByRole('checkbox').click();
    await shown(page, '[\n  {\n    "id": 1,\n    "name": "a,b",\n    "x": null\n  }\n]');
    // A single line has headers and no rows, so the output is an empty list next to the message.
    await fill(page, 'abc');
    await expect(page.locator('.feedback')).toHaveText(texts('csv-to-json')['message-provided-csv-is-not-valid']);
    await shown(page, '[]');
  });
});

async function setIndent(page: Page, size: string) {
  const field = page.locator('.n-input-number input');
  await field.fill(size);
  await field.blur();
}

test.describe('Transformer - json-to-javascript', () => {
  test('follows the indent size and rejects invalid JSON', async ({ page }) => {
    await page.goto('/json-to-javascript');
    await fill(page, '{"a":1,"b":"x"}');
    await setIndent(page, '2');
    await shown(page, '{\n  a: 1,\n  b: \'x\',\n}');
    await setIndent(page, '0');
    await shown(page, '{a:1,b:\'x\'}');
    await rejected(page, texts('json-to-javascript')['message-provided-json-is-not-valid'], '{');
  });
});

test.describe('Transformer - javascript-to-json', () => {
  test('follows the indent size and rejects an invalid object', async ({ page }) => {
    await page.goto('/javascript-to-json');
    await fill(page, '{a: 1, b: \'x\'}');
    await setIndent(page, '2');
    await shown(page, '{\n  "a": 1,\n  "b": "x"\n}');
    await setIndent(page, '0');
    await shown(page, '{"a":1,"b":"x"}');
    await rejected(page, texts('javascript-to-json')['message-provided-js-object-is-not-valid'], '{a:');
  });

  test('keeps the quotes inside a template literal', async ({ page }) => {
    await page.goto('/javascript-to-json');
    await setIndent(page, '0');
    await fill(page, '{a: `say "hi"\nbye`}');
    await shown(page, '{"a":"say \\"hi\\"\\nbye"}');
    await fill(page, '{a: `C:\\\\x \\"q\\" \\``}');
    await shown(page, '{"a":"C:\\\\x \\"q\\" `"}');
  });
});

test.describe('Transformer - quote-converter', () => {
  test('converts both directions', async ({ page }) => {
    await page.goto('/quote-converter');
    await fill(page, 'say \'hi\'', 0);
    await shown(page, 'say "hi"', 0);
    await fill(page, 'say "hi"', 1);
    await shown(page, 'say \'hi\'', 1);
  });
});

test.describe('Transformer - properties-converter', () => {
  test('converts both directions and reports invalid YAML', async ({ page }) => {
    await page.goto('/properties-converter');
    await fill(page, 'name app\n[web]\nport 1234', 0);
    await shown(page, 'name: app\nweb:\n  port: 1234', 0);
    await fill(page, 'name: app\nweb:\n  port: 1234', 1);
    await shown(page, 'name = app\nweb.port = 1234', 1);
    await fill(page, 'a: [', 1);
    await expect(page.getByTestId('area-content').nth(1)).toContainText('YAMLParseError');
  });
});

const md5 = (value: string) => createHash('md5').update(value).digest('hex');

test.describe('Transformer - sip-auth', () => {
  const ha1 = md5('alice:example.org:secret');
  const ha2 = md5('REGISTER:sip:example.org');
  const request = (tail: string) => 'REGISTER sip:example.org SIP/2.0\n'
    + `Authorization: Digest username="alice", realm="example.org", nonce="abc", uri="sip:example.org", ${tail}`;
  const withQop = request(`cnonce="def", nc=00000001, qop=auth, response="${md5(`${ha1}:abc:00000001:def:auth:${ha2}`)}"`);

  const withoutQop = request(`response="${md5(`${ha1}:abc:${ha2}`)}"`);
  // The body is empty, so auth-int hashes the empty string into HA2.
  const ha2Int = md5(`REGISTER:sip:example.org:${md5('')}`);
  const withAuthInt = request(`cnonce="def", nc=00000001, qop=auth-int, response="${md5(`${ha1}:abc:00000001:def:auth-int:${ha2Int}`)}"`);

  for (const [name, password, message, result] of [
    ['accepts the right password with qop=auth', 'secret', withQop, 'sucess'],
    ['accepts the right password without qop', 'secret', withoutQop, 'sucess'],
    ['accepts the right password with qop=auth-int', 'secret', withAuthInt, 'sucess'],
    ['rejects a wrong password', 'wrong', withQop, 'failure'],
  ]) {
    test(name, async ({ page }) => {
      await page.goto('/sip-auth');
      await page.locator('input[type=password]').fill(password);
      await fill(page, message);
      await shown(page, en.tools['sip-auth'][result]);
    });
  }
});
