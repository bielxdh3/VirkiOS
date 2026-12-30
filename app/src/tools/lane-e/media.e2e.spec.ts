import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import { BinaryBitmap, HybridBinarizer, QRCodeReader, RGBLuminanceSource } from '@zxing/library';
import { download, file, upload } from './helpers';

// Encodes a picture drawn in the page: red left half, blue right half, or one solid colour.
async function picture(page: Page, width: number, height: number, left: string, right = left) {
  const url = await page.evaluate(({ width, height, left, right }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d')!;
    context.fillStyle = left;
    context.fillRect(0, 0, width / 2, height);
    context.fillStyle = right;
    context.fillRect(width / 2, 0, width / 2, height);
    return canvas.toDataURL('image/png');
  }, { width, height, left, right });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

// Decodes an image in the page into its size and RGBA pixels.
async function pixels(page: Page, bytes: Buffer, mime = '') {
  return page.evaluate(async ({ base64, mime }) => {
    const image = new Image();
    image.src = `data:${mime || 'image/png'};base64,${base64}`;
    await image.decode();
    const { naturalWidth: width, naturalHeight: height } = image;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
    context.drawImage(image, 0, 0);
    return { width, height, data: Array.from(context.getImageData(0, 0, width, height).data) };
  }, { base64: bytes.toString('base64'), mime });
}

type Pixels = Awaited<ReturnType<typeof pixels>>;
const at = ({ width, data }: Pixels, x: number, y: number) => data.slice((y * width + x) * 4, (y * width + x) * 4 + 3);

function expectRedAndBlue(image: Pixels, label: string) {
  expect([image.width, image.height], label).toEqual([32, 16]);
  for (const [x, expected] of [[4, [255, 0, 0]], [27, [0, 0, 255]]] as const) {
    at(image, x, 8).forEach((value, channel) => expect(Math.abs(value - expected[channel]!), label).toBeLessThan(40));
  }
}

test('image-converter writes every output format with the same picture', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/image-converter');
  const source = await picture(page, 32, 16, '#ff0000', '#0000ff');
  const convert = async (format: string, name: string, bytes: Buffer, mimeType: string) => {
    await page.goto(`/image-converter?fmt=${format}`);
    return download(page, () => upload(page, file(name, bytes, mimeType)));
  };
  const signatures: Record<string, string> = { png: '89504e47', jpg: 'ffd8ff', bmp: '424d', gif: '47494638', ico: '00000100', webp: '52494646' };
  for (const format of ['png', 'jpg', 'bmp', 'gif', 'ico', 'webp', 'tga', 'pvr', 'tif']) {
    const saved = await convert(format, 'halves.png', source, 'image/png');
    expect(saved.name).toBe(`halves.${format}`);
    const signature = signatures[format];
    if (signature) {
      expect(saved.bytes.toString('hex').startsWith(signature), format).toBe(true);
      expectRedAndBlue(await pixels(page, saved.bytes, `image/${format === 'jpg' ? 'jpeg' : format === 'ico' ? 'x-icon' : format}`), format);
    }
    else {
      // The browser cannot show these, so read them back through the converter.
      const back = await convert('png', `halves.${format}`, saved.bytes, 'application/octet-stream');
      expectRedAndBlue(await pixels(page, back.bytes), format);
    }
  }

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"><rect width="8" height="8" fill="#ff0000"/><rect x="8" width="8" height="8" fill="#0000ff"/></svg>';
  // The default SVG scaling is 2.
  const rendered = await convert('png', 'vector.svg', Buffer.from(svg), 'image/svg+xml');
  expectRedAndBlue(await pixels(page, rendered.bytes), 'svg');

  await page.goto('/image-converter?fmt=png');
  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('broken');
});

