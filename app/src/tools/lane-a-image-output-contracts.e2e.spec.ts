import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ImageMagick, MagickFormat, initializeImageMagick } from '@imagemagick/magick-wasm';
import Vips from 'wasm-vips';

type MagickTarget = { label: string; format: MagickFormat; exact: boolean };
const magickTargets: Record<string, MagickTarget> = {
  png: { label: 'PNG', format: MagickFormat.Png, exact: true },
  jpg: { label: 'JPG', format: MagickFormat.Jpeg, exact: false },
  webp: { label: 'WebP', format: MagickFormat.WebP, exact: false },
  tiff: { label: 'TIFF', format: MagickFormat.Tiff, exact: true },
  bmp: { label: 'BMP', format: MagickFormat.Bmp, exact: true },
  gif: { label: 'GIF', format: MagickFormat.Gif, exact: true },
  tga: { label: 'TGA', format: MagickFormat.Tga, exact: true },
  pcx: { label: 'PCX', format: MagickFormat.Pcx, exact: true },
  psd: { label: 'PSD', format: MagickFormat.Psd, exact: true },
  dds: { label: 'DDS', format: MagickFormat.Dds, exact: false },
};

const wasmPath = new URL('../../node_modules/@imagemagick/magick-wasm/magick.wasm', import.meta.url);
let parserReady: Promise<void> | undefined;
let vipsReady: ReturnType<typeof Vips> | undefined;

async function fixturePng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 4;
    canvas.height = 1;
    const context = canvas.getContext('2d')!;
    const image = new ImageData(4, 1);
    image.data.set([
      255, 0, 0, 255,
      255, 0, 0, 255,
      255, 0, 0, 255,
      0, 0, 255, 255,
    ]);
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function palettePng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const colors: [number, number][] = [
      [0, 10], [16, 9], [32, 8], [48, 7], [64, 6], [80, 6], [96, 6], [112, 6],
      [128, 6], [144, 6], [160, 5], [176, 5], [192, 5], [208, 5], [224, 5], [240, 5],
    ];
    const samples = colors.flatMap(([value, count]) => Array.from({ length: count }, () => value));
    const canvas = document.createElement('canvas');
    canvas.width = samples.length;
    canvas.height = 1;
    const pixels = new ImageData(samples.length, 1);
    samples.forEach((value, index) => pixels.data.set([value, value, value, 255], index * 4));
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function histogramPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 5;
    canvas.height = 1;
    const pixels = new ImageData(5, 1);
    pixels.data.set([
      255, 0, 0, 255,
      255, 0, 0, 255,
      255, 0, 0, 255,
      0, 0, 255, 255,
      0, 255, 0, 0,
    ]);
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function blockPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 32, 32);
    context.fillStyle = '#00ff00';
    context.fillRect(32, 0, 32, 32);
    context.fillStyle = '#0000ff';
    context.fillRect(0, 32, 32, 32);
    context.fillStyle = '#ffffff';
    context.fillRect(32, 32, 32, 32);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function noisyPng(page: Page): Promise<{ bytes: Buffer; pixels: number[] }> {
  const pixels = new Uint8ClampedArray(64 * 64 * 4);
  let state = 0x12345678;
  for (let i = 0; i < pixels.length; i += 4) {
    for (let channel = 0; channel < 3; channel++) {
      state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
      pixels[i + channel] = state >>> 24;
    }
    pixels[i + 3] = 255;
  }
  const dataUrl = await page.evaluate((data) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), 64, 64), 0, 0);
    return canvas.toDataURL('image/png');
  }, [...pixels]);
  return { bytes: Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'), pixels: [...pixels] };
}

async function readPng(bytes: Buffer) {
  parserReady ??= readFile(wasmPath).then((wasm) => initializeImageMagick(new Uint8Array(wasm)));
  await parserReady;
  return ImageMagick.read(new Uint8Array(bytes), MagickFormat.Png, (image) => ({
    width: image.width,
    height: image.height,
    pixels: Array.from(image.getPixels((pixels) => pixels.toByteArray(0, 0, image.width, image.height, 'RGBA')!)),
  }));
}

async function readMagick(bytes: Buffer, format: MagickFormat) {
  parserReady ??= readFile(wasmPath).then((wasm) => initializeImageMagick(new Uint8Array(wasm)));
  await parserReady;
  return ImageMagick.read(new Uint8Array(bytes), format, (image) => ({
    width: image.width,
    height: image.height,
    pixels: Array.from(image.getPixels((p) => p.toByteArray(0, 0, image.width, image.height, 'RGBA')!)),
  }));
}

