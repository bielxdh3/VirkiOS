// @vitest-environment jsdom
import { createHmac } from 'node:crypto';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clickSmokeAction, closeSmokeSuccessDialogs, firstSmokeActionButton, firstSmokeConfirmationButton, firstSmokeDownloadButton, isSmokeActionName, isSmokeStampExporterReady, smokeEnabledButtonSelector } from './tools-smoke-action';
import { shouldFillNumericSmokeInputs, smokeFieldHint, smokeFileFixture, smokeFillsTextBeforeAction, smokeInputValue, smokeNumericSample, smokeProcessesOnUpload, smokeSelectOptions } from './tools-smoke-input';

describe('tool smoke action detection', () => {
  it('recognizes a file processing action without treating file selection as work', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    expect(smokeActions?.isSmokeActionName, 'isSmokeActionName should recognize actionable buttons').toBeTypeOf('function');
    if (!smokeActions) return;

    expect(smokeActions.isSmokeActionName('Change channels')).toBe(true);
    expect(smokeActions.isSmokeActionName('Choose files')).toBe(false);
  });

  it('recognizes the operation verbs exposed by the catalog', () => {
    const labels = [
      'Loop', 'Trim audio', 'Extract audio', 'Fade in', 'Reverse video', 'Normalize audio', 'Flip video', 'Refresh roll', 'Save tags', 'Write tags',
      'Spin wheel', 'Randomize port', 'Burn subtitles', 'Embed subtitles', 'Rename files', 'Mute video',
      'Stabilize video', 'Add watermark', 'Render HTML', 'Remove background', 'Adjust volume', 'Find duplicates',
      'Draw waveform', 'Test DNS', 'Play sound', 'Update other calendars', 'Make the chart', 'Parse TLV', 'Ask the resolvers', 'Send DNS query', 'Query DNS', 'Lookup', 'Expand All', 'Get GEO Location Infos', 'Download BMI Calculator',
      'Encrypt', 'Decrypt', 'Connect', 'Confirm', 'Add Option', 'Baixar BIP39 passphrase generator',
    ];
    for (const label of labels) {
      expect(isSmokeActionName(label), `${label} should be clicked as a tool operation`).toBe(true);
    }
    expect(isSmokeActionName('Remove file')).toBe(false);
    expect(isSmokeActionName('Remove specks')).toBe(false);
    expect(isSmokeActionName('Copy roll result')).toBe(false);
    expect(isSmokeActionName('Display settings')).toBe(false);
    expect(isSmokeActionName('Back')).toBe(false);
  });

  it('recognizes a refresh button as a generator operation', () => {
    expect(isSmokeActionName('Refresh')).toBe(true);
    expect(isSmokeActionName('Refresh UUIDs')).toBe(true);
  });

  it('returns the matched button object without reselecting by accessible name', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    const firstSmokeActionButton = Reflect.get(smokeActions ?? {}, 'firstSmokeActionButton') as
      | ((buttons: { count(): Promise<number>; nth(index: number): unknown }) => Promise<unknown>)
      | undefined;
    expect(firstSmokeActionButton, 'firstSmokeActionButton should preserve the matched locator').toBeTypeOf('function');
    if (!firstSmokeActionButton) return;

    const matchedButton = {
      getAttribute: async () => null,
      innerText: async () => 'Download',
    };
    const buttons = { count: async () => 1, nth: () => matchedButton };

    await expect(firstSmokeActionButton(buttons)).resolves.toBe(matchedButton);
  });

  it('finds a newly available download action after a file operation', async () => {
    const buttons = [
      { getAttribute: async () => null, innerText: async () => 'Merge' },
      { getAttribute: async () => null, innerText: async () => 'Download merged CSV' },
    ];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeDownloadButton(collection)).resolves.toBe(buttons[1]);
  });

  it('prefers a primary operation over a download button earlier in the DOM', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    const firstSmokeActionButton = Reflect.get(smokeActions ?? {}, 'firstSmokeActionButton') as
      | ((buttons: { count(): Promise<number>; nth(index: number): unknown }) => Promise<unknown>)
      | undefined;
    expect(firstSmokeActionButton, 'firstSmokeActionButton should prioritize the tool operation').toBeTypeOf('function');
    if (!firstSmokeActionButton) return;

    const buttons = [
      { getAttribute: async () => null, innerText: async () => 'Download Number list generator' },
      { getAttribute: async () => null, innerText: async () => 'Generate numbers' },
    ];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeActionButton(collection)).resolves.toBe(buttons[1]);
  });

  it('prefers a button with the tool template run hook', async () => {
    const buttons = [
      { getAttribute: async () => null, innerText: async () => 'Download' },
      { getAttribute: async (name: string) => name === 'data-test' ? 'run' : null, innerText: async () => 'Run' },
    ];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeActionButton(collection)).resolves.toBe(buttons[1]);
  });

  it('skips a button that vanished while the list was read instead of waiting for it', async () => {
    const timeouts: unknown[] = [];
    const vanished = async (options?: { timeout: number }) => {
      timeouts.push(options?.timeout);
      throw new Error('Timeout exceeded.');
    };
    const buttons = [
      { getAttribute: (_name: string, options?: { timeout: number }) => vanished(options), innerText: vanished },
      { getAttribute: async () => null, innerText: async () => 'Generate' },
    ];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeActionButton(collection)).resolves.toBe(buttons[1]);
    expect(timeouts).toEqual([1_000, 1_000, 1_000]);
  });

  it('ignores the site search and stops reading a huge button list', async () => {
    let read = 0;
    const button = (name: string) => ({ getAttribute: async () => null, innerText: async () => name });
    const collection = { count: async () => 3_000, nth: (index: number) => { read += 1; return button(index ? 'Copy' : 'Search tools'); } };

    await expect(firstSmokeActionButton(collection)).resolves.toBeUndefined();
    expect(read).toBe(100);
    expect(isSmokeActionName('Export PDF')).toBe(true);
  });

  it('does not take the Confirm of a date picker as the tool action', async () => {
    const confirm = (inDatePicker: boolean) => ({
      getAttribute: async () => null,
      innerText: async () => 'Confirm',
      evaluate: async () => inDatePicker,
    });
    const buttons = [confirm(true), confirm(false)];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeConfirmationButton(collection)).resolves.toBe(buttons[1]);
  });

  it('finds a visible confirmation action in page-level buttons', async () => {
    const buttons = [
      { getAttribute: async () => null, innerText: async () => 'Calculate' },
      { getAttribute: async () => null, innerText: async () => 'Confirm' },
    ];
    const collection = { count: async () => buttons.length, nth: (index: number) => buttons[index] };

    await expect(firstSmokeConfirmationButton(collection)).resolves.toBe(buttons[1]);
  });

  it('recognizes the API tester submit action', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    expect(smokeActions?.isSmokeActionName, 'isSmokeActionName should recognize API submission').toBeTypeOf('function');
    if (!smokeActions) return;

    expect(smokeActions.isSmokeActionName('Call API')).toBe(true);
  });

  it('recognizes operation labels used by list, text, and network tools', () => {
    for (const label of ['Ping All', 'Repeat', 'Chunk list into groups', 'Insert columns', 'Swap columns', 'Truncate text', 'Remove duplicates']) {
      expect(isSmokeActionName(label), `${label} should be clicked as a tool operation`).toBe(true);
    }
  });

  it('dismisses blocking popups and does not wait for a download navigation', async () => {
    const calls: unknown[] = [];
    const page = { keyboard: { press: async (key: string) => { calls.push(['press', key]); } } };
    const action = { click: async (options: { timeout: number; noWaitAfter: true }) => { calls.push(['click', options]); } };

    await clickSmokeAction(page, action);

    expect(calls).toEqual([
      ['press', 'Escape'],
      ['click', { timeout: 3_000, noWaitAfter: true }],
    ]);
  });

  it('keeps confirmation popups open until the confirmation action is clicked', async () => {
    const calls: unknown[] = [];
    const page = { keyboard: { press: async (key: string) => { calls.push(['press', key]); } } };
    const action = {
      getAttribute: async () => null,
      innerText: async () => 'Confirm',
      click: async (options: { timeout: number; noWaitAfter: true }) => { calls.push(['click', options]); },
    };

    await clickSmokeAction(page, action);

    expect(calls).toEqual([
      ['click', { timeout: 3_000, noWaitAfter: true }],
    ]);
  });
});