test('image-converter keeps a JPEG faithful at the default quality and honours a lower one', async ({ page }) => {
  await page.goto('/image-converter');
  const url = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    const context = canvas.getContext('2d')!;
    for (let x = 0; x < 64; x++) {
      for (let y = 0; y < 64; y++) {
        context.fillStyle = `rgb(${x * 4},${y * 4},${(x + y) * 2})`;
        context.fillRect(x, y, 1, 1);
      }
    }
    return canvas.toDataURL('image/png');
  });
  const source = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
  const jpeg = async (query: string) => {
    await page.goto(`/image-converter?fmt=jpg${query}`);
    return (await download(page, () => upload(page, file('ramp.png', source, 'image/png')))).bytes;
  };
  const original = await pixels(page, source);
  const good = await jpeg('');
  const decoded = await pixels(page, good, 'image/jpeg');
  const error = decoded.data.reduce((sum, value, i) => sum + Math.abs(value - original.data[i]!), 0) / decoded.data.length;
  expect(error).toBeLessThan(4);
  expect((await jpeg('&qual=5')).length).toBeLessThan(good.length);
});

test('image-to-ascii-art draws the picture and wraps it for every language', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/image-to-ascii-art');
  const output = page.locator('textarea, pre').last();
  const art = async () => (await output.inputValue().catch(() => output.textContent())) ?? '';
  const shot = async (colour: string) => {
    await upload(page, file(`${colour}.png`, await picture(page, 40, 40, colour), 'image/png'));
  };
  await shot('#000000');
  await expect.poll(async () => (await art()).trim().length).toBeGreaterThan(0);
  const dark = await art();
  await shot('#ffffff');
  await expect.poll(art).not.toBe(dark);
  await shot('#000000');
  await expect.poll(art).toBe(dark);
  const lines = dark.replace(/\n$/, '').split('\n');
  expect(new Set(lines).size).toBe(1);
  const line = lines[0]!;
  // A character no language has to escape.
  expect(line).toMatch(/^[^"'\\{}<>&]+$/);

  // [language, first line of the program, before each line, after each line, last line]
  const languages = [
    ['Bash', '', 'echo "', '"', ''],
    ['PowerShell', '', 'Write-Output "', '"', ''],
    ['C', '#include <stdio.h>\n', 'printf("', '\\n");', ''],
    ['C++', '#include <iostream>\n', 'std::cout << "', '\\n";', ''],
    ['C#', 'using System;\n', 'Console.WriteLine("', '");', ''],
    ['C# (Verbatim)', 'using System;\n', 'Console.WriteLine(@"', '");', ''],
    ['C# (Interpolated)', 'using System;\n', 'Console.WriteLine($"', '");', ''],
    ['C# (Raw)', 'using System;\n', 'Console.WriteLine("""', '""");', ''],
    ['VB.Net', '', 'Console.WriteLine("', '")', ''],
    ['Node.js', '', 'console.log("', '");', ''],
    ['Python', '', 'print("', '")', ''],
    ['HTML', '<pre>\n', '', '', '\n</pre>'],
    ['Rust', '', 'println!("', '");', ''],
    ['Go', 'import "fmt"\n', 'fmt.Println("', '")', ''],
    ['Ruby', '', 'puts "', '"', ''],
    ['PHP', '<?php\n', 'echo "', '\\n";', '\n?>'],
    ['Swift', '', 'print("', '")', ''],
    ['Kotlin', '', 'println("', '")', ''],
    ['SQL', '', 'SELECT \'', '\\n\'', ''],
  ] as const;
  for (const [name, begin, before, after, end] of languages) {
    await page.locator('.c-select-input').first().click();
    await page.locator('.c-select-input input').first().fill(name);
    await page.locator('.c-select-dropdown:visible').getByText(name, { exact: true }).click();
    const expected = begin + dark.split('\n').map(row => before + row + after).join('\n') + end;
    await expect.poll(art, name).toBe(expected);
  }

  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  await expect(page.locator('.c-alert')).toBeVisible();
});

// Reads the QR code in an image and reports its text and error correction level.
async function readQr(page: Page, bytes: Buffer, mime: string) {
  const { width, height, data } = await pixels(page, bytes, mime);
  const grey = new Uint8ClampedArray(width * height);
  for (let i = 0; i < grey.length; i++) {
    grey[i] = (data[i * 4]! + data[i * 4 + 1]! + data[i * 4 + 2]!) / 3;
  }
  const result = new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(new RGBLuminanceSource(grey, width, height))));
  return { width, height, data, text: result.getText(), level: String(result.getResultMetadata().get(3)) };
}

