import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync, inflateRawSync, inflateSync, deflateRawSync, deflateSync } from 'node:zlib';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function chooseCustomSelect(page: Page, nth: number, option: string) {
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await page.locator('.c-select-input').nth(nth).click();
  const search = page.getByPlaceholder('Search...', { exact: true });
  if (await search.isVisible()) {
    await search.fill(option);
  }
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(option, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(page.locator('.c-select-input').nth(nth)).toContainText(option);
}

async function chooseNSelect(select: Locator, option: string) {
  const page = select.page();
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  const trigger = select.locator('.n-base-selection');
  await trigger.click();
  const menu = page.locator('.n-base-select-menu:visible');
  try {
    await menu.waitFor({ state: 'visible', timeout: 2000 });
  } catch {
    await trigger.focus();
    await page.keyboard.press('ArrowDown');
  }
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  if ((await entry.count()) === 0) {
    const list = menu.locator('.v-vl');
    if ((await list.count()) > 0) {
      await list.evaluate((element) => {
        (element as HTMLElement).scrollTop = 0;
      });
      await page.waitForTimeout(100);
      for (;;) {
        if ((await entry.count()) > 0) {
          break;
        }
        const moved = await list.evaluate((element) => {
          const target = element as HTMLElement;
          const before = target.scrollTop;
          target.scrollTop += Math.max(target.clientHeight, 40);
          return target.scrollTop !== before;
        });
        if (!moved) {
          break;
        }
        await page.waitForTimeout(50);
      }
    }
  }
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function setNumberField(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.press('Enter');
  await input.blur();
  await expect(input).toHaveValue(value);
}

const areaText = async (area: Locator) => (await area.textContent()) ?? '';

test('gzip-converter: compresses to valid gzip, zlib and raw deflate and decompresses back with exact text', async ({
  page,
}) => {
  const tool = texts('gzip-converter');
  await page.goto('/gzip-converter');
  const raw = page.getByRole('textbox', { name: tool['label-string-to-compress'], exact: true });
  const compressed = page.getByRole('textbox', {
    name: tool['label-compressed-string-to-decompress'],
    exact: true,
  });
  const outputs = page.getByTestId('area-content');
  await expect(outputs).toHaveCount(4);

  const message = 'Hello VirkiOS 🚀\nline two';
  await raw.fill(message);
  const gzipBase64 = await areaText(outputs.nth(0));
  const zlibBase64 = await areaText(outputs.nth(1));
  const deflateBase64 = await areaText(outputs.nth(2));
  const gzipBytes = Buffer.from(gzipBase64, 'base64');
  const zlibBytes = Buffer.from(zlibBase64, 'base64');
  const deflateBytes = Buffer.from(deflateBase64, 'base64');

  expect(gzipBytes.subarray(0, 2).toString('hex')).toBe('1f8b');
  expect(gunzipSync(gzipBytes).toString('utf8')).toBe(message);
  expect(inflateSync(zlibBytes).toString('utf8')).toBe(message);
  expect(inflateRawSync(deflateBytes).toString('utf8')).toBe(message);

  await compressed.fill(gzipBase64);
  await expect.poll(() => areaText(outputs.nth(3))).toBe(message);
  await compressed.fill(zlibBase64);
  await expect.poll(() => areaText(outputs.nth(3))).toBe(message);
  await compressed.fill(deflateBase64);
  await expect.poll(() => areaText(outputs.nth(3))).toBe(message);

  const nodeGzip = gzipSync(Buffer.from('Node zlib payload')).toString('base64');
  const nodeZlib = deflateSync(Buffer.from('Node zlib payload')).toString('base64');
  const nodeDeflate = deflateRawSync(Buffer.from('Node zlib payload')).toString('base64');
  for (const value of [nodeGzip, nodeZlib, nodeDeflate]) {
    await compressed.fill(value);
    await expect.poll(() => areaText(outputs.nth(3))).toBe('Node zlib payload');
  }

  await compressed.fill('not a compressed base64 string');
  await expect.poll(() => areaText(outputs.nth(3))).toBe('# invalid compressed base64 string');

  await compressed.fill(gzipSync(Buffer.from(message)).toString('base64'));
  await expect.poll(() => areaText(outputs.nth(3))).toBe(message);
});

test('mime-converter: encodes and decodes exact RFC 2047 encoded words for both encodings', async ({ page }) => {
  const tool = texts('mime-converter');
  await page.goto('/mime-converter');
  const raw = page.getByRole('textbox', { name: tool['label-string-to-encode'], exact: true });
  const encoded = page.getByRole('textbox', { name: tool['label-encoded-string-to-decode'], exact: true });
  const outputs = page.getByTestId('area-content');
  await expect(outputs).toHaveCount(3);

  await raw.fill('Hello World');
  await expect.poll(() => areaText(outputs.nth(0))).toBe('=?UTF-8?Q?Hello_World?=');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('=?UTF-8?B?SGVsbG8gV29ybGQ=?=');

  await raw.fill('a=b?c_d é');
  await expect.poll(() => areaText(outputs.nth(0))).toBe('=?UTF-8?Q?a=3Db=3Fc=5Fd_=C3=A9?=');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('=?UTF-8?B?YT1iP2NfZCDDqQ==?=');

  await encoded.fill('=?UTF-8?Q?Hello_World?= and =?UTF-8?B?8J+YgA==?=');
  await expect.poll(() => areaText(outputs.nth(2))).toBe('Hello World and 😀');
  await encoded.fill('=?UTF-8?Q?one?= =?UTF-8?Q?two?=');
  await expect.poll(() => areaText(outputs.nth(2))).toBe('onetwo');
  await encoded.fill('plain text without encoded words');
  await expect.poll(() => areaText(outputs.nth(2))).toBe('plain text without encoded words');
  await encoded.fill('=?UTF-8?Q?broken');
  await expect.poll(() => areaText(outputs.nth(2))).toBe('=?UTF-8?Q?broken');

  await raw.fill('');
  await expect.poll(() => areaText(outputs.nth(0))).toBe('=?UTF-8?Q??=');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('=?UTF-8?B??=');
});

test('hex-converter: decodes and encodes every numeric format and struct mode with validation errors', async ({
  page,
}) => {
  const tool = texts('hex-converter');
  await page.goto('/hex-converter');
  const hex = page.getByRole('textbox', { name: tool['label-hex-data-to-decode'], exact: true });
  const numbers = page.getByRole('textbox', { name: tool['label-numbers-array-to-encode'], exact: true });
  const outputs = page.getByTestId('area-content');
  const decodedOutput = outputs.nth(0);
  const encodedOutput = outputs.nth(1);

  await hex.fill('01000000');
  await expect.poll(() => areaText(decodedOutput)).toBe('1');

  await chooseCustomSelect(page, 0, tool['label-binary']);
  await hex.fill('4142');
  await setNumberField(page, tool['label-bits'], '8');
  await expect.poll(() => areaText(decodedOutput)).toBe('01000001 01000010');

  await chooseCustomSelect(page, 0, tool['label-hexadecimal']);
  await expect.poll(() => areaText(decodedOutput)).toBe('41 42');

  await chooseCustomSelect(page, 0, tool['label-char-ascii']);
  await expect.poll(() => areaText(decodedOutput)).toBe('A B');

  await chooseCustomSelect(page, 0, tool['label-utf8-string']);
  await expect(page.getByRole('checkbox', { name: tool['tag-big-endian'], exact: true })).toHaveCount(0);
  await hex.fill('48656c6c6f20f09f9a80');
  await expect.poll(() => areaText(decodedOutput)).toBe('Hello 🚀');
  const utf8String = page.getByRole('textbox', { name: tool['label-string-to-encode'], exact: true });
  await utf8String.fill('Hi 🚀');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('48 69 20 f0 9f 9a 80');

  await chooseCustomSelect(page, 0, tool['label-decimal']);
  await setNumberField(page, tool['label-bits'], '32');
  await hex.fill('01000000');
  await expect.poll(() => areaText(decodedOutput)).toBe('1');

  const bigEndian = page.getByRole('checkbox', { name: tool['tag-big-endian'], exact: true });
  await bigEndian.click();
  await expect.poll(() => areaText(decodedOutput)).toBe('16777216');
  await bigEndian.click();

  const signed = page.getByRole('checkbox', { name: tool['tag-signed'], exact: true });
  await hex.fill('ffffffff');
  await expect.poll(() => areaText(decodedOutput)).toBe('4294967295');
  await signed.click();
  await expect.poll(() => areaText(decodedOutput)).toBe('-1');
  await signed.click();

  const floating = page.getByRole('checkbox', { name: tool['tag-floating-point'], exact: true });
  await hex.fill('0000803f');
  await expect.poll(() => areaText(decodedOutput)).toBe('1065353216');
  await floating.click();
  await expect.poll(() => areaText(decodedOutput)).toBe('1');
  await floating.click();

  await setNumberField(page, tool['label-bits'], '8');
  await numbers.fill('65 66 255');
  await expect.poll(() => areaText(encodedOutput)).toBe('41 42 ff');
  const uppercase = formItem(page, tool['label-uppercase']).locator('.n-switch');
  await uppercase.click();
  await expect.poll(() => areaText(encodedOutput)).toBe('41 42 FF');
  await setNumberField(page, tool['label-group-by'], '2');
  await setNumberField(page, tool['label-split-as-rows-by'], '2');
  await numbers.fill('1 2 3 4 5');
  await expect.poll(() => areaText(encodedOutput)).toBe('0102 0304\n05');
  await setNumberField(page, tool['label-group-by'], '0');
  await setNumberField(page, tool['label-split-as-rows-by'], '0');
  await numbers.fill('1 2 3');
  await expect.poll(() => areaText(encodedOutput)).toBe('010203');

  await hex.fill('zz');
  await expect.poll(() => areaText(decodedOutput)).toBe('Error: Invalid hexadecimal input.');
  await numbers.fill('1 nope 3');
  await expect.poll(() => areaText(encodedOutput)).toBe("Error: Invalid number 'nope' at index 1");
  await hex.fill('');
  await numbers.fill('');
  await setNumberField(page, tool['label-group-by'], '1');

  await page.locator('.n-radio').filter({ hasText: tool['label-c-c-typed-struct'] }).click();
  await expect(outputs).toHaveCount(2);
  const structHex = page.getByRole('textbox', { name: tool['label-hex-data-to-decode'], exact: true });
  const structJson = page.getByRole('textbox', { name: tool['label-struct-json-to-encode'], exact: true });
  const structDefinition = page.getByRole('textbox', {
    name: tool['label-c-c-like-struct-definition'],
    exact: true,
  });
  await structHex.fill('0100000002000000');
  await expect.poll(async () => (await areaText(outputs.nth(0))).trim()).toBe(
    JSON.stringify({ x: 1, y: 2 }, null, 2),
  );
  await structJson.fill('{"x": 16909060, "y": 2}');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('04 03 02 01 02 00 00 00');
  await structJson.fill('{');
  await expect.poll(() => areaText(outputs.nth(1))).toContain('SyntaxError');

  await structJson.fill('{"x": 1}');
  await structDefinition.fill('{ x: }');
  await expect(page.locator('.feedback')).toHaveText(tool['message-struct-definition-is-not-a-valid-json']);
  await expect.poll(() => areaText(outputs.nth(0))).toContain('Error:');
  await structDefinition.fill('{ x: "nope" }');
  await expect(page.locator('.feedback')).toHaveCount(0);
  await expect.poll(() => areaText(outputs.nth(0))).toBe('Error: Unsupported type: nope');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('Error: Unsupported type: nope');
  await structDefinition.fill('{ x: "uint8[]" }');
  await expect.poll(() => areaText(outputs.nth(0))).toBe('Error: Unsupported unsized array: uint8[]');
  await expect.poll(() => areaText(outputs.nth(1))).toBe('Error: Unsupported unsized array: uint8[]');
  await structDefinition.fill('{ x: "int32" }');
  await structHex.fill('zz');
  await expect.poll(() => areaText(outputs.nth(0))).toBe('Error: Invalid hexadecimal input.');
});

test('keycode-info: reports exact key data, all layouts, scancodes and modifiers', async ({ page }) => {
  const tool = texts('keycode-info');
  await page.goto('/keycode-info');
  const values = () =>
    page
      .locator('.n-input-group input')
      .evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value));
  await expect(page.locator('.n-input-group')).toHaveCount(0);
  await expect(
    page.getByText(tool['tag-press-the-key-on-your-keyboard-you-want-to-get-info-about-this-key'], { exact: true }),
  ).toBeVisible();

  await page.keyboard.press('a');
  await expect.poll(values).toEqual(['a', '65', 'KeyA', '10', '16', '0', '']);

  const layouts = [
    ['AZERTY', ['a', '65', 'KeyA', '10', '16', '0', '']],
    ['QWERTY', ['a', '65', 'KeyA', '1e', '30', '0', '']],
    ['QWERTZ', ['a', '65', 'KeyA', '1e', '30', '0', '']],
    ['DVORAK', ['a', '65', 'KeyA', '1e', '30', '0', '']],
    ['JIS', ['a', '65', 'KeyA', '1e', '30', '0', '']],
    ['RUSSIAN', ['a', '65', 'KeyA', '1e', '30', '0', '']],
    ['NORDIC', ['a', '65', 'KeyA', '1e', '30', '0', '']],
  ] as const;
  for (const [layout, expected] of layouts) {
    await chooseCustomSelect(page, 0, layout);
    await expect.poll(values).toEqual(expected);
  }

  await page.keyboard.press('y');
  const yLayouts = [
    ['QWERTZ', ['y', '89', 'KeyY', '2c', '44', '0', '']],
    ['DVORAK', ['y', '89', 'KeyY', '21', '33', '0', '']],
    ['QWERTY', ['y', '89', 'KeyY', '15', '21', '0', '']],
  ] as const;
  for (const [layout, expected] of yLayouts) {
    await chooseCustomSelect(page, 0, layout);
    await expect.poll(values).toEqual(expected);
  }

  await page.keyboard.press('Shift+A');
  await expect.poll(values).toEqual(['A', '65', 'KeyA', '1e', '30', '0', 'Shift']);

  await page.keyboard.down('Meta');
  await page.keyboard.down('Control');
  await page.keyboard.down('Alt');
  await page.keyboard.press('a');
  await page.keyboard.up('Alt');
  await page.keyboard.up('Control');
  await page.keyboard.up('Meta');
  await expect.poll(values).toEqual(['a', '65', 'KeyA', '1e', '30', '0', 'Meta + Ctrl + Alt']);
});