async function readVips(bytes: Buffer) {
  vipsReady ??= Vips();
  const vips = await vipsReady;
  const image = vips.Image.newFromBuffer(new Uint8Array(bytes));
  const left = Math.floor(image.width / 4);
  const right = Math.floor(image.width * 3 / 4);
  const top = Math.floor(image.height / 4);
  const bottom = Math.floor(image.height * 3 / 4);
  const pixels = [[left, top], [right, top], [left, bottom], [right, bottom]].flatMap(([x, y]) => {
    const pixel = Array.from(image.getpoint(x, y));
    return pixel.length === 3 ? [...pixel, 255] : pixel;
  });
  const result = { width: image.width, height: image.height, pixels };
  image.delete();
  return result;
}

function expectSamples(actual: number[], expected: number[][], tolerance: number) {
  expect(actual).toHaveLength(expected.length * 4);
  expected.forEach((pixel, index) => {
    for (let channel = 0; channel < 3; channel++) {
      expect(Math.abs(actual[index * 4 + channel] - pixel[channel])).toBeLessThanOrEqual(tolerance);
    }
    expect(actual[index * 4 + 3]).toBe(255);
  });
}

async function download(page: Page, testInfo: TestInfo, filename: string): Promise<Buffer> {
  await expect(page.locator('[data-test="download-one"]')).toBeVisible();
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-test="download-one"]').click(),
  ]);
  const path = testInfo.outputPath(filename);
  await file.saveAs(path);
  return readFile(path);
}

function pixelAt(image: { width: number; pixels: number[] }, x: number, y: number): number[] {
  const start = (y * image.width + x) * 4;
  return image.pixels.slice(start, start + 4);
}

async function setRange(page: Page, label: string, value: number, min: number) {
  const slider = page.getByRole('slider', { name: label });
  await slider.press('Home');
  for (let current = min; current < value; current += 5) {
    await slider.press('ArrowRight');
  }
}

