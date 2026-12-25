import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import QRCode from 'qrcode';
import { download, file, upload } from './helpers';

const blankPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWkY+wAAAABJRU5ErkJggg==', 'base64');
const radio = (page: Page, label: string) => page.locator('.n-radio').filter({ hasText: label }).click();

test('crc-calculator shows every checksum of a file or text in every encoding', async ({ page }) => {
  // Reference check values for "123456789".
  const checks: Record<string, string> = {
    CRC1: 'dd',
    CRC8: 'f4',
    CRC81WIRE: 'a1',
    CRC8DVBS2: 'bc',
    CRC16: 'bb3d',
    CRC16CCITT: '29b1',
    CRC16MODBUS: '4b37',
    CRC16KERMIT: '2189',
    CRC16XMODEM: '31c3',
    CRC24: '21cf02',
    CRC32: 'cbf43926',
    CRC32MPEG: '0376e6e7',
    CRCJAM: '340bc6d9',
  };
  const shows = async (encode: (hex: string) => string) => {
    for (const [name, hex] of Object.entries(checks)) {
      const row = page.locator('.n-input-group').filter({ has: page.getByText(name, { exact: true }) });
      await expect(row.locator('input'), name).toHaveValue(encode(hex));
    }
  };
  await page.goto('/crc-calculator');
  await upload(page, file('digits.txt', '123456789', 'text/plain'));
  await expect(page.getByText('CRC of digits.txt')).toBeVisible();
  for (const [option, encode] of [
    ['Binary (base 2)', (hex: string) => [...Buffer.from(hex, 'hex')].map(byte => byte.toString(2).padStart(8, '0')).join('')],
    ['Base64 (base 64)', (hex: string) => Buffer.from(hex, 'hex').toString('base64')],
    ['Base64url (base 64 with url safe chars)', (hex: string) => Buffer.from(hex, 'hex').toString('base64url')],
    ['Hexadecimal (base 16)', (hex: string) => hex],
  ] as const) {
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown').getByText(option, { exact: true }).click();
    await shows(encode);
  }
  await upload(page, file('other.txt', 'abc', 'text/plain'));
  await expect(page.getByText('CRC of other.txt')).toBeVisible();
  await page.getByLabel('Your text to CRC:').fill('123456789');
  await expect(page.getByText('CRC of text')).toBeVisible();
  await shows(hex => hex);
});

test('charset-detector names the encoding, decodes with it and reports an empty file', async ({ page }) => {
  const decoded = page.locator('[data-test-id="area-content"]');
  const decode = async (encoding: string) => {
    await page.getByRole('row').filter({ has: page.getByRole('cell', { name: encoding, exact: true }) }).getByRole('button', { name: 'Decode' }).click();
  };
  await page.goto('/charset-detector');
  const words = 'Olá, ação e coração';
  await upload(page, file('utf8.txt', `\uFEFF${words}`, 'text/plain'));
  await decode('UTF-8');
  await expect(decoded).toHaveText(words);
  await upload(page, file('utf16.txt', Buffer.from(`\uFEFF${words}`, 'utf16le'), 'text/plain'));
  await decode('UTF-16LE');
  await expect(decoded).toHaveText(words);
  await radio(page, 'Content');
  await page.getByLabel('File Content').fill('plain ascii words');
  await decode('ISO-8859-1');
  await expect(decoded).toHaveText('plain ascii words');
  await radio(page, 'File');
  await upload(page, file('empty.txt', '', 'text/plain'));
  await expect(page.locator('.c-alert')).toContainText('The file is empty');
});

test('base64-file-converter converts both ways, previews and refuses bad base64', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/base64-file-converter');
  const input = page.locator('textarea:not([readonly])');
  const save = page.getByRole('button', { name: 'Download file' });
  await page.getByLabel('File Name').fill('lane-e');
  await page.getByLabel('Extension', { exact: true }).fill('txt');
  await input.fill('aGVsbG8=');
  const text = await download(page, () => save.click());
  expect([text.name, text.bytes.toString('utf8')]).toEqual(['lane-e.txt', 'hello']);

  await input.fill(`data:image/png;base64,${blankPng.toString('base64')}`);
  await expect(page.getByLabel('Extension', { exact: true })).toHaveValue('png');
  const image = await download(page, () => save.click());
  expect(image.name).toBe('lane-e.png');
  expect(image.bytes).toEqual(blankPng);
  await page.getByRole('button', { name: 'Preview image' }).click();
  await expect.poll(() => page.locator('#previewContainer img').evaluate((node: HTMLImageElement) => node.naturalWidth)).toBe(1);

  await input.fill('not base64 !!!');
  await expect(page.getByText('Invalid base 64 string')).toBeVisible();
  await expect(save).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Preview image' })).toBeDisabled();

  await upload(page, file('hello.txt', 'hello', 'text/plain'));
  const output = page.locator('textarea[readonly]');
  await expect(output).toHaveValue('data:text/plain;base64,aGVsbG8=');
  await page.getByRole('checkbox', { name: 'Include data: URI prefix' }).click();
  await expect(output).toHaveValue('aGVsbG8=');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('aGVsbG8=');
});