test('nmap-command-builder: builds the exact command for every preset and custom option and rejects a missing target', async ({
  page,
}) => {
  const tool = texts('nmap-command-builder');
  await page.goto('/nmap-command-builder');
  const target = formItem(page, tool['label-target']).locator('input');
  const output = page.getByTestId('area-content');
  await expect(output).toHaveCount(1);

  await expect(output).toHaveText('# ERROR: Target is missing');
  await target.fill('example.com');

  const presets = [
    [tool['label-default-scan'], []],
    [tool['label-quick-scan'], ['-T4', '-F']],
    [tool['label-intense-scan'], ['-T4', '-A', '-v']],
    [tool['label-full-tcp-scan'], ['-sS', '-p-', '-T4']],
    [tool['label-udp-scan'], ['-sU', '-T4']],
    [tool['label-ping-sweep'], ['-sn']],
    [tool['label-no-ping-stealth-host-discovery'], ['-Pn']],
    [tool['label-top-ports-100'], ['--top-ports', '100', '-T4']],
    [tool['label-top-ports-1000'], ['--top-ports', '1000', '-T4']],
    [tool['label-firewall-evasion'], ['-f', '-D', 'RND:10', '--data-length', '50']],
    [tool['label-ipv6-scan'], ['-6', '-sS']],
    [tool['label-service-version-deep-scan'], ['-sV', '--version-intensity', '9']],
    [tool['label-vulnerability-scan-nse-vuln'], ['--script', 'vuln']],
    [tool['label-http-enumeration'], ['-p', '80,443', '--script', 'http-enum']],
    [tool['label-smb-enumeration'], ['--script', 'smb-enum*']],
    [tool['label-dns-brute-force'], ['--script', 'dns-brute']],
    [tool['label-ftp-audit'], ['--script', 'ftp-*']],
    [tool['label-ssh-audit'], ['--script', 'ssh-*']],
    [tool['label-full-recon-os-version-scripts'], ['-A', '-sC', '-sV', '-O', '-T4']],
  ] as const;
  const presetSelect = page.locator('.n-tab-pane:visible .n-select');
  for (const [label, flags] of presets) {
    await chooseNSelect(presetSelect, label);
    await expect(output).toHaveText(['nmap', ...flags, '-T4', 'example.com'].join(' '));
  }
  await chooseNSelect(presetSelect, tool['label-default-scan']);
  await expect(output).toHaveText('nmap -T4 example.com');

  await page.locator('.n-tabs-tab').getByText(tool['tab-custom'], { exact: true }).click();
  const pane = page.locator('.n-tab-pane:visible');
  const visibleToggle = (label: string) => pane.locator('.n-form-item').filter({ hasText: label }).locator('.n-switch');
  for (const label of [
    tool['label-os-detection-o'],
    tool['label-version-detection-sv'],
    tool['label-default-scripts-sc'],
    tool['label-traceroute-traceroute'],
    tool['label-verbose-v'],
    tool['label-aggressive-a'],
  ]) {
    const control = visibleToggle(label);
    await expect(control).toHaveCount(1);
    await control.click();
    await expect(control).toHaveClass(/n-switch--active/);
  }
  await pane
    .locator('.n-form-item')
    .filter({ hasText: tool['label-custom-ports-p'] })
    .locator('input')
    .fill('80,443');
  const timing = pane
    .locator('.n-form-item')
    .filter({ hasText: tool['label-timing-t'] })
    .locator('.n-input-number input');
  await timing.fill('5');
  await timing.press('Enter');
  await timing.blur();
  await pane
    .locator('.n-form-item')
    .filter({ hasText: tool['label-nse-scripts-script'] })
    .locator('input')
    .fill('vuln,http-title');
  await pane
    .locator('.n-form-item')
    .filter({ hasText: tool['label-output-file-on'] })
    .locator('input')
    .fill('scan.txt');
  await expect(output).toHaveText(
    'nmap -O -sV -sC --traceroute -v -A -p 80,443 -T5 --script="vuln,http-title" -oN scan.txt example.com',
  );

  await target.fill('');
  await expect(output).toHaveText('# ERROR: Target is missing');
});