test.describe('Lane A native image tools: parsed text and image outputs', () => {
  const formats = [
    { label: 'Hexadecimal', expected: '#ff0000  75%\n#0000ff  25%' },
    { label: 'RGB (red, green and blue)', expected: 'rgb(255, 0, 0)  75%\nrgb(0, 0, 255)  25%' },
    { label: 'HSL (hue, color strength and brightness)', expected: 'hsl(0, 100%, 50%)  75%\nhsl(240, 100%, 50%)  25%' },
  ] as const;

  for (const format of formats) {
    test(`color-palette parses its ${format.label} text format`, async ({ page }, testInfo) => {
      await page.goto('/color-palette');
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: 'lane-a-colors.png',
        mimeType: 'image/png',
        buffer: await fixturePng(page),
      });
      await page.getByRole('radiogroup', { name: 'Code format' }).getByRole('radio', { name: format.label, exact: true }).click();
      const text = page.locator('[data-test="result-text"] textarea');
      await expect(text).toHaveValue(format.expected);
      const image = await readPng(await download(page, testInfo, 'lane-a-palette.png'));
      expect([image.width, image.height]).toEqual([192, 96]);
      expect(image.pixels.slice(0, 4)).toEqual([255, 0, 0, 255]);
      expect(image.pixels.slice(-4)).toEqual([0, 0, 255, 255]);
    });
  }

  for (const count of [2, 6, 16] as const) {
    test(`color-palette creates the selected ${count} known swatches`, async ({ page }, testInfo) => {
      await page.goto('/color-palette');
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: 'lane-a-palette-colors.png',
        mimeType: 'image/png',
        buffer: await palettePng(page),
      });
      if (count === 2) {
        await page.getByRole('slider', { name: 'How many colors' }).press('Home');
      }
      if (count === 16) {
        await page.getByRole('slider', { name: 'How many colors' }).press('End');
      }
      const text = page.locator('[data-test="result-text"] textarea');
      await expect(text).not.toHaveValue('');
      const value = await text.inputValue();
      const expected = {
        2: ['#313131  58%', '#b6b6b6  42%'],
        6: ['#979797  22%', '#d8d8d8  20%', '#080808  19%', '#272727  15%', '#484848  12%', '#686868  12%'],
        16: [
          '#000000  10%', '#101010  9%', '#202020  8%', '#303030  7%', '#404040  6%', '#505050  6%',
          '#606060  6%', '#707070  6%', '#808080  6%', '#909090  6%', '#a0a0a0  5%', '#b0b0b0  5%',
          '#c0c0c0  5%', '#d0d0d0  5%', '#e0e0e0  5%', '#f0f0f0  5%',
        ],
      }[count];
      expect(value.split('\n')).toEqual(expected);
      const image = await readPng(await download(page, testInfo, `lane-a-palette-${count}.png`));
      expect([image.width, image.height]).toEqual([count * 96, 96]);
      const swatches = expected.map((line) => {
        const match = line.match(/^#([0-9a-f]{6})/);
        return match![1].match(/../g)!.map((channel) => Number.parseInt(channel, 16));
      });
      swatches.forEach((color, index) => {
        expect(pixelAt(image, index * 96 + 48, 48)).toEqual([...color, 255]);
      });
    });
  }

  test('color-palette explains an image it cannot read', async ({ page }) => {
    await page.goto('/color-palette');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-a-broken.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not a PNG'),
    });
    await expect(page.getByText('this file did not open as an image.')).toBeVisible();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const mode of [
    { value: 'rgb', label: 'Red, green and blue' },
    { value: 'luminance', label: 'Brightness' },
  ] as const) {
    test(`image-histogram reports known pixel statistics in ${mode.value} mode`, async ({ page }, testInfo) => {
      await page.goto('/image-histogram');
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: 'lane-a-histogram.png',
        mimeType: 'image/png',
        buffer: await histogramPng(page),
      });
      await page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { name: mode.label, exact: true }).click();
      const expected = [
        'pixels: 4',
        'red: min 0, max 255, mean 191.3, median 255',
        'green: min 0, max 0, mean 0, median 0',
        'blue: min 0, max 255, mean 63.8, median 0',
        'luminance: min 18, max 54, mean 45, median 54',
      ].join('\n');
      const text = page.locator('[data-test="result-text"] textarea');
      await expect(text).toHaveValue(expected);
      const image = await readPng(await download(page, testInfo, `lane-a-histogram-${mode.value}.png`));
      expect([image.width, image.height]).toEqual([512, 256]);
      const expectedBars: [number, number, number[]][] = mode.value === 'rgb'
        ? [[510, 255, [177, 66, 70, 255]], [0, 255, [66, 90, 181, 255]]]
        : [[108, 255, [162, 162, 166, 255]], [36, 255, [162, 162, 166, 255]]];
      for (const [x, y, color] of expectedBars) {
        expect(pixelAt(image, x, y)).toEqual(color);
      }
      expect(pixelAt(image, 200, 255)).toEqual([24, 24, 28, 255]);
    });
  }

  test('image-histogram explains an image it cannot read', async ({ page }) => {
    await page.goto('/image-histogram');
    await page.locator('[data-test="file-input"]').setInputFiles({
      name: 'lane-a-broken.png',
      mimeType: 'image/png',
      buffer: Buffer.from('not a PNG'),
    });
    await expect(page.getByText('this file did not open as an image.')).toBeVisible();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const [tool, message] of [
    ['magick-converter', 'Virki could not open this image. It may be damaged, or in a format that is not supported.'],
    ['vips-converter', 'Virki could not open this image. It may be damaged or in a format this tool cannot read.'],
    ['optimize-for-web', 'this file did not open as an image.'],
  ] as const) {
    test(`${tool} explains an image it cannot read`, async ({ page }) => {
      await page.goto(`/${tool}`);
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: 'lane-a-broken.png',
        mimeType: 'image/png',
        buffer: Buffer.from('not a PNG'),
      });
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      await expect(page.getByText(message)).toBeVisible();
      await expect(page.locator('[data-test="run-alert"]')).toContainText(message);
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    });
  }

  for (const [format, target] of Object.entries(magickTargets)) {
    test(`magick-converter parses the known pixels in ${format.toUpperCase()} output`, async ({ page }, testInfo) => {
      await page.goto('/magick-converter');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-blocks.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('radiogroup', { name: 'Output format' }).getByRole('radio', { name: target.label, exact: true }).click();
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const parsed = await readMagick(await download(page, testInfo, `lane-a-blocks.${format}`), target.format);
      expect([parsed.width, parsed.height]).toEqual([64, 64]);
      expectSamples(parsed.pixels, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], target.exact ? 0 : 35);
    });
  }

  for (const [format, label, exact] of [
    ['png', 'PNG', true], ['jpg', 'JPG', false], ['webp', 'WebP', false], ['avif', 'AVIF', false],
    ['jxl', 'JPEG XL', false], ['tiff', 'TIFF', true], ['gif', 'GIF', true],
  ] as const) {
    test(`vips-converter parses the known pixels in ${format.toUpperCase()} output`, async ({ page }, testInfo) => {
      await page.goto('/vips-converter');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-blocks.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('radiogroup', { name: 'Output format' }).getByRole('radio', { name: label, exact: true }).click();
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const parsed = await readVips(await download(page, testInfo, `lane-a-blocks.${format}`));
      expect([parsed.width, parsed.height]).toEqual([64, 64]);
      expectSamples(parsed.pixels, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], exact ? 0 : 35);
    });
  }

  for (const [tool, label, formats] of [
    ['magick-converter', 'Quality (JPG and WebP)', ['JPG', 'WebP']],
    ['vips-converter', 'Quality (JPG, WebP, AVIF, JPEG XL)', ['JPG', 'WebP', 'AVIF', 'JPEG XL']],
  ] as const) {
    for (const format of formats) {
      test(`${tool} quality changes parsed ${format} output at min/default/max`, async ({ page }, testInfo) => {
        const input = await noisyPng(page);
        const extension = { JPG: 'jpg', WebP: 'webp', AVIF: 'avif', 'JPEG XL': 'jxl' }[format];
        const outputFormat = format === 'JPG' ? MagickFormat.Jpeg : MagickFormat.WebP;
        const qualities = [10, 90, 100];
        const outputs: { width: number; height: number; pixels: number[] }[] = [];
        for (const [index, quality] of qualities.entries()) {
          await page.goto(`/${tool}`);
          await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noise.png', mimeType: 'image/png', buffer: input.bytes });
          await page.getByRole('radiogroup', { name: 'Output format' }).getByRole('radio', { name: format, exact: true }).click();
          await setRange(page, label, quality, 10);
          await expect(page.locator('[data-test="run"]')).toBeEnabled();
          await page.locator('[data-test="run"]').click();
          const bytes = await download(page, testInfo, `lane-a-noise-${format}-${index}.${extension}`);
          outputs.push(tool === 'magick-converter' ? await readMagick(bytes, outputFormat) : await readVips(bytes));
        }
        const low = outputs[0]!;
        const standard = outputs[1]!;
        const high = outputs[2]!;
        const error = (pixels: number[]) => input.pixels.reduce((sum, value, i) => i % 4 === 3 ? sum : sum + Math.abs(pixels[i] - value), 0) / (64 * 64 * 3);

        expect([low.width, low.height, high.width, high.height]).toEqual([64, 64, 64, 64]);
        expect(error(standard.pixels)).toBeLessThan(error(low.pixels));
        expect(error(high.pixels)).toBeLessThan(error(standard.pixels));
      });
    }
  }

  for (const [format, label] of [['webp', 'WebP'], ['jpeg', 'JPEG'], ['avif', 'AVIF']] as const) {
    test(`optimize-for-web parses ${label} output at each selected size bound`, async ({ page }, testInfo) => {
      const input = await blockPng(page);
      for (const [width, height, expected] of [[32, 0, 32], [0, 16, 16], [0, 0, 64], [1920, 0, 64], [20000, 0, 64], [0, 20000, 64]] as const) {
        await page.goto('/optimize-for-web');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-blocks.png', mimeType: 'image/png', buffer: input });
        await page.getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: label, exact: true }).click();
        await page.getByRole('spinbutton', { name: 'Largest width' }).fill(String(width));
        await page.getByRole('spinbutton', { name: 'Largest height' }).fill(String(height));
        await expect(page.locator('[data-test="run"]')).toBeEnabled();
        await page.locator('[data-test="run"]').click();
        const parsed = await readVips(await download(page, testInfo, `lane-a-optimized-${format}-${width}x${height}.img`));
        expect([parsed.width, parsed.height]).toEqual([expected, expected]);
        expectSamples(parsed.pixels, [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], format === 'jpeg' ? 35 : 10);
      }
    });

    test(`optimize-for-web quality changes parsed ${label} output at min/default/max`, async ({ page }, testInfo) => {
      const input = await noisyPng(page);
      const sampleIndices = [[16, 16], [48, 16], [16, 48], [48, 48]].flatMap(([x, y]) => (y * 64 + x) * 4);
      const wanted = sampleIndices.flatMap((index) => input.pixels.slice(index, index + 3));
      const outputAt = async (quality: number, name: string) => {
        await page.goto('/optimize-for-web');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noise.png', mimeType: 'image/png', buffer: input.bytes });
        await page.getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: label, exact: true }).click();
        await page.getByRole('spinbutton', { name: 'Largest width' }).fill('0');
        await page.getByRole('spinbutton', { name: 'Largest height' }).fill('0');
        await setRange(page, 'Quality', quality, 10);
        await expect(page.locator('[data-test="run"]')).toBeEnabled();
        await page.locator('[data-test="run"]').click();
        return readVips(await download(page, testInfo, name));
      };
      const low = await outputAt(10, `lane-a-optimized-low-${format}.img`);
      const standard = await outputAt(80, `lane-a-optimized-standard-${format}.img`);
      const high = await outputAt(100, `lane-a-optimized-high-${format}.img`);
      const error = (pixels: number[]) => wanted.reduce((sum, value, index) => sum + Math.abs(pixels[Math.floor(index / 3) * 4 + index % 3] - value), 0) / wanted.length;

      expect([low.width, low.height, high.width, high.height]).toEqual([64, 64, 64, 64]);
      expect(error(standard.pixels)).toBeLessThan(error(low.pixels));
      expect(error(high.pixels)).toBeLessThan(error(standard.pixels));
    });
  }
});