test('qr-code-decoder reads each kind of payload and reports an image without a code', async ({ page }) => {
  await page.goto('/qr-code-decoder');
  const areas = page.locator('[data-test-id="area-content"]');
  for (const [content, fields] of [
    ['https://example.test/lane-e', ['"https://example.test/lane-e"']],
    ['TEL:+15550100', ['"+15550100"']],
    ['WIFI:T:WPA;S:lane-e;P:secret;H:true;', ['"authentication": "WPA"', '"name": "lane-e"', '"password": "secret"', '"hidden": "true"']],
    ['mailto:a@example.test?subject=Hi&body=There', ['"to": "a@example.test"', '"subject": "Hi"', '"body": "There"']],
    ['otpauth://totp/Virki:ann?secret=JBSWY3DP&issuer=Virki', ['"type": "totp"', '"account": "ann"', '"secret": "JBSWY3DP"']],
    ['just some words', ['"just some words"']],
  ] as const) {
    await upload(page, file('code.png', await QRCode.toBuffer(content, { width: 400 }), 'image/png'));
    await expect(areas.first()).toHaveText(content);
    for (const field of fields) {
      await expect(areas.nth(1)).toContainText(field);
    }
  }
  await upload(page, file('blank.png', blankPng, 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('No QR code could be read');
  await expect(areas).toHaveCount(0);
});

test('svg-previewer draws the file without running its scripts and rejects non-SVG', async ({ page }) => {
  await page.goto('/svg-previewer');
  await upload(page, file('shape.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20" onload="window.pwned=1"><script>window.pwned=2</script><rect id="lane-e" width="40" height="20" fill="#ff0000"/><image href="x" onerror="window.pwned=3"/></svg>', 'image/svg+xml'));
  const preview = page.frameLocator('iframe[title="SVG Preview"]');
  const shape = preview.locator('rect#lane-e');
  await expect(shape).toHaveAttribute('fill', '#ff0000');
  expect(await shape.boundingBox()).toMatchObject({ width: 40, height: 20 });
  expect(await page.evaluate(() => (window as unknown as { pwned?: number }).pwned)).toBeUndefined();
  await page.locator('textarea').first().fill('<svg width="10" height="10"><circle id="typed" r="5"/></svg>');
  await expect(preview.locator('circle#typed')).toHaveAttribute('r', '5');
  await upload(page, file('bad.svg', 'just words', 'image/svg+xml'));
  await expect(page.getByRole('alert')).toContainText('not a valid SVG');
});

test('svg-previewer keeps <use> and keeps the file styles and links away from the portal', async ({ page }) => {
  const outside: string[] = [];
  // Only a request that the content policy lets through reaches the route.
  await page.route(/outside\.invalid/, (route) => {
    outside.push(route.request().url());
    return route.abort();
  });
  await page.goto('/svg-previewer');
  await upload(page, file('sprite.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><style>textarea{display:none}</style><defs><rect id="shape" width="30" height="10"/></defs><use id="copy" href="#shape"/><image href="https://outside.invalid/a.png" width="5" height="5"/></svg>', 'image/svg+xml'));
  const copy = page.frameLocator('iframe[title="SVG Preview"]').locator('use#copy');
  await expect.poll(async () => (await copy.boundingBox())?.width).toBe(30);
  await expect(page.locator('textarea').first()).toBeVisible();
  expect(outside).toEqual([]);
});

test('image-to-css writes usable CSS of every type from a file or SVG text', async ({ page }) => {
  await page.goto('/image-to-css');
  const css = page.locator('[data-test-id="area-content"]');
  const url = `url("data:image/png;base64,${blankPng.toString('base64')}")`;
  await upload(page, file('dot.png', blankPng, 'image/png'));
  for (const [option, expected] of [
    ['Border', `border-image-source: ${url};`],
    ['ListItem Bullet', `li {\n  list-style-image: ${url};\n}\nli::marker {\n  font-size: 1.5em;\n}`],
    ['CSS Data Url', url],
    ['Background', `background-image: ${url};`],
  ] as const) {
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown').getByText(option, { exact: true }).click();
    await expect(css).toHaveText(expected, { useInnerText: true });
  }
  await upload(page, file('notes.txt', 'words', 'text/plain'));
  await expect(page.getByRole('alert')).toContainText('The file must be an image');
  await expect(css).toHaveCount(0);

  await radio(page, 'Content');
  await page.getByLabel('SVG Content').fill('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>');
  await expect(css).toContainText('background-image: url("data:image/svg+xml,');
  const rule = (await css.textContent())!;
  expect(await page.evaluate(text => CSS.supports('background-image', text.slice('background-image: '.length, -1)), rule)).toBe(true);
});

test('image-color-inverter inverts every pixel and refuses non-images', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/image-color-inverter');
  const red = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff2000';
    context.fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  await upload(page, file('red.png', Buffer.from(red, 'base64'), 'image/png'));
  const result = await download(page, () => page.getByRole('button', { name: 'Download PNG' }).click());
  expect(result.name).toBe('inverted-image.png');
  const pixels = await page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const context = new OffscreenCanvas(2, 2).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    return { size: [bitmap.width, bitmap.height], data: Array.from(context.getImageData(0, 0, 2, 2).data) };
  }, result.bytes.toString('base64'));
  expect(pixels).toEqual({ size: [2, 2], data: Array.from({ length: 4 }).flatMap(() => [0, 223, 255, 255]) });
  await page.getByRole('button', { name: 'Copy Base64' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`data:image/png;base64,${result.bytes.toString('base64')}`);

  await page.getByRole('button', { name: 'Clear & Upload New' }).click();
  await upload(page, file('broken.png', 'not a picture', 'image/png'));
  await expect(page.locator('.n-alert')).toContainText('Failed to load image');
});