describe('tool smoke input samples', () => {
  it('fills numeric inputs for calculators and generators', () => {
    expect(shouldFillNumericSmokeInputs('calculator')).toBe(true);
    expect(shouldFillNumericSmokeInputs('generator')).toBe(true);
    expect(shouldFillNumericSmokeInputs('text')).toBe(false);
    expect(shouldFillNumericSmokeInputs('interactive')).toBe(false);
  });

  it('uses valid structured input for the JSON tools that rejected generic text', () => {
    expect(smokeInputValue('/javascript-to-json', 'Paste your JavaScript object here')).toBe('({ value: "virki", count: 2 })');
    expect(smokeInputValue('/jq-tester', 'JQ or JSONPath expression')).toBe('.value');
    expect(smokeInputValue('/jq-tester', 'JSON input')).toBe('{"value":"virki","count":2}');
    expect(smokeInputValue('/json-linter', 'JSON content')).toBe('{"value":"virki","count":2}');
    expect(smokeInputValue('/jwt-generator', 'JSON payload')).toBe('{"value":"virki","count":2}');
  });

  it('gives the list comparer distinct lists to compare', () => {
    expect(smokeInputValue('/list-comparer', 'List 1', 'text', 1)).toBe('alpha\nshared');
    expect(smokeInputValue('/list-comparer', 'List 2', 'text', 2)).toBe('shared\nbeta');
  });

  it('uses the input format for converters whose output format appears in the route', () => {
    expect(smokeInputValue('/xml-to-json', 'XML input')).toBe('<root>Virki smoke test</root>');
    expect(smokeInputValue('/csv-to-json', 'CSV input')).toBe('name,count\nvirki,2');
    expect(smokeInputValue('/yaml-to-json', 'YAML input')).toBe('value: virki\ncount: 2');
  });

  it('provides valid representative inputs for common validators and converters', () => {
    expect(smokeInputValue('/docker-run-to-kubernetes', 'Docker run command')).toContain('docker run');
    expect(smokeInputValue('/ipv4-subnet-calculator', 'IPv4 address or CIDR')).toBe('192.0.2.0/24');
    expect(smokeInputValue('/gtin-validator', 'Product code')).toBe('4006381333931');
    expect(smokeInputValue('/jwt-parser', 'JWT to decode')).toContain('.');
    expect(smokeInputValue('/ansible-vault-crypt-decrypt', 'Encryption password')).toBe('Virki-smoke-secret-42!');
  });

  it('uses a letter-bearing sample for case conversion and a plausible BMI pair', () => {
    expect(smokeInputValue('/case-converter', 'Your string')).toBe('Virki smoke Test 123');
    expect(smokeInputValue('/case-converter', 'Your cleaning regex')).toBe('');
    expect(smokeNumericSample('/bmi-calculator', 0)).toBe(80);
    expect(smokeNumericSample('/bmi-calculator', 1)).toBe(2);
  });

  it('uses meaningful search, list, and network samples instead of generic text', () => {
    expect(smokeInputValue('/iso-3166-searcher', 'Search countries')).toBe('United States');
    expect(smokeInputValue('/iso-639-searcher', 'Search languages')).toBe('English');
    expect(smokeInputValue('/ping', 'Targets (IPs/CIDRs/Hostnames)')).toBe('example.com');
    expect(smokeNumericSample('/ping', 0)).toBe(1);
    expect(smokeInputValue('/https-tester', 'Host')).toBe('example.com');
    expect(smokeInputValue('/https-tester', 'Port')).toBe('443');
    expect(smokeInputValue('/multi-link-downloader', 'Link to download', 'url')).toBe('https://example.com/');
    expect(smokeInputValue('/user-agent-parser', 'User agent')).toContain('Mozilla/5.0');
    expect(smokeInputValue('/list-chunk', 'List', 'text', 0)).toBe('alpha\nbeta\ngamma');
    expect(smokeInputValue('/list-chunk', 'Separator of the input list', 'text', 1)).toBe(',');
    expect(smokeInputValue('/list-duplicates', 'List', 'text', 0)).toBe('virki\nvirki\nsmoke');
    expect(smokeInputValue('/repeat-text', 'Text to repeat', 'text', 0)).toBe('Virki\nsmoke');
    expect(smokeInputValue('/repeat-text', 'Separator', 'text', 1)).toBe('\\n');
    for (const route of ['/number-generator', '/omni/number/generate']) {
      expect(smokeNumericSample(route, 0)).toBe(10);
      expect(smokeNumericSample(route, 1)).toBe(2);
      expect(smokeNumericSample(route, 2)).toBe(3);
      expect(smokeInputValue(route, 'Separator')).toBe('\\n');
    }
  });

  it('uses tabular clipboard content for the paste-to-Markdown tool', () => {
    expect(smokeInputValue('/paste-as-markdown', 'Content')).toBe('Name\tCount\nVirki\t2');
  });

  it('uses a valid censor symbol for local and Omni censor tools', () => {
    expect(smokeInputValue('/censor-words', 'Symbol to replace words')).toBe('*');
    expect(smokeInputValue('/omni/string/censor', 'Character to censor with')).toBe('*');
  });

  it('uses valid CSR fields and a real calendar range', () => {
    expect(smokeInputValue('/csr-generator', 'Country')).toBe('US');
    expect(smokeNumericSample('/csr-generator', 0)).toBe(2048);
    expect(smokeNumericSample('/which-day', 0)).toBe(15);
    expect(smokeNumericSample('/which-day', 1)).toBe(1);
    expect(smokeNumericSample('/which-day', 2)).toBe(2024);
    expect(smokeNumericSample('/which-day', 3)).toBe(2024);
  });

  it('uses valid expressions and meaningful pairs for input-driven tools', () => {
    expect(smokeInputValue('/math-evaluator', 'Your math expression')).toBe('1 + 2 * 3');
    expect(smokeInputValue('/mermaid-exporter', 'Mermaid code')).toBe('graph TD\nA[Start] --> B[Finish]');
    expect(smokeInputValue('/duplicate-line-finder', 'Text to search')).toBe('virki\nvirki\nsmoke');
    expect(smokeInputValue('/date-duration-calculator', 'Duration (s)')).toBe('1h 30m\n-15s');
  });

  it('uses valid samples for both sides of the base64-to-hex converter', () => {
    expect(smokeInputValue('/base64-hex-converter', 'Hex Array to encode')).toBe('2a');
    expect(smokeInputValue('/base64-hex-converter', 'Base64 Hex Array to decode')).toBe('NDI=');
  });

  it('pairs the JWT parser sample with its verification secret', () => {
    const [header, payload, signature] = smokeInputValue('/jwt-parser', 'JWT to decode').split('.');
    const secret = smokeInputValue('/jwt-parser', 'Secret or public key');

    expect(createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url')).toBe(signature);
  });

  it('uses the accepted image fixture for an image-to-PDF route', async () => {
    const smokeInput = await import('./tools-smoke-input').catch(() => undefined);
    const smokeFileFixture = Reflect.get(smokeInput ?? {}, 'smokeFileFixture') as
      | ((accept: string, path: string, fixtureDir: string) => string | undefined)
      | undefined;
    expect(smokeFileFixture, 'smokeFileFixture should select a safe input fixture').toBeTypeOf('function');
    if (!smokeFileFixture) return;

    expect(smokeFileFixture('image/png,image/*', '/pdf/image-to-pdf', 'fixtures'))
      .toBe(resolve('fixtures', 'face.png'));
    expect(smokeFileFixture('*/*', '/file-type', 'fixtures'))
      .toBe(resolve('fixtures', 'face.png'));
  });

  it('uses valid samples for exact invalid-input failures in the prior report', () => {
    expect(smokeInputValue('/base64-string-converter', 'Base64 string to decode')).toBe('aGVsbG8=');
    expect(smokeInputValue('/chmod-calculator', 'Copy your symbolic permissions')).toBe('rwxr-xr-x');
    expect(smokeInputValue('/epc-qrcode-generator', 'Account IBAN')).toBe('DE89370400440532013000');
    expect(JSON.parse(smokeInputValue('/eth-transaction-decoder', 'Smart contract ABI'))[0].name).toBe('transfer');
    expect(smokeInputValue('/eth-transaction-decoder', 'Raw transaction')).toMatch(/^0x[a-f\d]+$/i);
    expect(smokeInputValue('/software-licence-compatibility', 'First license SPDX')).toBe('MIT');
    expect(smokeInputValue('/ssh-key-converter', 'Input key')).toMatch(/^ssh-ed25519 /);
    expect(smokeInputValue('/tcp-udp-port-tester', 'Target IP')).toBe('example.com');
    expect(smokeInputValue('/vat-validator', 'VAT number')).toBe('BE0477472701');
    expect(smokeInputValue('/ipv6-address-converter', 'IPv6 address')).toBe('2001:db8::1');
    expect(smokeInputValue('/ip-geo-location', 'IPv4/6 address')).toBe('8.8.8.8');
    expect(smokeInputValue('/short-urls-expander', 'Short URLs to expand')).toBe('https://example.com/');
    expect(smokeInputValue('/safelink-decoder', 'Your input Outlook SafeLink Url')).toBe('https://nam01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2F');
    expect(smokeInputValue('/websocket-tester', 'Url')).toBe('wss://ws.postman-echo.com/raw');
    expect(smokeInputValue('/http-status-codes', 'Search')).toBe('404');
    expect(smokeInputValue('/timezone-converter', 'Search POSIX timezones')).toBe('America/New_York');
    expect(smokeInputValue('/sharepoint-decoder', 'Your input SharePoint Url')).toContain('contoso.sharepoint.com');
    expect(smokeInputValue('/trigo-viewer', 'Equation in term of x')).toBe('sin(x)');
    expect(smokeInputValue('/unicode-formatter', 'Text')).toBe('Virki Unicode 42');
    expect(smokeInputValue('/ip-range-to-cidr', 'Start IPv4/6 address...')).toBe('192.168.1.1');
    expect(smokeInputValue('/ip-range-to-cidr', 'End IPv4/6 address...')).toBe('192.168.1.10');
    expect(smokeInputValue('/snowflake-id-extractor', 'Snowflake ID')).toBe('1263785187301658678');
    expect(smokeInputValue('/snowflake-id-extractor', 'Epoch')).toBe('1420070400000');
    expect(smokeInputValue('/levenshtein-calculator', 'First string', 'text', 0)).toBe('kitten');
    expect(smokeInputValue('/levenshtein-calculator', 'Second string', 'text', 1)).toBe('sitting');
    expect(smokeInputValue('/uuid-converter', 'UUID')).toBe('550e8400-e29b-41d4-a716-446655440000');
    expect(smokeInputValue('/vat-validator', 'VAT number')).toBe('BE0477472701');
    expect(smokeInputValue('/days-calculator', 'Start date', 'date', 0)).toBe('2024-01-15 09:00:00');
    expect(smokeInputValue('/days-calculator', 'End date', 'date', 1)).toBe('2024-01-20 18:00:00');
    expect(smokeNumericSample('/base-converter', 0)).toBe(10);
    expect(smokeNumericSample('/tcp-udp-port-tester', 0)).toBe(80);
    expect(smokeNumericSample('/csv-split', 0)).toBe(1);
  });

  it('uses a valid BIP39 mnemonic when smoke-testing the mnemonic field', () => {
    expect(smokeInputValue('/bip39-generator', 'Passphrase (mnemonic)'))
      .toBe('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
  });

  it('uses a readable HTML fixture for the EPUB converter route', () => {
    expect(smokeFileFixture('text/markdown,text/plain,text/html,.docx', '/to-epub', 'fixtures'))
      .toBe(resolve('fixtures', 'sample.html'));
  });

  it('uses file fixtures in formats required by image metadata tools and a safe raster for Vips', () => {
    expect(smokeFileFixture('image/jpeg,.jpg,.jpeg', '/edit-image-metadata', 'fixtures'))
      .toBe(resolve('fixtures', 'sample.jpg'));
    expect(smokeFileFixture('image/png,image/svg+xml,.svg', '/vips-converter', 'fixtures'))
      .toBe(resolve('fixtures', 'face.png'));
  });

  it('supplies changed metadata values when exercising metadata file tools', () => {
    expect(smokeInputValue('/audio-metadata', 'Title')).toBe('Virki smoke test');
    expect(smokeInputValue('/audio-metadata', 'Artist')).toBe('Virki smoke test');
    expect(smokeInputValue('/audio-metadata', 'Year')).toBe('2024');
    expect(smokeInputValue('/edit-image-metadata', 'Author')).toBe('Virki smoke test');
    expect(smokeInputValue('/edit-image-metadata', 'Date')).toBe('2024-01-15');
  });

  it('finds an adjacent field label when a smoke input has no associated label', () => {
    document.body.innerHTML = '<div class="option-row"><span class="field-label">Separator</span><div><input type="text"></div></div>';
    const field = document.querySelector('input');

    expect(field).not.toBeNull();
    expect(smokeFieldHint(field!)).toContain('Separator');
  });

  it('finds the c-input-text label used to distinguish the BIP39 entropy source from its copyable output', () => {
    document.body.innerHTML = '<div class="c-input-text"><label>Entropy (seed)</label><div class="input-wrapper"><input type="text" value="00000000000000000000000000000000"></div></div>';
    const field = document.querySelector('input');

    expect(field).not.toBeNull();
    expect(smokeFieldHint(field!)).toContain('Entropy (seed)');
  });

  it('provides accepted structured samples for catalog tools that rejected generic text', () => {
    expect(smokeInputValue('/bip39-generator', 'Entropy seed'))
      .toBe('000102030405060708090a0b0c0d0e0f');
    expect(smokeInputValue('/chart-maker', 'Your numbers, one per line: name, value'))
      .toBe('Virki,42\nSmoke,24');
    expect(smokeInputValue('/chart-maker', 'Title (optional)')).toBe('Virki smoke test 123');
    expect(smokeInputValue('/fraction-decimal-converter', 'Fraction')).toBe('1/2');
    expect(smokeInputValue('/duration-calculator', 'Duration (s)'))
      .toBe('1h 30m\n-15s');
    expect(smokeInputValue('/dns-queries', 'Name')).toBe('example.com');
    expect(smokeNumericSample('/port-numbers', 0)).toBe(22);
    expect(smokeSelectOptions('/gitignore-generator')).toEqual(['Node']);
    expect(smokeInputValue('/eth-transaction-decoder', 'Raw Transaction (0x...) or JSON Transaction', 'text', 1))
      .toMatch(/^0xa9059cbb/);
    expect(smokeInputValue('/docker-pangolin-labels', 'Docker Compose YAML')).toContain('services:');
    const sshKey = smokeInputValue('/ssh-key-converter', 'Input key').split(' ')[1];
    const sshBlob = Buffer.from(sshKey, 'base64');
    expect(sshBlob.readUInt32BE(0)).toBe(11);
    expect(sshBlob.subarray(4, 15).toString()).toBe('ssh-ed25519');
    expect(sshBlob.readUInt32BE(15)).toBe(32);
    expect(sshBlob).toHaveLength(51);
    expect(smokeNumericSample('/fitness-computer', 0)).toBe(30);
    expect(smokeNumericSample('/fitness-computer', 1)).toBe(170);
    expect(smokeNumericSample('/fitness-computer', 2)).toBe(70);
    expect(smokeNumericSample('/swap-csv-columns', 0)).toBe(1);
    expect(smokeNumericSample('/swap-csv-columns', 1)).toBe(2);
    expect(smokeInputValue('/swap-csv-columns', 'First column name', 'text', 0)).toBe('name');
    expect(smokeInputValue('/swap-csv-columns', 'Second column name', 'text', 1)).toBe('count');
    expect(smokeInputValue('/emv-tlv-decoder', 'TLV Hex Input'))
      .toMatch(/^4F07A0000000043060[0-9A-F]+$/);
    const htmlTable = smokeInputValue('/html-to-data', 'Paste your HTML content');
    expect(htmlTable).toContain('<table>');
    expect(htmlTable).toContain('<tr><td>Smoke</td><td>3</td></tr>');
    expect(smokeInputValue('/color-wheel', 'Color', 'color')).toBe('#336699');
  });

  it('uses valid source samples for TOON, XSLT, and XML transform routes', () => {
    expect(smokeInputValue('/toon-to-json', 'Your raw TOON content'))
      .toBe('users[2]{id,name,role}:\n  1,Alice,admin\n  2,Bob,user');
    expect(smokeInputValue('/xslt-tester', 'XSLT')).toContain('<xsl:stylesheet');
    expect(smokeInputValue('/xslt-tester', 'XML')).toContain('<root><name>Virki smoke test 123</name></root>');
    expect(smokeInputValue('/dns-query', 'Domain name')).toBe('example.com');
  });

  it('uses valid dice notation instead of generic text', () => {
    expect(smokeInputValue('/dice-roller', 'Dice Roll Notations')).toBe('3d6');
  });
});

describe('tool smoke format fixtures', () => {
  it('feeds each PDF converter its own format and leaves proprietary ones unverified', () => {
    for (const format of ['bmp', 'tiff', 'odg', 'odp', 'ods']) {
      expect(smokeFileFixture('', `/pdf/${format}-to-pdf`, '/fixtures')).toBe(resolve('/fixtures', `sample.${format}`));
    }
    for (const format of ['heic', 'pages', 'pub', 'vsd', 'wpd', 'wps']) {
      expect(smokeFileFixture('', `/pdf/${format}-to-pdf`, '/fixtures')).toBeUndefined();
    }
  });
});

describe('tool smoke required inputs', () => {
  it('gives the bookmark importers files in their own format', () => {
    expect(smokeFileFixture('.json', '/pdf/bookmark', '/fixtures')).toBe(resolve('/fixtures', 'sample-bookmarks.json'));
    expect(smokeFileFixture('.csv', '/pdf/bookmark', '/fixtures')).toBe(resolve('/fixtures', 'sample-bookmarks.csv'));
    expect(smokeFileFixture('.pdf', '/pdf/bookmark', '/fixtures')).toBe(resolve('/fixtures', 'sample.pdf'));
  });

  it('fills the caption of a tool that does nothing without text', () => {
    expect(smokeFillsTextBeforeAction('/meme-generator')).toBe(true);
    expect(smokeFillsTextBeforeAction('/text-overlay')).toBe(true);
    expect(smokeFillsTextBeforeAction('/base64-file-converter')).toBe(false);
  });

  it('takes Collate as the action, not the split helper beside it', () => {
    expect(isSmokeActionName('Collate PDF')).toBe(true);
    expect(isSmokeActionName('Auto-detect split (half)')).toBe(false);
  });

  it('judges the comparison by the upload and gives the frame extractor a decodable video', () => {
    expect(smokeProcessesOnUpload('/pdf/compare-pdfs')).toBe(true);
    expect(smokeProcessesOnUpload('/pdf/merge')).toBe(false);
    expect(smokeFileFixture('video/*', '/video-frame-extractor', '/fixtures')).toBe(resolve('/fixtures', 'sample-vp8.webm'));
  });

  it('does not offer a button disabled only by its class', () => {
    const button = (attributes: string) => {
      const host = document.createElement('div');
      host.innerHTML = `<button ${attributes}>Download file</button>`;
      return host.firstElementChild!;
    };

    expect(button('class="c-button disabled"').matches(smokeEnabledButtonSelector)).toBe(false);
    expect(button('disabled').matches(smokeEnabledButtonSelector)).toBe(false);
    expect(button('class="c-button"').matches(smokeEnabledButtonSelector)).toBe(true);
  });
});

describe('tool smoke dialogs and presets', () => {
  it('closes a success dialog and leaves an error dialog open', () => {
    document.body.innerHTML = ['Success', 'JSON Loaded', 'Error']
      .map((title) => `<div class="modal-overlay"><h3>${title}</h3><button>OK</button></div>`)
      .join('');
    document.body.innerHTML = `<div id="modal-container">${document.body.innerHTML}</div>`;
    const clicked: string[] = [];
    for (const dialog of document.querySelectorAll('.modal-overlay')) {
      dialog.querySelector('button')?.addEventListener('click', () => clicked.push(dialog.querySelector('h3')?.textContent ?? ''));
    }

    closeSmokeSuccessDialogs();

    expect(clicked).toEqual(['Success', 'JSON Loaded']);
    document.body.innerHTML = '';
  });

  it('never takes the portal offline download for a tool button', async () => {
    const offline = {
      getAttribute: async (name: string) => (name === 'data-test' ? 'download-button' : null),
      innerText: async () => 'Download Csv to Data',
    };
    const buttons = { count: async () => 1, nth: () => offline };

    await expect(firstSmokeActionButton(buttons)).resolves.toBeUndefined();
    await expect(firstSmokeDownloadButton(buttons)).resolves.toBeUndefined();
  });

  it('waits for the stamp exporter inside the viewer frame', () => {
    expect(isSmokeStampExporterReady()).toBe(false);
    document.body.innerHTML = '<iframe></iframe>';
    expect(isSmokeStampExporterReady()).toBe(false);
    Object.assign(document.querySelector('iframe')!.contentWindow!, { pdfjsAnnotationExtensionInstance: { exportPdf: () => {} } });
    expect(isSmokeStampExporterReady()).toBe(true);
    document.body.innerHTML = '';
  });

  it('does not take a batch preset for the tool action', () => {
    expect(isSmokeActionName('Apply to All')).toBe(false);
    expect(isSmokeActionName('Apply Rotations')).toBe(true);
  });
});