test('resistor-calculator: converts all band counts, notation, number, tolerance, layout and rejects invalid input', async ({
  page,
}) => {
  const meta = en.tools['resistor-calculator'];
  const tool = meta.texts;
  await page.goto('/resistor-calculator');
  const pane = () => page.locator('.n-tab-pane:visible');
  const convert = () => pane().getByRole('button', { name: tool['tag-convert'], exact: true });
  const openTab = async (label: string) => {
    await page.locator('.n-tabs-tab').getByText(label, { exact: true }).click();
    await expect(page.locator('.n-tabs-tab--active')).toContainText(label);
    await expect(page.locator('.n-tab-pane:visible')).toHaveCount(1);
  };
  const chooseBandCount = async (option: string) => {
    const select = pane()
      .locator('.n-form-item')
      .filter({ has: page.getByText(tool['label-band-count'], { exact: true }) })
      .locator('.n-select');
    await chooseNSelect(select, option);
  };
  const tags = () => pane().locator('.n-tag');

  const bandsInput = pane().getByPlaceholder(tool['placeholder-e-g-red-violet-brown-gold'], { exact: true });
  await bandsInput.fill('red, violet, brown, gold');
  await convert().click();
  await expect(page.getByText('270Ω ±5%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'brown', 'gold']);
  await expect(pane().locator('svg circle')).toHaveCount(0);
  await expect(pane().locator('svg rect')).toHaveCount(5);
  await pane().locator('.n-radio-button').filter({ hasText: tool['tag-radial'] }).click();
  await expect(pane().locator('svg circle')).toHaveCount(1);
  await expect(pane().locator('svg rect')).toHaveCount(4);
  await pane().locator('.n-radio-button').filter({ hasText: tool['tag-axial'] }).click();

  await bandsInput.fill('red, violet, red, white');
  await convert().click();
  await expect(page.getByText(/Invalid band order/)).toBeVisible();
  await expect(tags()).toHaveCount(0);
  await bandsInput.fill('gold, violet, red, gold');
  await convert().click();
  await expect(page.getByText(/Invalid band order/)).toBeVisible();
  await expect(tags()).toHaveCount(0);

  await chooseBandCount(tool['label-5-band']);
  await bandsInput.fill('red, violet, black, brown, gold');
  await convert().click();
  await expect(page.getByText('2k7Ω ±5%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'black', 'brown', 'gold']);

  await bandsInput.fill('red, violet, black, brown, gray');
  await convert().click();
  await expect(page.getByText('2k7Ω ±0.05%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'black', 'brown', 'gray']);

  await chooseBandCount(tool['label-6-band']);
  await bandsInput.fill('red, violet, black, brown, gold, brown');
  await convert().click();
  await expect(page.getByText('2k7Ω ±5%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'black', 'brown', 'gold', 'brown']);

  await bandsInput.fill('grey, red, black, black, brown, black');
  await convert().click();
  await expect(page.getByText('820Ω ±1%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['grey', 'red', 'black', 'black', 'brown', 'black']);

  await bandsInput.fill('red, violet, black, brown, grey, black');
  await convert().click();
  await expect(page.getByText('2k7Ω ±0.05%', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'black', 'brown', 'grey', 'black']);

  await bandsInput.fill('red, violet, brown');
  await convert().click();
  await expect(page.getByText(/Please enter exactly 6 valid color bands/)).toBeVisible();
  await expect(tags()).toHaveCount(0);
  await bandsInput.fill('red, violet, gold, brown, gold, brown');
  await convert().click();
  await expect(page.getByText(/Conversion failed/)).toBeVisible();

  await openTab(meta.text['notation-bands']);
  const notationInput = pane().getByPlaceholder(tool['placeholder-e-g-2k7ω-5-or-2k7-5'], { exact: true });
  await chooseBandCount(tool['label-4-band']);
  await notationInput.fill('2k7Ω ±5%');
  await convert().click();
  await expect(pane().getByText('Result: red, violet, red, gold', { exact: true })).toBeVisible();
  await expect(tags()).toHaveText(['red', 'violet', 'red', 'gold']);
  await chooseBandCount(tool['label-5-band']);
  await notationInput.fill('2k7 5%');
  await convert().click();
  await expect(pane().getByText('Result: red, violet, black, brown, gold', { exact: true })).toBeVisible();
  await notationInput.fill('2k7');
  await convert().click();
  await expect(pane().getByText('Result: red, violet, black, brown, brown', { exact: true })).toBeVisible();
  await chooseBandCount(tool['label-6-band']);
  await notationInput.fill('2k7 5%');
  await convert().click();
  await expect(pane().getByText('Result: red, violet, black, brown, gold, black', { exact: true })).toBeVisible();
  await notationInput.fill('abc');
  await convert().click();
  await expect(pane().getByText('Invalid notation format: Error: Invalid string', { exact: true })).toBeVisible();

  await openTab(meta.text['number-notation']);
  const numberInput = pane().locator('.n-input-number input');
  await numberInput.fill('2700');
  await numberInput.press('Enter');
  await numberInput.blur();
  await expect(numberInput).toHaveValue('2700');
  for (const [label, expected] of [
    [tool['label-1'], 'Result: 2k7Ω ±1%'],
    [tool['label-2'], 'Result: 2k7Ω ±2%'],
    [tool['label-5'], 'Result: 2k7Ω ±5%'],
    [tool['label-10'], 'Result: 2k7Ω ±10%'],
  ] as const) {
    await chooseNSelect(pane().locator('.n-select'), label);
    await convert().click();
    await expect(pane().getByText(expected, { exact: true })).toBeVisible();
  }
  await numberInput.fill('0');
  await numberInput.press('Enter');
  await numberInput.blur();
  await convert().click();
  await expect(pane().getByText('Please enter a valid positive number.', { exact: true })).toBeVisible();

  await openTab(meta.text['notation-number']);
  const notationNumberInput = pane().getByPlaceholder(tool['placeholder-e-g-2k7ω-5-or-2k7-5'], { exact: true });
  await notationNumberInput.fill('4k7');
  await convert().click();
  await expect(pane().getByText('Result: 4700Ω', { exact: true })).toBeVisible();
  await notationNumberInput.fill('abc');
  await convert().click();
  await expect(pane().getByText('Invalid notation format: Error: Invalid string', { exact: true })).toBeVisible();
});

test('url-builder: parses inferred values, edits every parameter and element type, rebuilds exact URLs and rejects invalid URLs', async ({
  page,
}) => {
  const tool = texts('url-builder');
  const invalid = tool['message-invalid-url'];
  await page.goto('/url-builder');

  const loadUrl = formItem(page, tool['label-load-url']).locator('input');
  const baseUrl = formItem(page, tool['label-base-url']).locator('input');
  const parse = page.getByRole('button', { name: tool['tag-parse'], exact: true });
  const output = page.getByTestId('area-content');
  const setNumber = async (input: Locator, value: string) => {
    await input.fill(value);
    await input.press('Enter');
    await input.blur();
    await expect(input).toHaveValue(value);
  };

  await expect(output).toHaveCount(0);
  await loadUrl.fill('not a url');
  await parse.click();
  await expect(page.getByRole('alert')).toHaveText(invalid);
  await expect(baseUrl).toHaveValue('');
  await expect(output).toHaveCount(0);

  const base = 'https://example.com/path';
  const parsedQuery =
    's=hello+world&n=42&b=true&d=2024-05-06&dt=2024-05-06T12%3A34%3A56.000Z&arr%5B%5D=1&arr%5B%5D=2';
  await loadUrl.fill(`${base}?${parsedQuery}`);
  await parse.click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(baseUrl).toHaveValue(base);
  await expect(output).toHaveText(`${base}?${parsedQuery}`);

  const outer = page.locator('.n-dynamic-input').first();
  const rows = outer.locator(':scope > .n-dynamic-input-item');
  await expect(rows).toHaveCount(6);
  await expect(page.locator('.n-dynamic-input-item')).toHaveCount(8);
  const keyInputs = page.getByPlaceholder(tool['placeholder-key'], { exact: true });
  await expect(keyInputs).toHaveCount(6);
  await expect
    .poll(() => keyInputs.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).value)))
    .toEqual(['s', 'n', 'b', 'd', 'dt', 'arr']);

  await rows.last().locator(':scope > .n-dynamic-input-item__action button').nth(1).click();
  await expect(rows).toHaveCount(7);
  await expect(page.locator('.n-dynamic-input-item')).toHaveCount(9);
  const fresh = rows.nth(6);
  await fresh.getByPlaceholder(tool['placeholder-key'], { exact: true }).fill('fresh');
  await fresh.getByPlaceholder(tool['placeholder-value'], { exact: true }).fill('x y');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh=x+y`);

  const freshType = fresh.locator('.n-select').first();
  await chooseNSelect(freshType, tool['label-number']);
  const freshNumber = fresh.locator('.n-input-number input');
  await setNumber(freshNumber, '42');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh=42`);

  await chooseNSelect(freshType, tool['label-boolean']);
  const freshSwitch = fresh.locator('.n-switch');
  await expect(freshSwitch).toHaveClass(/n-switch--active/);
  await freshSwitch.click();
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh=false`);

  await chooseNSelect(freshType, tool['label-date']);
  const freshDate = fresh.locator('.n-date-picker input');
  await freshDate.fill('2024-06-15');
  await freshDate.press('Enter');
  await freshDate.blur();
  await expect(freshDate).toHaveValue('2024-06-15');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh=2024-06-15`);

  await chooseNSelect(freshType, tool['label-datetime']);
  const freshDateTime = fresh.locator('.n-date-picker input');
  await freshDateTime.fill('2024-06-15 12:30:00');
  await freshDateTime.press('Enter');
  await freshDateTime.blur();
  await expect(freshDateTime).toHaveValue('2024-06-15 12:30:00');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh=2024-06-15T10%3A30%3A00.000Z`);

  await chooseNSelect(freshType, tool['label-array']);
  const freshElementType = fresh.locator('.n-select').nth(1);
  await chooseNSelect(freshElementType, tool['label-string']);
  const innerItems = fresh.locator('.n-dynamic-input > .n-dynamic-input-item');
  await expect(innerItems).toHaveCount(1);
  await innerItems.locator('.n-input input').fill('one two');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=one+two`);

  await innerItems.last().locator(':scope > .n-dynamic-input-item__action button').nth(1).click();
  await expect(innerItems).toHaveCount(2);
  await innerItems.nth(1).locator('.n-input input').fill('second');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=one+two&fresh%5B%5D=second`);

  await chooseNSelect(freshElementType, tool['label-number']);
  const innerNumbers = innerItems.locator('.n-input-number input');
  await setNumber(innerNumbers.nth(0), '7');
  await setNumber(innerNumbers.nth(1), '8');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=7&fresh%5B%5D=8`);

  await chooseNSelect(freshElementType, tool['label-boolean']);
  const innerSwitches = innerItems.locator('.n-switch');
  await expect(innerSwitches.nth(0)).toHaveClass(/n-switch--active/);
  await innerSwitches.nth(0).click();
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=false&fresh%5B%5D=true`);

  await chooseNSelect(freshElementType, tool['label-date']);
  const innerDates = innerItems.locator('.n-date-picker input');
  await innerDates.nth(0).fill('2024-06-20');
  await innerDates.nth(0).press('Enter');
  await innerDates.nth(0).blur();
  await expect(innerDates.nth(0)).toHaveValue('2024-06-20');
  await innerDates.nth(1).fill('2024-06-21');
  await innerDates.nth(1).press('Enter');
  await innerDates.nth(1).blur();
  await expect(innerDates.nth(1)).toHaveValue('2024-06-21');
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=2024-06-20&fresh%5B%5D=2024-06-21`);

  await chooseNSelect(freshElementType, tool['label-datetime']);
  const innerDateTimes = innerItems.locator('.n-date-picker input');
  await innerDateTimes.nth(0).fill('2024-06-20 12:00:00');
  await innerDateTimes.nth(0).press('Enter');
  await innerDateTimes.nth(0).blur();
  await expect(innerDateTimes.nth(0)).toHaveValue('2024-06-20 12:00:00');
  await innerDateTimes.nth(1).fill('2024-06-21 13:00:00');
  await innerDateTimes.nth(1).press('Enter');
  await innerDateTimes.nth(1).blur();
  await expect(innerDateTimes.nth(1)).toHaveValue('2024-06-21 13:00:00');
  await expect(output).toHaveText(
    `${base}?${parsedQuery}&fresh%5B%5D=2024-06-20T10%3A00%3A00.000Z&fresh%5B%5D=2024-06-21T11%3A00%3A00.000Z`,
  );

  await innerItems.first().locator(':scope > .n-dynamic-input-item__action button').nth(0).click();
  await expect(innerItems).toHaveCount(1);
  await expect(output).toHaveText(`${base}?${parsedQuery}&fresh%5B%5D=2024-06-21T11%3A00%3A00.000Z`);

  await fresh.locator(':scope > .n-dynamic-input-item__action button').nth(0).click();
  await expect(rows).toHaveCount(6);
  await expect(output).toHaveText(`${base}?${parsedQuery}`);

  await baseUrl.fill('https://example.org/new');
  await expect(output).toHaveText(`https://example.org/new?${parsedQuery}`);
  await baseUrl.fill('not a url');
  await expect(output).toHaveText(invalid);

  await loadUrl.fill('bad');
  await parse.click();
  await expect(page.getByRole('alert')).toHaveText(invalid);
  await expect(baseUrl).toHaveValue('');
  await expect(output).toHaveCount(0);
});