test('ico-converter turns a PNG into a five-size ICO and back, and reports junk', async ({ page }) => {
  await page.goto('/ico-converter');
  const source = await QRCode.toBuffer('lane-e', { width: 300 });
  const icon = await download(page, () => upload(page, file('logo.png', source, 'image/png')));
  expect(icon.name).toBe('logo.png.ico');
  expect([icon.bytes.readUInt16LE(2), icon.bytes.readUInt16LE(4)]).toEqual([1, 5]);
  expect([0, 1, 2, 3, 4].map(index => icon.bytes[6 + index * 16] || 256)).toEqual([16, 32, 64, 128, 256]);

  const png = await download(page, () => upload(page, file('logo.ico', icon.bytes, 'image/x-icon')));
  expect(png.name).toBe('logo.ico.png');
  expect(png.bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  expect([png.bytes.readUInt32BE(16), png.bytes.readUInt32BE(20)]).toEqual([256, 256]);

  await upload(page, file('junk.png', 'not a picture', 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('junk.png');
});

const calendar = (uid: string, summary: string) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:lane-e', 'BEGIN:VEVENT', `UID:${uid}`, `SUMMARY:${summary}`, 'DTSTART:20260101T100000Z', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');

test('ical-parser shows the parsed calendar from a file or text and reports bad input', async ({ page }) => {
  await page.goto('/ical-parser');
  const output = page.locator('[data-test-id="area-content"]');
  await upload(page, file('one.ics', calendar('u1', 'Standup'), 'text/calendar'));
  await expect(output).toContainText('Standup');
  const [name, , components] = JSON.parse((await output.textContent())!);
  expect(name).toBe('vcalendar');
  expect(components[0][0]).toBe('vevent');
  expect(components[0][1]).toContainEqual(['summary', {}, 'text', 'Standup']);
  expect(components[0][1]).toContainEqual(['dtstart', {}, 'date-time', '2026-01-01T10:00:00Z']);
  await radio(page, 'Content');
  await page.getByLabel('iCal Content').fill(calendar('u2', 'Retro'));
  await expect(output).toContainText('Retro');
  await page.getByLabel('iCal Content').fill('BEGIN:VCALENDAR\nbroken');
  await expect(output).toContainText('"error"');
});

test('ical-merger merges files with the chosen title, description and new ids', async ({ page }) => {
  await page.goto('/ical-merger');
  await upload(page, [
    file('a.ics', calendar('u1', 'Standup'), 'text/calendar'),
    file('b.ics', calendar('u2', 'Retro'), 'text/calendar'),
    file('c.ics', calendar('u3', 'Dropped'), 'text/calendar'),
  ]);
  await page.locator('li').filter({ hasText: 'c.ics' }).getByRole('button', { name: 'Delete' }).click();
  await page.getByPlaceholder('Please input merge calendar title...').fill('Team');
  await page.getByPlaceholder('Please input merged calendar description...').fill('Both');
  const merge = page.getByRole('button', { name: 'Merge iCal files' });
  const merged = async () => {
    await merge.click();
    const result = await download(page, () => page.getByRole('button', { name: 'Download merged iCal' }).click());
    expect(result.name).toBe('merge.ics');
    return result.bytes.toString('utf8');
  };
  const kept = await merged();
  for (const line of ['X-WR-CALNAME:Team', 'X-WR-CALDESC:Both', 'UID:u1', 'UID:u2', 'SUMMARY:Standup', 'SUMMARY:Retro']) {
    expect(kept).toContain(line);
  }
  expect(kept).not.toContain('Dropped');
  expect(kept.match(/BEGIN:VEVENT/g)).toHaveLength(2);

  await page.getByRole('checkbox', { name: 'Regenerate UIDs' }).click();
  const renewed = await merged();
  expect(renewed).not.toMatch(/UID:u[12]/);
  expect(renewed.match(/^UID:[\da-f-]{36}/gm)).toHaveLength(2);

  await upload(page, file('bad.ics', 'nonsense', 'text/calendar'));
  await merge.click();
  await expect(page.locator('.c-alert')).toContainText('Failed to merge');
});
