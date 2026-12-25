import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { type Page, expect, test } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import piexif from 'piexifjs';
import { download, file, pdfWithPages, upload } from './helpers';

test('torrent-to-magnet reads a torrent file or magnet text and refuses junk', async ({ page }) => {
  const info = `d6:lengthi3e4:name10:lane-e.txt12:piece lengthi16384e6:pieces20:${'x'.repeat(20)}e`;
  const tracker = 'http://tracker.test/announce';
  const hash = createHash('sha1').update(info).digest('hex');
  await page.goto('/torrent-to-magnet');
  await upload(page, file('lane-e.torrent', `d8:announce${tracker.length}:${tracker}4:info${info}e`, 'application/x-bittorrent'));
  const magnet = page.getByLabel('Magnet URI');
  await expect(magnet).toHaveValue(new RegExp(`^magnet:\\?xt=urn:btih:${hash}`));
  const params = new URLSearchParams((await magnet.inputValue()).slice('magnet:?'.length));
  expect(params.get('dn')).toBe('lane-e.txt');
  expect(params.getAll('tr')).toEqual([tracker]);
  await expect(page.getByLabel('infoHash', { exact: true })).toHaveValue(`"${hash}"`);
  await expect(page.getByLabel('name', { exact: true })).toHaveValue('"lane-e.txt"');

  await page.locator('.n-radio').filter({ hasText: 'Content' }).click();
  const content = page.getByLabel('Torrent/Magnet Content');
  await content.fill(`magnet:?xt=urn:btih:${hash}&dn=pasted`);
  await expect(magnet).toHaveValue(new RegExp(`btih:${hash}.*dn=pasted`));
  await content.fill('not a torrent');
  await expect(page.locator('.c-alert')).toContainText('Invalid torrent content');
  await expect(magnet).toHaveValue('');
});

function pngChunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  let crc = 0xFFFFFFFF;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
    }
  }
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const check = Buffer.alloc(4);
  check.writeUInt32BE((crc ^ 0xFFFFFFFF) >>> 0);
  return Buffer.concat([length, body, check]);
}

const canvasImage = (page: Page, type: string) => page.evaluate((mime) => {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 8;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#ff0000';
  context.fillRect(0, 0, 4, 8);
  return canvas.toDataURL(mime);
}, type);

const pixels = (page: Page, bytes: Buffer) => page.evaluate(async (base64) => {
  const bitmap = await createImageBitmap(await (await fetch(`data:application/octet-stream;base64,${base64}`)).blob());
  const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
}, bytes.toString('base64'));

test('remove-exif strips JPEG and PNG metadata without touching pixels and refuses non-images', async ({ page }) => {
  await page.goto('/remove-exif');
  const jpegUrl = await canvasImage(page, 'image/jpeg');
  const jpeg = Buffer.from(piexif.insert(piexif.dump({ '0th': { [piexif.ImageIFD.Artist]: 'LANE-E-SECRET' } } as unknown as Parameters<typeof piexif.dump>[0]), jpegUrl).split(',')[1], 'base64');
  const png = Buffer.from((await canvasImage(page, 'image/png')).split(',')[1], 'base64');
  // Text chunk goes right after IHDR (8 byte signature + 25 byte chunk).
  const taggedPng = Buffer.concat([png.subarray(0, 33), pngChunk('tEXt', Buffer.from('Author\0LANE-E-SECRET')), png.subarray(33)]);

  for (const [name, mime, source] of [['photo.jpg', 'image/jpeg', jpeg], ['photo.png', 'image/png', taggedPng]] as const) {
    expect(source.includes('LANE-E-SECRET')).toBe(true);
    const result = await download(page, () => upload(page, file(name, source, mime)));
    expect(result.name).toBe(`noexif_${name}`);
    expect(result.bytes.includes('LANE-E-SECRET'), name).toBe(false);
    expect(await pixels(page, result.bytes)).toEqual(await pixels(page, source));
  }

  await upload(page, file('fake.jpg', 'plain text, not a picture', 'image/jpeg'));
  await expect(page.locator('.c-alert')).toContainText('fake.jpg is not a picture');
});