test('qrcode-generator encodes the text with every format, level, colour and shape', async ({ page }) => {
  test.setTimeout(240_000);
  const text = 'https://example.com/lane-e';
  const make = async (query: Record<string, string>, mime = 'image/png') => {
    await page.goto(`/qrcode-generator?${new URLSearchParams({ text, width: '400', out: 'png', level: 'medium', ...query })}`);
    await expect(page.locator('.qrcode img')).toHaveAttribute('src', new RegExp(`^data:${mime.replace('+', '\\+')}`));
    const saved = await download(page, () => page.getByRole('button', { name: /^Download \(/ }).click());
    return { ...saved, read: () => readQr(page, saved.bytes, mime) };
  };
  for (const [format, mime] of [['png', 'image/png'], ['jpeg', 'image/jpeg'], ['webp', 'image/webp'], ['svg', 'image/svg+xml']] as const) {
    const saved = await make({ out: format }, mime);
    expect(saved.name).toBe(`qr-code.${format}`);
    const code = await saved.read();
    expect([code.text, code.width, code.height], format).toEqual([text, 400, 400]);
  }
  for (const [level, letter] of [['low', 'L'], ['medium', 'M'], ['quartile', 'Q'], ['high', 'H']] as const) {
    expect((await (await make({ level })).read()).level, level).toBe(letter);
  }
  const coloured = await (await make({ fg: '#000080ff', bg: '#ffff00ff', margin: '40' })).read();
  expect(coloured.text).toBe(text);
  expect(coloured.data.slice(0, 3)).toEqual([255, 255, 0]);
  expect(coloured.data.some((_, i) => i % 4 === 0 && coloured.data[i] === 0 && coloured.data[i + 1] === 0 && coloured.data[i + 2] === 128)).toBe(true);
  const square = await make({});
  for (const dot of ['dots', 'random-dots', 'rounded', 'vertical-lines', 'horizontal-lines', 'classy', 'classy-rounded', 'extra-rounded']) {
    const styled = await make({ dot });
    expect((await styled.read()).text, dot).toBe(text);
    expect(styled.bytes.equals(square.bytes), dot).toBe(false);
  }
  for (const query of [{ cdt: 'dot' }, { cdt: 'heart' }, { cst: 'dot' }, { cst: 'extra-rounded' }, { cdtc: '#800000ff' }, { cstc: '#800000ff' }, { dotc: '#800000ff' }] as Record<string, string>[]) {
    const styled = await make(query);
    expect((await styled.read()).text, JSON.stringify(query)).toBe(text);
    expect(styled.bytes.equals(square.bytes), JSON.stringify(query)).toBe(false);
  }
  const plain = await make({ level: 'high' });
  await upload(page, file('logo.png', await picture(page, 20, 20, '#00ff00'), 'image/png'));
  await expect.poll(async () => {
    const code = await readQr(page, (await download(page, () => page.getByRole('button', { name: /^Download \(/ }).click())).bytes, 'image/png');
    return [code.text, code.data.slice((200 * 400 + 200) * 4, (200 * 400 + 200) * 4 + 3).join()];
  }).toEqual([text, '0,255,0']);
  expect(plain.name).toBe('qr-code.png');

  // More than any QR code can hold.
  await page.goto('/qrcode-generator');
  await page.locator('textarea').first().fill('a'.repeat(3000));
  await expect(page.locator('.c-alert')).toContainText('too long');
});