test('file-type names the format from the bytes, not the file name', async ({ page }) => {
  await page.goto('/file-type');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhWkY+wAAAABJRU5ErkJggg==', 'base64');
  for (const [name, bytes, extension, mime] of [
    ['a.bin', png, 'png', 'image/png'],
    ['b.bin', await pdfWithPages('x'), 'pdf', 'application/pdf'],
    ['c.bin', zipSync({ 'a.txt': strToU8('a') }), 'zip', 'application/zip'],
    ['d.bin', Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00\x00;', 'latin1'), 'gif', 'image/gif'],
    ['e.png', strToU8('just some words'), '<unknown>', '<unknown>'],
  ] as const) {
    await upload(page, file(name, bytes));
    await expect(page.getByLabel('File name:')).toHaveValue(name);
    await expect(page.getByLabel('Extension:')).toHaveValue(extension);
    await expect(page.getByLabel('MIME Type:')).toHaveValue(mime);
  }
});

test('file-hasher shows every digest of the file in every encoding', async ({ page }) => {
  const node = (algorithm: string) => createHash(algorithm).update('abc').digest('hex');
  // Published test vectors for "abc" where Node has no implementation.
  const digests: Record<string, string> = {
    ADLER32: '024d0127',
    BLAKE2B: node('blake2b512'),
    BLAKE2S: node('blake2s256'),
    BLAKE3: '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85',
    CRC32: '352441c2',
    KECCAK_224: 'c30411768506ebe1c2871b1ee2e87d38df342317300a9b97a95ec6a8',
    KECCAK_256: '4e03657aea45a94fc7d47ba826c8d667c0d1e6e33a64a036ec44f58fa12d6c45',
    KECCAK_384: 'f7df1165f033337be098e7d288ad6a2f74409d7a60b49c36642218de161b1f99f8c681e4afaf31a34db29fb763e3c28e',
    KECCAK_512: '18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96',
    MD4: 'a448017aaf21d8525fc10ae87aa6729d',
    MD5: node('md5'),
    RIPEMD160: '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc',
    SHA1: node('sha1'),
    SHA224: node('sha224'),
    SHA256: node('sha256'),
    SHA3_224: node('sha3-224'),
    SHA3_256: node('sha3-256'),
    SHA3_384: node('sha3-384'),
    SHA3_512: node('sha3-512'),
    SHA384: node('sha384'),
    SHA512: node('sha512'),
    SM3: '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0',
    WHIRLPOOL: '4e2448a4c6f486bb16b6562c73b4020bf3043e3a731bce721ae1b303d97e6d4c7181eebdb6c57e277d0e34957114cbd6c797fc9d95d8b582d225292076d4eef5',
  };
  await page.goto('/file-hasher');
  await upload(page, file('abc.txt', 'abc', 'text/plain'));
  for (const [option, encode] of [
    ['Hexadecimal (base 16)', (hex: string) => hex],
    ['Binary (base 2)', (hex: string) => [...Buffer.from(hex, 'hex')].map(byte => byte.toString(2).padStart(8, '0')).join('')],
    ['Base64 (base 64)', (hex: string) => Buffer.from(hex, 'hex').toString('base64')],
    ['Base64url (base 64 with url safe chars)', (hex: string) => Buffer.from(hex, 'hex').toString('base64url')],
  ] as const) {
    await page.locator('.c-select-input').click();
    await page.locator('.c-select-dropdown').getByText(option, { exact: true }).click();
    for (const [name, hex] of Object.entries(digests)) {
      const row = page.locator('.n-input-group').filter({ has: page.getByText(name, { exact: true }) });
      await expect(row.locator('input'), `${name} ${option}`).toHaveValue(encode(hex));
    }
  }
});

test('msgpack-to-json decodes a file or hex text and reports truncated data', async ({ page }) => {
  const expected = { a: 1, b: [true, null, 'é'] };
  const hex = '82a16101a16293c3c0a2c3a9';
  const json = async () => {
    const result = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
    return { name: result.name, value: JSON.parse(result.bytes.toString('utf8')) };
  };
  await page.goto('/msgpack-to-json');
  await upload(page, file('data.msgpack', Buffer.from(hex, 'hex')));
  await expect(page.locator('.cm-content')).toContainText('é');
  expect(await json()).toEqual({ name: 'data.msgpack.json', value: expected });

  await page.locator('.n-radio').filter({ hasText: 'Hex Content:' }).click();
  const input = page.getByRole('textbox', { name: 'Hex Content:' });
  await input.fill('cfffffffffffffffff');
  await expect(page.locator('.cm-content')).toContainText('18446744073709551615');
  // Written as an exact JSON number; JSON.parse would round it.
  const big = await download(page, () => page.getByRole('button', { name: 'Download', exact: true }).click());
  expect([big.name, big.bytes.toString('utf8')]).toEqual(['msgpack.json', '18446744073709551615']);
  await input.fill('daffff41');
  await expect(page.locator('.c-alert')).toContainText('Error');
});

test('hex-file-converter converts both ways and refuses bad hex', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/hex-file-converter');
  await page.getByLabel('File Name').fill('lane-e');
  await page.getByLabel('Extension', { exact: true }).fill('bin');
  const input = page.locator('textarea:not([readonly])');
  const save = page.getByRole('button', { name: 'Download file' });
  for (const hex of ['48656c6c6f', '0x48 0x65:6c,6c-6f', '\\x48\\x65\\x6c\\x6c\\x6f']) {
    await input.fill(hex);
    const result = await download(page, () => save.click());
    expect(result.name).toBe('lane-e.bin');
    expect(result.bytes.toString('latin1'), hex).toBe('Hello');
  }
  for (const bad of ['zz', '486', 'hello']) {
    await input.fill(bad);
    await expect(page.locator('.c-alert')).toContainText('Invalid hex');
    await expect(save).toBeDisabled();
  }

  await upload(page, file('three.bin', Uint8Array.from([0, 255, 16])));
  const output = page.locator('textarea[readonly]');
  await expect(output).toHaveValue('00 ff 10');
  await page.getByLabel('Separator').fill(':');
  await page.getByLabel('Prefix').fill('0x');
  await expect(output).toHaveValue('0x00:ff:10');
  await page.getByRole('button', { name: 'Copy', exact: true }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('0x00:ff:10');
});

test('file-splitter splits by every mode and strategy and refuses bad input', async ({ page }) => {
  await page.goto('/file-splitter');
  const pick = (label: string) => page.getByText(label, { exact: true }).click();
  const process = page.getByRole('button', { name: 'Process chunks' });
  const chunks = async (expected: string[], extension: string) => {
    await process.click();
    await expect(page.getByText(`Chunks (${expected.length})`, { exact: true })).toBeVisible();
    const buttons = page.getByRole('button', { name: 'Download', exact: true });
    await expect(buttons).toHaveCount(expected.length);
    for (const [index, content] of expected.entries()) {
      const result = await download(page, () => buttons.nth(index).click());
      expect(result.name).toBe(`chunk-${index + 1}.${extension}`);
      expect(result.bytes.toString('utf8')).toBe(content);
    }
  };
  const count = async (value: number) => {
    await page.locator('.n-input-number input').fill(String(value));
    await page.locator('.n-input-number input').press('Tab');
  };
  await page.getByRole('checkbox', { name: 'Preview chunks?' }).click();

  await upload(page, file('lines.txt', 'a\nb\r\nc\nd\ne', 'text/plain'));
  await pick('Fixed Count:');
  await count(2);
  await chunks(['a\nb', 'c\nd', 'e'], 'txt');
  const names: string[] = [];
  page.on('download', item => names.push(item.suggestedFilename()));
  await page.getByRole('button', { name: 'Download all' }).click();
  await expect.poll(() => names).toEqual(['chunk-1.txt', 'chunk-2.txt', 'chunk-3.txt']);
  await pick('Chunk Count:');
  await chunks(['a\nb\nc', 'd\ne'], 'txt');
  const long = ['x', 'y', 'z'].map(letter => letter.repeat(400));
  await upload(page, file('long.txt', long.join('\n'), 'text/plain'));
  await pick('Max Chunk size (KB):');
  await count(1);
  await chunks([`${long[0]}\n${long[1]}`, long[2]], 'txt');

  await pick('Split by Nodes');
  await upload(page, file('list.json', '[1,2,3,4,5]', 'application/json'));
  await pick('Fixed Count:');
  await count(2);
  await chunks(['[1,2]', '[3,4]', '[5]'], 'json');
  await upload(page, file('map.json', '{"a":1,"b":2,"c":3}', 'application/json'));
  await pick('Chunk Count:');
  await chunks(['{"a":1,"b":2}', '{"c":3}'], 'json');
  await upload(page, file('doc.xml', '<r><i>1</i><i>2</i><i>3</i></r>', 'text/xml'));
  await chunks(['<r><i>1</i><i>2</i></r>', '<r><i>3</i></r>'], 'xml');

  await upload(page, file('bad.json', '{ not json', 'application/json'));
  await process.click();
  await expect(page.locator('.n-alert')).toContainText(/unsupported|invalid/i);
  await expect(page.getByRole('button', { name: 'Download all' })).toHaveCount(0);
});
