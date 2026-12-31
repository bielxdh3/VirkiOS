import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { ImageMagick, MagickFormat, initializeImageMagick } from '@imagemagick/magick-wasm';
import Vips from 'wasm-vips';
import { laneAPortrait } from './lane-a-fixtures';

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

const wasmPath = createRequire(import.meta.url).resolve('@imagemagick/magick-wasm/magick.wasm');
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

async function grayPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const values = [0, 128, 255, 64];
    const canvas = document.createElement('canvas');
    canvas.width = values.length;
    canvas.height = 1;
    const pixels = new ImageData(values.length, 1);
    values.forEach((value, index) => pixels.data.set([value, value, value, 255], index * 4));
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function solidPng(page: Page, color: [number, number, number, number]): Promise<Buffer> {
  return solidRectPng(page, 8, 8, color);
}

async function solidRectPng(page: Page, width: number, height: number, color: [number, number, number, number]): Promise<Buffer> {
  const dataUrl = await page.evaluate((rgba) => {
    const canvas = document.createElement('canvas');
    canvas.width = rgba.width;
    canvas.height = rgba.height;
    const pixels = new ImageData(rgba.width, rgba.height);
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
      pixels.data.set(rgba.color, offset);
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  }, { width, height, color });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function composeFixture(page: Page, baseColor: [number, number, number, number], overlayColor: [number, number, number, number]) {
  await page.goto('/image-compose');
  await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-base.png', mimeType: 'image/png', buffer: await solidPng(page, baseColor) });
  await page.locator('[data-kind="secondFile"] input[type="file"]').setInputFiles({
    name: 'lane-a-overlay.png',
    mimeType: 'image/png',
    buffer: await solidRectPng(page, 2, 2, overlayColor),
  });
  await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
}

async function transparencyPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const colors = [[255, 255, 255, 255], [250, 255, 255, 255], [0, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]];
    const canvas = document.createElement('canvas');
    canvas.width = colors.length;
    canvas.height = 1;
    const pixels = new ImageData(colors.length, 1);
    colors.forEach((color, index) => pixels.data.set(color, index * 4));
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function changeColorPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const colors = [[255, 255, 255, 255], [250, 255, 255, 255], [0, 0, 255, 255], [0, 0, 0, 0]];
    const canvas = document.createElement('canvas');
    canvas.width = colors.length;
    canvas.height = 1;
    const pixels = new ImageData(colors.length, 1);
    colors.forEach((color, index) => pixels.data.set(color, index * 4));
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function gradientPng(page: Page, direction: 'horizontal' | 'vertical'): Promise<Buffer> {
  const dataUrl = await page.evaluate((axis) => {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const pixels = new ImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const value = 255 - Math.round(((axis === 'horizontal' ? x : y) / (size - 1)) * 255);
        pixels.data.set([value, value, value, 255], (y * size + x) * 4);
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  }, direction);
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function seamImage(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 10;
    canvas.height = 4;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#808080';
    context.fillRect(0, 0, 10, 4);
    context.fillStyle = '#ff0000';
    context.fillRect(4, 0, 2, 4);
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

async function alphaBlocksPng(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const pixels = new ImageData(64, 64);
    const colors = [
      [255, 0, 0, 255], [0, 255, 0, 192],
      [0, 0, 255, 128], [255, 255, 255, 64],
    ];
    for (let y = 0; y < 64; y += 1) {
      for (let x = 0; x < 64; x += 1) {
        const color = colors[(y >= 32 ? 2 : 0) + (x >= 32 ? 1 : 0)]!;
        pixels.data.set(color, (y * 64 + x) * 4);
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function compressionFixture(page: Page, type: 'image/png' | 'image/jpeg' | 'image/webp'): Promise<Buffer> {
  const dataUrl = await page.evaluate((mime) => {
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
    return canvas.toDataURL(mime, 0.98);
  }, type);
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function noisyJpeg(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const pixels = new ImageData(size, size);
    let state = 0x73a89f21;
    for (let i = 0; i < pixels.data.length; i += 4) {
      for (let channel = 0; channel < 3; channel += 1) {
        state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
        pixels.data[i + channel] = state >>> 24;
      }
      pixels.data[i + 3] = 255;
    }
    const context = canvas.getContext('2d')!;
    context.putImageData(pixels, 0, 0);
    for (const [x, y, color] of [
      [64, 64, '#ff0000'], [320, 64, '#00ff00'], [64, 320, '#0000ff'], [320, 320, '#ffffff'],
    ] as const) {
      context.fillStyle = color;
      context.fillRect(x, y, 128, 128);
    }
    return canvas.toDataURL('image/jpeg', 1);
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function noiseRemovalFixture(
  page: Page,
  type: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
  edge: [number, number] = [40, 200],
): Promise<Buffer> {
  const dataUrl = await page.evaluate(({ mime, edge }) => {
    const width = 32;
    const height = 16;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pixels = new ImageData(width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = x < 16 ? edge[0] : edge[1];
        pixels.data.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
    pixels.data.set([80, 80, 80, 255], (8 * width + 4) * 4);
    pixels.data.set([140, 100, 60, 255], (8 * width + 10) * 4);
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL(mime, 0.98);
  }, { mime: type, edge });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function sharpenEdgeFixture(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const width = 10;
    const height = 5;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const pixels = new ImageData(width, height);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = x < 5 ? 80 : 160;
        pixels.data.set([value, value, value, 255], (y * width + x) * 4);
      }
    }
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function transparencyFringeFixture(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 5;
    canvas.height = 1;
    const pixels = new ImageData(5, 1);
    pixels.data.set([
      255, 0, 0, 255,
      255, 255, 255, 128,
      255, 255, 255, 10,
      50, 60, 70, 250,
      0, 0, 0, 0,
    ]);
    canvas.getContext('2d')!.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function smartCropFixture(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const width = 200;
    const height = 100;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#787878';
    context.fillRect(0, 0, width, height);
    for (let y = 30; y < 66; y += 1) {
      for (let x = 150; x < 186; x += 1) {
        context.fillStyle = ((x >> 2) + (y >> 2)) % 2 === 0 ? '#e6783c' : '#1428c8';
        context.fillRect(x, y, 1, 1);
      }
    }
    return canvas.toDataURL('image/png');
  });
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function runNoiseRemoval(
  page: Page,
  testInfo: TestInfo,
  filename: string,
  settings: { method?: 'Keep edges' | 'Remove specks'; strength?: 'minimum' | 'maximum'; detail?: 'minimum' | 'maximum'; colorNoise?: 'minimum' | 'maximum'; fixture?: Buffer } = {},
) {
  await page.goto('/noise-removal');
  await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noise.png', mimeType: 'image/png', buffer: settings.fixture ?? await noiseRemovalFixture(page) });
  if (settings.method) {
    await page.getByRole('radiogroup', { name: 'Method' }).getByRole('radio', { name: settings.method, exact: true }).click();
  }
  for (const [key, label] of [['strength', 'Strength'], ['detail', 'Keep details'], ['colorNoise', 'Color speckles']] as const) {
    const edge = settings[key];
    if (edge) {
      await page.getByRole('slider', { name: label }).press(edge === 'minimum' ? 'Home' : 'End');
    }
  }
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
  return readPng(await download(page, testInfo, filename));
}

async function runSharpen(
  page: Page,
  testInfo: TestInfo,
  filename: string,
  settings: { method?: 'Sharpen details' | 'Sharpen edges'; amount?: 'minimum' | 'maximum'; radius?: 'minimum' | 'maximum'; threshold?: 'minimum' | 'maximum'; strength?: 'minimum' | 'maximum'; kernelSize?: 'Fine' | 'Wide' } = {},
) {
  await page.goto('/sharpen-image');
  await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-edge.png', mimeType: 'image/png', buffer: await sharpenEdgeFixture(page) });
  if (settings.method) {
    await page.getByRole('radiogroup', { name: 'Method' }).getByRole('radio', { name: settings.method, exact: true }).click();
  }
  for (const [key, label] of [['amount', 'Amount (%)'], ['radius', 'Radius'], ['threshold', 'Threshold'], ['strength', 'Strength']] as const) {
    const edge = settings[key];
    if (edge) {
      await page.getByRole('slider', { name: label }).press(edge === 'minimum' ? 'Home' : 'End');
    }
  }
  if (settings.kernelSize) {
    await page.getByRole('radiogroup', { name: 'Filter size' }).getByRole('radio', { name: settings.kernelSize, exact: true }).click();
  }
  await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
  return readPng(await download(page, testInfo, filename));
}

async function runTransparencyFixer(page: Page, testInfo: TestInfo, filename: string, setting?: 'minimum' | 'maximum') {
  await page.goto('/transparency-fixer');
  await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-fringe.png', mimeType: 'image/png', buffer: await transparencyFringeFixture(page) });
  if (setting) {
    await page.getByRole('slider', { name: 'How much to clean' }).press(setting === 'minimum' ? 'Home' : 'End');
  }
  await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
  return readPng(await download(page, testInfo, filename));
}

async function runSmartCrop(
  page: Page,
  testInfo: TestInfo,
  filename: string,
  settings: { ratio?: string; customRatio?: [number, number]; outputWidth?: number } = {},
) {
  await page.goto('/smart-crop');
  await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-smart-crop.png', mimeType: 'image/png', buffer: await smartCropFixture(page) });
  if (settings.ratio) {
    await selectOption(page, 'Shape', settings.ratio);
  }
  if (settings.customRatio) {
    await page.locator('.vk-adv-head').click();
    await page.getByRole('spinbutton', { name: 'My shape: width' }).fill(String(settings.customRatio[0]));
    await page.getByRole('spinbutton', { name: 'My shape: height' }).fill(String(settings.customRatio[1]));
  }
  if (settings.outputWidth !== undefined) {
    await page.getByRole('spinbutton', { name: 'Width of the result' }).fill(String(settings.outputWidth));
  }
  await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
  return readPng(await download(page, testInfo, filename));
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

function pngDimensions(bytes: Buffer): [number, number] {
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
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
  const { width, height, bands, format } = image;
  const raw = image.writeToMemory();
  image.delete();
  expect(format).toBe('uchar');
  const pixels = Array.from({ length: width * height }, (_, index) => {
    const start = index * bands;
    return [raw[start]!, raw[start + 1]!, raw[start + 2]!, bands === 4 ? raw[start + 3]! : 255];
  }).flat();
  return { width, height, pixels };
}

function expectSamples(actual: number[], expected: readonly (readonly number[])[], tolerance: number) {
  expect(actual).toHaveLength(expected.length * 4);
  expected.forEach((pixel, index) => {
    for (let channel = 0; channel < 3; channel++) {
      expect(Math.abs(actual[index * 4 + channel] - pixel[channel]), JSON.stringify({ actual, expected })).toBeLessThanOrEqual(tolerance);
    }
    expect(actual[index * 4 + 3]).toBe(255);
  });
}

function expectShrunkSquare(image: { width: number; height: number }, bytes: Buffer, limitMB: number) {
  expect(image.height).toBe(image.width);
  expect(image.width).toBeGreaterThanOrEqual(256);
  expect(image.width).toBeLessThanOrEqual(512);
  expect(bytes.length).toBeLessThanOrEqual(limitMB * 1024 * 1024);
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

function samplePixels(image: { width: number; pixels: number[] }, points: [number, number][]): number[] {
  return points.flatMap(([x, y]) => pixelAt(image, x, y));
}

const quadrantPoints: [number, number][] = [[16, 16], [48, 16], [16, 48], [48, 48]];

async function setRange(page: Page, label: string, value: number, min: number) {
  const slider = page.getByRole('slider', { name: label });
  await slider.press('Home');
  for (let current = min; current < value; current += 5) {
    await slider.press('ArrowRight');
  }
}

async function selectOption(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click();
  await page.getByRole('option', { name: option, exact: true }).click();
  await expect(page.locator('.vk-field', { has: page.getByRole('combobox', { name: label }) })).toContainText(option);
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
    // The same words are on screen and in the screen reader alert.
      await expect(page.getByText('this file did not open as an image.').first()).toBeVisible();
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
        // Colours add up: red and blue share level 255, and higher up only red (the taller bar) is left.
        ? [[510, 255, [219, 132, 223, 255]], [510, 155, [177, 66, 70, 255]], [0, 255, [255, 255, 255, 255]]]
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
    // The same words are on screen and in the screen reader alert.
      await expect(page.getByText('this file did not open as an image.').first()).toBeVisible();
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
      // The same words are on screen and in the screen reader alert.
      await expect(page.getByText(message).first()).toBeVisible();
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
      expectSamples(samplePixels(parsed, quadrantPoints), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], target.exact ? 0 : 35);
    });
  }

  for (const [format, index, extension, tolerance] of [
    ['JPEG XL', 0, 'jxl', 0], ['PNG', 1, 'png', 0], ['JPG', 2, 'jpg', 35],
  ] as const) {
    test(`jxl-converter parses the known pixels in ${format} output`, async ({ page }, testInfo) => {
      let source = await blockPng(page);
      let sourceName = 'lane-a-blocks.png';
      let sourceMime = 'image/png';
      if (format === 'PNG') {
        await page.goto('/jxl-converter');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: sourceName, mimeType: sourceMime, buffer: source });
        await setRange(page, 'Quality', 100, 10);
        await page.locator('[data-test="run"]').click();
        source = await download(page, testInfo, 'lane-a-blocks-source.jxl');
        sourceName = 'lane-a-blocks-source.jxl';
        sourceMime = 'image/jxl';
      }
      await page.goto('/jxl-converter');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: sourceName, mimeType: sourceMime, buffer: source });
      await page.getByRole('radiogroup').getByRole('radio').nth(index).click();
      if (format !== 'PNG') {
        await setRange(page, 'Quality', 100, 10);
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-jxl-blocks.${extension}`);
      const parsed = await readVips(bytes);
      expect([parsed.width, parsed.height]).toEqual([64, 64]);
      expectSamples(samplePixels(parsed, quadrantPoints), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], tolerance);

      if (format === 'JPEG XL') {
        const alphaInput = await alphaBlocksPng(page);
        await page.goto('/jxl-converter');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-alpha.png', mimeType: 'image/png', buffer: alphaInput });
        await page.getByRole('radiogroup').getByRole('radio').nth(0).click();
        await setRange(page, 'Quality', 100, 10);
        await page.locator('[data-test="run"]').click();
        const jxl = await download(page, testInfo, 'lane-a-alpha.jxl');
        expect([...jxl.subarray(0, 2)]).toEqual([0xff, 0x0a]);
        const lossless = await readVips(jxl);
        expect(samplePixels(lossless, quadrantPoints)).toEqual([
          255, 0, 0, 255, 0, 255, 0, 192, 0, 0, 255, 128, 255, 255, 255, 64,
        ]);

        await page.goto('/jxl-converter');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-alpha.jxl', mimeType: 'image/jxl', buffer: jxl });
        await page.getByRole('radiogroup').getByRole('radio').nth(1).click();
        await page.locator('[data-test="run"]').click();
        const png = await readVips(await download(page, testInfo, 'lane-a-alpha-round-trip.png'));
        expect([png.width, png.height]).toEqual([64, 64]);
        expect(samplePixels(png, quadrantPoints)).toEqual([
          255, 0, 0, 255, 0, 255, 0, 192, 0, 0, 255, 128, 255, 255, 255, 64,
        ]);
      }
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
      expectSamples(samplePixels(parsed, quadrantPoints), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], exact ? 0 : 35);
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
        const points = quadrantPoints.map(([x, y]): [number, number] => [x * expected / 64, y * expected / 64]);
        expectSamples(samplePixels(parsed, points), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], format === 'jpeg' ? 35 : 10);
      }
    });

    test(`optimize-for-web quality changes parsed ${label} output at min/default/max`, async ({ page }, testInfo) => {
      const input = await noisyPng(page);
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
      const error = (pixels: number[]) => input.pixels.reduce((sum, value, i) => i % 4 === 3 ? sum : sum + Math.abs(pixels[i]! - value), 0) / (64 * 64 * 3);

      expect([low.width, low.height, high.width, high.height]).toEqual([64, 64, 64, 64]);
      expect(error(standard.pixels)).toBeLessThan(error(low.pixels));
      expect(error(high.pixels)).toBeLessThan(error(standard.pixels));
    });
  }

  for (const rotation of [
    { method: 'Preset', angle: '90', label: '90 degrees', width: 1, height: 4, pixels: [[255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
    { method: 'Preset', angle: '180', label: '180 degrees', width: 4, height: 1, pixels: [[0, 0, 255, 255], [255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255]] },
    { method: 'Preset', angle: '270', label: '270 degrees', width: 1, height: 4, pixels: [[0, 0, 255, 255], [255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255]] },
    { method: 'Custom', angle: '-360', label: '-360 degrees', width: 4, height: 1, pixels: [[255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
    { method: 'Custom', angle: '90', label: '90 degrees custom', width: 1, height: 4, pixels: [[255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
    { method: 'Custom', angle: '360', label: '360 degrees', width: 4, height: 1, pixels: [[255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
  ] as const) {
    test(`image-rotate parses the marked pixels at ${rotation.label}`, async ({ page }, testInfo) => {
      await page.goto('/image-rotate');
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: 'lane-a-rotate.png',
        mimeType: 'image/png',
        buffer: await fixturePng(page),
      });
      await page.getByRole('radiogroup', { name: 'How to choose the angle' }).getByRole('radio', { name: rotation.method, exact: true }).click();
      if (rotation.method === 'Preset') {
        await selectOption(page, 'Preset angle', rotation.label);
      }
      else {
        await page.getByRole('spinbutton', { name: 'Custom angle (degrees)' }).fill(rotation.angle);
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-rotate-${rotation.angle}.png`));
      expect([image.width, image.height]).toEqual([rotation.width, rotation.height]);
      const actual = rotation.height === 1
        ? Array.from({ length: rotation.width }, (_, x) => pixelAt(image, x, 0))
        : Array.from({ length: rotation.height }, (_, y) => pixelAt(image, 0, y));
      expect(actual).toEqual(rotation.pixels);
    });
  }

  test('image-rotate announces an empty custom angle', async ({ page }) => {
    await page.goto('/image-rotate');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-rotate.png', mimeType: 'image/png', buffer: await fixturePng(page) });
    await page.getByRole('radiogroup', { name: 'How to choose the angle' }).getByRole('radio', { name: 'Custom', exact: true }).click();
    await page.getByRole('spinbutton', { name: 'Custom angle (degrees)' }).fill('');
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the custom angle field is empty.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('image-rotate announces an unreadable image', async ({ page }) => {
    await page.goto('/image-rotate');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('Virki could not rotate this image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('duotone maps known grayscale pixels to both selected colors and honors zero strength', async ({ page }, testInfo) => {
    const input = await grayPng(page);
    await page.goto('/duotone');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-gray.png', mimeType: 'image/png', buffer: input });
    const strength = page.getByRole('slider', { name: 'Strength' });
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    let parsed = await readPng(await download(page, testInfo, 'lane-a-duotone-default.png'));
    expect([parsed.width, parsed.height]).toEqual([4, 1]);
    expect(pixelAt(parsed, 0, 0)).toEqual([26, 26, 110, 255]);
    expect(pixelAt(parsed, 2, 0)).toEqual([255, 179, 71, 255]);
    expectSamples(parsed.pixels, [[26, 26, 110], [141, 103, 90], [255, 179, 71], [83, 64, 100]], 1);

    await strength.press('Home');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    parsed = await readPng(await download(page, testInfo, 'lane-a-duotone-zero.png'));
    expect([0, 1, 2, 3].map((x) => pixelAt(parsed, x, 0))).toEqual([
      [0, 0, 0, 255], [128, 128, 128, 255], [255, 255, 255, 255], [64, 64, 64, 255],
    ]);

    await strength.press('End');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    parsed = await readPng(await download(page, testInfo, 'lane-a-duotone-max.png'));
    expect(pixelAt(parsed, 0, 0)).toEqual([26, 26, 110, 255]);
    expect(pixelAt(parsed, 2, 0)).toEqual([255, 179, 71, 255]);
  });

  test('duotone explains an unreadable image', async ({ page }) => {
    await page.goto('/duotone');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const shape of [
    { label: 'Square (1:1)', width: 8, height: 8 },
    { label: 'Wide (16:9)', width: 14, height: 8 },
    { label: 'Vertical (9:16)', width: 8, height: 14 },
    { label: '4:3', width: 11, height: 8 },
    { label: '3:4', width: 8, height: 11 },
    { label: 'My own', width: 16, height: 8, customRatio: [2, 1] },
  ] as const) {
    test(`image-pad reaches the selected ${shape.label} shape without changing the source pixels`, async ({ page }, testInfo) => {
      await page.goto('/image-pad');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-pad.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
      await selectOption(page, 'Shape', shape.label);
      if (shape.label === 'My own') {
        await page.locator('.vk-adv-head').click();
        await page.getByRole('spinbutton', { name: 'My shape: width' }).fill(String(shape.customRatio[0]));
        await page.getByRole('spinbutton', { name: 'My shape: height' }).fill(String(shape.customRatio[1]));
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-pad-${shape.label.replaceAll(':', '-')}.png`));
      expect([image.width, image.height]).toEqual([shape.width, shape.height]);
      expect(pixelAt(image, Math.floor(image.width / 2), Math.floor(image.height / 2))).toEqual([0, 255, 0, 255]);
      const hasPadding = image.width > 8 || image.height > 8;
      expect(pixelAt(image, 0, 0)).toEqual(hasPadding ? [255, 255, 255, 255] : [0, 255, 0, 255]);
    });
  }

  for (const background of [
    { label: 'A color', pixel: [255, 255, 255, 255] },
    { label: 'Transparent', pixel: [0, 0, 0, 0] },
    { label: 'Blurred picture', pixel: [0, 255, 0, 255] },
  ] as const) {
    test(`image-pad fills the known added space with ${background.label.toLowerCase()}`, async ({ page }, testInfo) => {
      await page.goto('/image-pad');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-pad.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
      await page.getByRole('radiogroup', { name: 'How much space' }).getByRole('radio', { name: 'To reach a size', exact: true }).click();
      await page.locator('.vk-adv-head').click();
      await page.getByRole('spinbutton', { name: 'Final width' }).fill('16');
      await page.getByRole('spinbutton', { name: 'Final height' }).fill('8');
      await page.getByRole('radiogroup', { name: 'Fill the space with' }).getByRole('radio', { name: background.label, exact: true }).click();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-pad-background-${background.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([16, 8]);
      expect(pixelAt(image, 0, 0)).toEqual(background.pixel);
      expect(pixelAt(image, 7, 4)).toEqual([0, 255, 0, 255]);
    });
  }

  test('image-pad explains an unreadable image', async ({ page }) => {
    await page.goto('/image-pad');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const size of [
    { label: 'minimum', width: 1, height: 1, expected: [1, 1], center: [0, 0] },
    { label: 'default', width: null, height: null, expected: [1080, 1080], center: [540, 540] },
    { label: 'maximum width', width: 8000, height: 1, expected: [8000, 1], center: [4000, 0] },
    { label: 'maximum height', width: 1, height: 8000, expected: [1, 8000], center: [0, 4000] },
  ] as const) {
    test(`image-pad parses its ${size.label} final size`, async ({ page }, testInfo) => {
      await page.goto('/image-pad');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-pad.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
      await page.getByRole('radiogroup', { name: 'How much space' }).getByRole('radio', { name: 'To reach a size', exact: true }).click();
      await page.locator('.vk-adv-head').click();
      if (size.width !== null) {
        await page.getByRole('spinbutton', { name: 'Final width' }).fill(String(size.width));
      }
      if (size.height !== null) {
        await page.getByRole('spinbutton', { name: 'Final height' }).fill(String(size.height));
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-pad-size-${size.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual(size.expected);
      expect(pixelAt(image, size.center[0], size.center[1])).toEqual([0, 255, 0, 255]);
      const expectedCorner = size.label === 'minimum' ? [0, 255, 0, 255] : [255, 255, 255, 255];
      expect(pixelAt(image, 0, 0)).toEqual(expectedCorner);
    });
  }

  for (const margin of [
    { label: 'minimum', value: 0, expected: 8 },
    { label: 'changed', value: 2, expected: 12 },
    { label: 'default', value: null, expected: 88 },
    { label: 'maximum', value: 2000, expected: 4008 },
  ] as const) {
    test(`image-pad parses its ${margin.label} margin around the original pixels`, async ({ page }, testInfo) => {
      await page.goto('/image-pad');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-pad.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
      await page.getByRole('radiogroup', { name: 'How much space' }).getByRole('radio', { name: 'A margin', exact: true }).click();
      await page.locator('.vk-adv-head').click();
      if (margin.value !== null) {
        await page.getByRole('spinbutton', { name: 'Margin' }).fill(String(margin.value));
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-pad-margin-${margin.label}.png`));
      expect([image.width, image.height]).toEqual([margin.expected, margin.expected]);
      expect(pixelAt(image, Math.floor(image.width / 2), Math.floor(image.height / 2))).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 0, 0)).toEqual(margin.value === 0 ? [0, 255, 0, 255] : [255, 255, 255, 255]);
    });
  }

  test('image-opacity parses transparent, full-opacity and color-backed pixels', async ({ page }, testInfo) => {
    await page.goto('/image-opacity');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-opacity.png', mimeType: 'image/png', buffer: await fixturePng(page) });
    const opacity = page.getByRole('slider', { name: 'Opacity' });
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    let image = await readPng(await download(page, testInfo, 'lane-a-opacity-default.png'));
    expect(pixelAt(image, 0, 0)).toEqual([255, 0, 0, 128]);
    expect(pixelAt(image, 3, 0)).toEqual([0, 0, 255, 128]);

    await opacity.press('Home');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    image = await readPng(await download(page, testInfo, 'lane-a-opacity-zero.png'));
    expect([0, 1, 2, 3].map((x) => pixelAt(image, x, 0))).toEqual([[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);

    await opacity.press('End');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    image = await readPng(await download(page, testInfo, 'lane-a-opacity-full.png'));
    expect([0, 1, 2, 3].map((x) => pixelAt(image, x, 0))).toEqual([[255, 0, 0, 255], [255, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]]);

    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Color', exact: true }).click();
    await opacity.press('Home');
    for (let index = 0; index < 5; index += 1) {
      await opacity.press('ArrowRight');
    }
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    image = await readPng(await download(page, testInfo, 'lane-a-opacity-colored.png'));
    // Half of 255 is 127.5.
    expectSamples(image.pixels, [[255, 127, 127], [255, 127, 127], [255, 127, 127], [127, 127, 255]], 1);
  });

  test('image-opacity explains an unreadable image', async ({ page }) => {
    await page.goto('/image-opacity');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const gradient of [
    { label: 'linear endpoints', type: 'Linear', direction: 'Inside out', area: null, samples: [[0, 0, [239, 239, 239]], [7, 0, [16, 16, 16]]] },
    { label: 'circular inside out', type: 'Circular', direction: 'Inside out', area: null, samples: [[3, 3, [210, 210, 210]], [0, 0, [0, 0, 0]]] },
    { label: 'circular outside in', type: 'Circular', direction: 'Outside in', area: null, samples: [[3, 3, [45, 45, 45]], [0, 0, [255, 255, 255]]] },
    { label: 'bounded circular inside out', type: 'Circular', direction: 'Inside out', area: [2, 2, 4, 4], samples: [[3, 3, [165, 165, 165]], [0, 0, [0, 0, 0]]] },
  ] as const) {
    test(`image-opacity parses the ${gradient.label} gradient on the known black image`, async ({ page }, testInfo) => {
      await page.goto('/image-opacity');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-black.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 0, 0, 255]) });
      await page.getByRole('radiogroup', { name: 'How to apply' }).getByRole('radio', { name: 'Gradient', exact: true }).click();
      await page.getByRole('slider', { name: 'Opacity' }).press('End');
      await page.locator('.vk-adv-head').click();
      await page.getByRole('radiogroup', { name: 'Gradient type' }).getByRole('radio', { name: gradient.type, exact: true }).click();
      if (gradient.type === 'Circular') {
        await page.getByRole('radiogroup', { name: 'Circular gradient direction' }).getByRole('radio', { name: gradient.direction, exact: true }).click();
      }
      if (gradient.area) {
        await page.getByRole('spinbutton', { name: 'Distance from the left' }).fill(String(gradient.area[0]));
        await page.getByRole('spinbutton', { name: 'Distance from the top' }).fill(String(gradient.area[1]));
        await page.getByRole('spinbutton', { name: 'Area width' }).fill(String(gradient.area[2]));
        await page.getByRole('spinbutton', { name: 'Area height' }).fill(String(gradient.area[3]));
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-opacity-${gradient.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([8, 8]);
      for (const [x, y, color] of gradient.samples) {
        expectSamples([pixelAt(image, x, y)[0]!, pixelAt(image, x, y)[1]!, pixelAt(image, x, y)[2]!, pixelAt(image, x, y)[3]!], [color], 2);
      }
    });
  }

  for (const simulation of [
    { label: 'Difficulty seeing red', red: [109, 95, 0, 255], blue: [0, 89, 255, 255] },
    { label: 'Difficulty seeing green', red: [163, 144, 0, 255], blue: [0, 61, 251, 255] },
    { label: 'Difficulty seeing blue and yellow', red: [255, 0, 15, 255], blue: [0, 107, 150, 255] },
    { label: 'Reduced sensitivity to red', red: [186, 74, 0, 255], blue: [0, 69, 255, 255] },
    { label: 'Reduced sensitivity to green', red: [206, 114, 0, 255], blue: [0, 47, 253, 255] },
    { label: 'Reduced sensitivity to blue and yellow', red: [255, 0, 9, 255], blue: [0, 84, 201, 255] },
    { label: 'Little or no color vision', red: [127, 127, 127, 255], blue: [76, 76, 76, 255] },
  ] as const) {
    test(`color-blindness-simulator parses known red and blue pixels for ${simulation.label}`, async ({ page }, testInfo) => {
      await page.goto('/color-blindness-simulator');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-colors.png', mimeType: 'image/png', buffer: await fixturePng(page) });
      await selectOption(page, 'Type', simulation.label);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-color-vision-${simulation.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([4, 1]);
      expect(pixelAt(image, 0, 0)).toEqual(simulation.red);
      expect(pixelAt(image, 3, 0)).toEqual(simulation.blue);
    });
  }

  test('color-blindness-simulator explains an unreadable image', async ({ page }) => {
    await page.goto('/color-blindness-simulator');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const border of [
    { label: 'minimum', value: 'min', expected: 8 },
    { label: 'default', value: 'default', expected: 48 },
    { label: 'maximum', value: 'max', expected: 408 },
  ] as const) {
    test(`image-border parses its ${border.label} frame width and color`, async ({ page }, testInfo) => {
      await page.goto('/image-border');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-border.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
      const width = page.getByRole('slider', { name: 'Border width' });
      if (border.value === 'min') {
        await width.press('Home');
      }
      if (border.value === 'max') {
        await width.press('End');
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-border-${border.label}.png`));
      expect([image.width, image.height]).toEqual([border.expected, border.expected]);
      expect(pixelAt(image, Math.floor(image.width / 2), Math.floor(image.height / 2))).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 0, 0)).toEqual(border.expected === 8 ? [0, 255, 0, 255] : [255, 255, 255, 255]);
    });
  }

  test('image-border rounds the marked corners without changing the center', async ({ page }, testInfo) => {
    await page.goto('/image-border');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-border.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 255, 0, 255]) });
    await page.getByRole('slider', { name: 'Border width' }).press('Home');
    await page.getByRole('slider', { name: 'Rounded corners' }).press('End');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-border-rounded.png'));
    expect([image.width, image.height]).toEqual([8, 8]);
    expect(pixelAt(image, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(image, 3, 3)).toEqual([0, 255, 0, 255]);
  });

  for (const shadow of [
    { label: 'default', value: 'default', expected: 64, center: 31 },
    { label: 'minimum settings', value: 'min', expected: 112, center: 56 },
    // A bigger picture, so the widest blur still leaves a shadow that can be measured.
    { label: 'maximum settings', value: 'max', expected: 464, center: 232 },
  ] as const) {
    test(`image-border parses its shadow with ${shadow.label}`, async ({ page }, testInfo) => {
      await page.goto('/image-border');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-border.png', mimeType: 'image/png', buffer: shadow.value === 'max' ? await solidRectPng(page, 64, 64, [0, 255, 0, 255]) : await solidPng(page, [0, 255, 0, 255]) });
      await page.getByRole('slider', { name: 'Border width' }).press('Home');
      await page.getByRole('checkbox', { name: 'Shadow' }).check();
      await page.locator('.vk-adv-head').click();
      if (shadow.value === 'min') {
        await page.getByRole('slider', { name: 'Shadow softness' }).press('Home');
        await page.getByRole('slider', { name: 'Shadow to the right' }).press('Home');
        await page.getByRole('slider', { name: 'Shadow down' }).press('Home');
        await page.getByRole('slider', { name: 'Shadow strength' }).press('Home');
      }
      if (shadow.value === 'max') {
        await page.getByRole('slider', { name: 'Shadow softness' }).press('End');
        await page.getByRole('slider', { name: 'Shadow to the right' }).press('End');
        await page.getByRole('slider', { name: 'Shadow down' }).press('End');
        await page.getByRole('slider', { name: 'Shadow strength' }).press('End');
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-border-shadow-${shadow.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([shadow.expected, shadow.expected]);
      expect(pixelAt(image, shadow.center, shadow.center)).toEqual([0, 255, 0, 255]);
      // The widest offsets move the shadow 50 px right and down.
      const [shadowX, shadowY] = shadow.value === 'max' ? [shadow.center + 50, shadow.center + 50] : [shadow.center - 10, shadow.center];
      const shadowAlpha = pixelAt(image, shadowX, shadowY)[3]!;
      expect(shadowAlpha > 0).toBe(shadow.value !== 'min');
    });
  }

  test('image-border explains an unreadable image', async ({ page }) => {
    await page.goto('/image-border');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const shape of [
    { label: 'Circle', point: [0, 16], alpha: 0 },
    { label: 'Rounded square', point: [0, 16], alpha: 255 },
    // The superellipse keeps (3, 3), which the circular arc of the same radius cuts off.
    { label: 'Very rounded square', point: [3, 3], alpha: 255 },
  ] as const) {
    test(`circle-crop parses the ${shape.label.toLowerCase()} mask`, async ({ page }, testInfo) => {
      await page.goto('/circle-crop');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-shapes.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: shape.label, exact: true }).click();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-crop-${shape.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([64, 64]);
      expect(pixelAt(image, shape.point[0], shape.point[1])[3]).toBe(shape.alpha);
      expect(pixelAt(image, 0, 0)[3]).toBe(0);
    });
  }

  for (const crop of [
    { label: 'default view', zoom: 'default', x: 'default', y: 'default', size: 64, center: [255, 255, 255, 255] },
    { label: 'minimum offsets', zoom: '2x', x: 'min', y: 'min', size: 32, center: [255, 0, 0, 255] },
    { label: 'right offset', zoom: '2x', x: 'max', y: 'min', size: 32, center: [0, 255, 0, 255] },
    { label: 'bottom offset', zoom: '2x', x: 'min', y: 'max', size: 32, center: [0, 0, 255, 255] },
    { label: 'maximum zoom', zoom: 'max', x: 'max', y: 'max', size: 12, center: [255, 255, 255, 255] },
  ] as const) {
    test(`circle-crop parses the ${crop.label} and marked quadrant`, async ({ page }, testInfo) => {
      await page.goto('/circle-crop');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-quadrants.png', mimeType: 'image/png', buffer: await blockPng(page) });
      const zoom = page.getByRole('slider', { name: 'Zoom' });
      if (crop.zoom === '2x') {
        await zoom.press('Home');
        for (let index = 0; index < 10; index += 1) {
          await zoom.press('ArrowRight');
        }
      }
      if (crop.zoom === 'max') {
        await zoom.press('End');
      }
      const offsetX = page.getByRole('slider', { name: 'Move left or right' });
      const offsetY = page.getByRole('slider', { name: 'Move up or down' });
      if (crop.x === 'min') {
        await offsetX.press('Home');
      }
      if (crop.x === 'max') {
        await offsetX.press('End');
      }
      if (crop.y === 'min') {
        await offsetY.press('Home');
      }
      if (crop.y === 'max') {
        await offsetY.press('End');
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-crop-${crop.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([crop.size, crop.size]);
      expect(pixelAt(image, Math.floor(crop.size / 2), Math.floor(crop.size / 2))).toEqual(crop.center);
    });
  }

  test('circle-crop parses a ring and requested output size', async ({ page }, testInfo) => {
    await page.goto('/circle-crop');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-ring.png', mimeType: 'image/png', buffer: await blockPng(page) });
    await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: 'Rounded square', exact: true }).click();
    await page.locator('.vk-adv-head').click();
    await page.getByRole('slider', { name: 'Ring width' }).press('Home');
    for (let index = 0; index < 2; index += 1) {
      await page.getByRole('slider', { name: 'Ring width' }).press('ArrowRight');
    }
    await page.getByRole('spinbutton', { name: 'Size of the result' }).fill('32');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-ring-32.png'));
    expect([image.width, image.height]).toEqual([32, 32]);
    expect(pixelAt(image, 16, 0)).toEqual([255, 255, 255, 255]);
    expect(pixelAt(image, 16, 8)).toEqual([0, 255, 0, 255]);
  });

  test('circle-crop explains an unreadable image', async ({ page }) => {
    await page.goto('/circle-crop');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const effect of [
    { label: 'None', pixels: [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]] },
    { label: 'Gray', pixels: [[76, 76, 76], [150, 150, 150], [29, 29, 29], [255, 255, 255]] },
    { label: 'Sepia', pixels: [[100, 89, 69], [196, 175, 136], [48, 43, 33], [255, 255, 239]] },
    { label: 'Invert', pixels: [[0, 255, 255], [255, 0, 255], [255, 255, 0], [0, 0, 0]] },
  ] as const) {
    test(`adjust-colors parses each ${effect.label.toLowerCase()} effect on the known quadrants`, async ({ page }, testInfo) => {
      await page.goto('/adjust-colors');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-colors.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('radiogroup', { name: 'Effect' }).getByRole('radio', { name: effect.label, exact: true }).click();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-adjust-${effect.label.toLowerCase()}.png`));
      expect([image.width, image.height]).toEqual([64, 64]);
      expectSamples(samplePixels(image, quadrantPoints), effect.pixels, 0);
    });
  }

  for (const brightness of [
    { label: 'minimum', edge: 'Home', expected: [0, 0, 0] },
    { label: 'maximum', edge: 'End', expected: [255, 255, 255] },
  ] as const) {
    test(`adjust-colors parses its ${brightness.label} brightness`, async ({ page }, testInfo) => {
      await page.goto('/adjust-colors');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-colors.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('slider', { name: 'Brightness' }).press(brightness.edge);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-adjust-brightness-${brightness.label}.png`));
      expectSamples(samplePixels(image, quadrantPoints), [brightness.expected, brightness.expected, brightness.expected, brightness.expected], 0);
    });
  }

  for (const channel of [
    { label: 'Red (%)', minimum: [0, 64, 32], maximum: [255, 64, 32] },
    { label: 'Green (%)', minimum: [128, 0, 32], maximum: [128, 128, 32] },
    { label: 'Blue (%)', minimum: [128, 64, 0], maximum: [128, 64, 64] },
  ] as const) {
    for (const boundary of [
      { label: 'minimum', edge: 'Home' as const, expected: channel.minimum },
      { label: 'maximum', edge: 'End' as const, expected: channel.maximum },
    ]) {
      test(`adjust-colors parses ${channel.label} at its ${boundary.label}`, async ({ page }, testInfo) => {
        await page.goto('/adjust-colors');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-channel.png', mimeType: 'image/png', buffer: await solidPng(page, [128, 64, 32, 255]) });
        await page.locator('.vk-adv-head').click();
        await page.getByRole('slider', { name: channel.label }).press(boundary.edge);
        await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
        const image = await readPng(await download(page, testInfo, `lane-a-adjust-${channel.label.replaceAll(/[^a-z]/gi, '')}-${boundary.label}.png`));
        expect([image.width, image.height]).toEqual([8, 8]);
        expect(pixelAt(image, 3, 3)).toEqual([...boundary.expected, 255]);
      });
    }
  }

  for (const adjustment of [
    { label: 'contrast minimum', field: 'Contrast', scope: 'main', edge: 'Home', input: 'solid', expected: [128, 128, 128] },
    { label: 'contrast maximum', field: 'Contrast', scope: 'main', edge: 'End', input: 'solid', expected: [128, 0, 0] },
    { label: 'saturation minimum', field: 'Saturation', scope: 'main', edge: 'Home', input: 'quadrants', expected: [128, 128, 128] },
    { label: 'saturation maximum', field: 'Saturation', scope: 'main', edge: 'End', input: 'solid', expected: [160, 53, 0] },
    { label: 'color shift minimum', field: 'Color shift', scope: 'main', edge: 'Home', input: 'quadrants', expected: [0, 255, 255] },
    { label: 'color shift maximum', field: 'Color shift', scope: 'main', edge: 'End', input: 'quadrants', expected: [0, 255, 255] },
    { label: 'exposure minimum', field: 'Exposure', scope: 'advanced', edge: 'Home', input: 'solid', expected: [32, 4, 1] },
    { label: 'exposure maximum', field: 'Exposure', scope: 'advanced', edge: 'End', input: 'solid', expected: [203, 161, 128] },
    { label: 'warmth minimum', field: 'Warmth (cold to warm)', scope: 'advanced', edge: 'Home', input: 'solid', expected: [64, 64, 48] },
    { label: 'warmth maximum', field: 'Warmth (cold to warm)', scope: 'advanced', edge: 'End', input: 'solid', expected: [192, 64, 16] },
    { label: 'tint minimum', field: 'Tint (green to magenta)', scope: 'advanced', edge: 'Home', input: 'solid', expected: [128, 96, 32] },
    { label: 'tint maximum', field: 'Tint (green to magenta)', scope: 'advanced', edge: 'End', input: 'solid', expected: [128, 32, 32] },
  ] as const) {
    test(`adjust-colors parses its ${adjustment.label}`, async ({ page }, testInfo) => {
      await page.goto('/adjust-colors');
      const input = adjustment.input === 'solid'
        ? await solidPng(page, [128, 64, 32, 255])
        : await blockPng(page);
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-adjustment.png', mimeType: 'image/png', buffer: input });
      if (adjustment.scope === 'advanced') {
        await page.locator('.vk-adv-head').click();
      }
      await page.getByRole('slider', { name: adjustment.field }).press(adjustment.edge);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-adjust-${adjustment.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual(adjustment.input === 'solid' ? [8, 8] : [64, 64]);
      const point: [number, number] = adjustment.input === 'solid' ? [3, 3] : [16, 16];
      expect(pixelAt(image, point[0], point[1])).toEqual([...adjustment.expected, 255]);
    });
  }

  test('adjust-colors explains an unreadable image', async ({ page }) => {
    await page.goto('/adjust-colors');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const tolerance of [
    { label: 'minimum', edge: 'Home', expected: [[255, 255, 255, 0], [250, 255, 255, 255], [0, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
    { label: 'default', edge: 'default', expected: [[255, 255, 255, 0], [250, 255, 255, 0], [0, 0, 0, 255], [255, 0, 0, 255], [0, 0, 255, 255]] },
    { label: 'maximum', edge: 'End', expected: [[255, 255, 255, 0], [250, 255, 255, 0], [0, 0, 0, 0], [255, 0, 0, 0], [0, 0, 255, 0]] },
  ] as const) {
    test(`image-transparent parses its ${tolerance.label} tolerance on known colors`, async ({ page }, testInfo) => {
      await page.goto('/image-transparent');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-transparent.png', mimeType: 'image/png', buffer: await transparencyPng(page) });
      if (tolerance.edge !== 'default') {
        await page.getByRole('slider', { name: 'Tolerance (%)' }).press(tolerance.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-transparent-${tolerance.label}.png`));
      expect([image.width, image.height]).toEqual([5, 1]);
      // The canvas drops the colour of a fully see-through pixel.
      const visible = (pixel: readonly number[]) => (pixel[3] === 0 ? [0, 0, 0, 0] : [...pixel]);
      expect([0, 1, 2, 3, 4].map((x) => visible(pixelAt(image, x, 0)))).toEqual(tolerance.expected.map(visible));
    });
  }

  test('image-transparent explains an unreadable image', async ({ page }) => {
    await page.goto('/image-transparent');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const strength of [
    { label: 'minimum', edge: 'Home', corner: [180, 180, 180, 255] },
    { label: 'default', edge: 'default', corner: [100, 100, 100, 255] },
    { label: 'maximum', edge: 'End', corner: [0, 0, 0, 255] },
  ] as const) {
    test(`image-vignette parses its ${strength.label} strength on known gray pixels`, async ({ page }, testInfo) => {
      await page.goto('/image-vignette');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-vignette.png', mimeType: 'image/png', buffer: await solidRectPng(page, 9, 9, [200, 200, 200, 255]) });
      const radius = page.getByRole('slider', { name: 'Where it starts' });
      const softness = page.getByRole('slider', { name: 'How soft' });
      await radius.press('Home');
      await softness.press('Home');
      if (strength.edge !== 'default') {
        await page.getByRole('slider', { name: 'How dark' }).press(strength.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-vignette-strength-${strength.label}.png`));
      expect([image.width, image.height]).toEqual([9, 9]);
      expect(pixelAt(image, 4, 4)).toEqual([200, 200, 200, 255]);
      expect(pixelAt(image, 0, 0)).toEqual(strength.corner);
    });
  }

  for (const radius of [
    { label: 'minimum', edge: 'Home', corner: [100, 100, 100, 255] },
    { label: 'default', edge: 'default', corner: [135, 135, 135, 255] },
    { label: 'maximum', edge: 'End', corner: [200, 200, 200, 255] },
  ] as const) {
    test(`image-vignette parses its ${radius.label} radius`, async ({ page }, testInfo) => {
      await page.goto('/image-vignette');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-vignette.png', mimeType: 'image/png', buffer: await solidRectPng(page, 9, 9, [200, 200, 200, 255]) });
      if (radius.edge !== 'default') {
        await page.getByRole('slider', { name: 'Where it starts' }).press(radius.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-vignette-radius-${radius.label}.png`));
      expect(pixelAt(image, 0, 0)).toEqual(radius.corner);
    });
  }

  for (const softness of [
    { label: 'minimum', edge: 'Home', corner: [0, 0, 0, 255] },
    { label: 'default', edge: 'default', corner: [70, 70, 70, 255] },
    { label: 'maximum', edge: 'End', corner: [157, 157, 157, 255] },
  ] as const) {
    test(`image-vignette parses its ${softness.label} fade softness`, async ({ page }, testInfo) => {
      await page.goto('/image-vignette');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-vignette.png', mimeType: 'image/png', buffer: await solidRectPng(page, 9, 9, [200, 200, 200, 255]) });
      await page.getByRole('slider', { name: 'How dark' }).press('End');
      if (softness.edge !== 'default') {
        await page.getByRole('slider', { name: 'How soft' }).press(softness.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-vignette-softness-${softness.label}.png`));
      expect(pixelAt(image, 0, 0)).toEqual(softness.corner);
    });
  }

  for (const shape of [
    { label: 'flatter ellipse', edge: 'Home', sample: [0, 0, 0, 255] },
    { label: 'rounder circle', edge: 'End', sample: [200, 200, 200, 255] },
  ] as const) {
    test(`image-vignette parses the ${shape.label} distance shape`, async ({ page }, testInfo) => {
      await page.goto('/image-vignette');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-vignette-wide.png', mimeType: 'image/png', buffer: await solidRectPng(page, 8, 4, [200, 200, 200, 255]) });
      await page.getByRole('slider', { name: 'How dark' }).press('End');
      await page.getByRole('slider', { name: 'How soft' }).press('Home');
      await page.locator('.vk-adv-head').click();
      await page.getByRole('slider', { name: 'Roundness' }).press(shape.edge);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-vignette-shape-${shape.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([8, 4]);
      expect(pixelAt(image, 3, 0)).toEqual(shape.sample);
    });
  }

  for (const center of [
    { label: 'top left', x: 'Home', y: 'Home', point: [0, 0], opposite: [8, 8] },
    { label: 'bottom right', x: 'End', y: 'End', point: [8, 8], opposite: [0, 0] },
  ] as const) {
    test(`image-vignette moves its center to the ${center.label}`, async ({ page }, testInfo) => {
      await page.goto('/image-vignette');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-vignette.png', mimeType: 'image/png', buffer: await solidRectPng(page, 9, 9, [200, 200, 200, 255]) });
      await page.getByRole('slider', { name: 'How dark' }).press('End');
      await page.getByRole('slider', { name: 'Where it starts' }).press('Home');
      await page.getByRole('slider', { name: 'How soft' }).press('Home');
      await page.locator('.vk-adv-head').click();
      await page.getByRole('slider', { name: 'Center, left to right (%)' }).press(center.x);
      await page.getByRole('slider', { name: 'Center, top to bottom (%)' }).press(center.y);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-vignette-center-${center.label.replaceAll(' ', '-')}.png`));
      expect(pixelAt(image, center.point[0], center.point[1])).toEqual([200, 200, 200, 255]);
      expect(pixelAt(image, center.opposite[0], center.opposite[1])).toEqual([0, 0, 0, 255]);
    });
  }

  test('image-vignette explains an unreadable image', async ({ page }) => {
    await page.goto('/image-vignette');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const block of [
    { label: 'minimum', edge: 'Home', point: [16, 16], color: [255, 0, 0, 255] },
    { label: 'default', edge: 'default', point: [24, 24], color: [142, 85, 85, 255] },
    { label: 'maximum', edge: 'End', point: [16, 16], color: [128, 128, 128, 255] },
  ] as const) {
    test(`pixelate-image parses its ${block.label} block size`, async ({ page }, testInfo) => {
      await page.goto('/pixelate-image');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-quadrants.png', mimeType: 'image/png', buffer: await blockPng(page) });
      if (block.edge !== 'default') {
        await page.getByRole('slider', { name: 'Block size' }).press(block.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-pixelate-${block.label}.png`));
      expect([image.width, image.height]).toEqual([64, 64]);
      expect(pixelAt(image, block.point[0], block.point[1])).toEqual(block.color);
    });
  }

  test('pixelate-image pixelates only the user-marked region', async ({ page }, testInfo) => {
    await page.goto('/pixelate-image');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-quadrants.png', mimeType: 'image/png', buffer: await blockPng(page) });
    await page.getByRole('radiogroup', { name: 'What to pixelate' }).getByRole('radio', { name: 'Only the marked area', exact: true }).click();
    await page.getByRole('slider', { name: 'Block size' }).press('End');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-pixelate-selection.png'));
    expect([image.width, image.height]).toEqual([64, 64]);
    expect(pixelAt(image, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(image, 20, 20)).toEqual([128, 125, 125, 255]);
  });

  test('pixelate-image explains an unreadable image', async ({ page }) => {
    await page.goto('/pixelate-image');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const enhancement of [
    { label: 'defaults', levels: true, whiteBalance: true, intensity: 'default', expected: [72, 56, 36] },
    { label: 'without auto levels', levels: false, whiteBalance: true, intensity: 'default', expected: [72, 56, 36] },
    { label: 'without white balance', levels: true, whiteBalance: false, intensity: 'default', expected: [100, 50, 25] },
    { label: 'minimum intensity', levels: false, whiteBalance: true, intensity: 'min', expected: [100, 50, 25] },
    { label: 'maximum intensity', levels: false, whiteBalance: true, intensity: 'max', expected: [60, 58, 40] },
  ] as const) {
    test(`image-enhancement parses its ${enhancement.label} output pixels`, async ({ page }, testInfo) => {
      await page.goto('/image-enhancement');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-balance.png', mimeType: 'image/png', buffer: await solidPng(page, [100, 50, 25, 255]) });
      const levels = page.getByRole('checkbox', { name: 'Fix light and dark (auto levels)' });
      const whiteBalance = page.getByRole('checkbox', { name: 'Fix the color tint (white balance)' });
      if (!enhancement.levels) {
        await levels.uncheck();
      }
      if (!enhancement.whiteBalance) {
        await whiteBalance.uncheck();
      }
      if (enhancement.intensity !== 'default') {
        await page.getByRole('slider', { name: 'How much' }).press(enhancement.intensity === 'min' ? 'Home' : 'End');
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-enhancement-${enhancement.label.replaceAll(' ', '-')}.png`));
      expect([image.width, image.height]).toEqual([8, 8]);
      expect(pixelAt(image, 3, 3)).toEqual([...enhancement.expected, 255]);
    });
  }

  test('image-enhancement explains an unreadable image', async ({ page }) => {
    await page.goto('/image-enhancement');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const similarity of [
    { label: 'minimum', edge: 'Home' as const, expected: [[0, 0, 0, 255], [250, 255, 255, 255], [0, 0, 255, 255], [0, 0, 0, 0]] },
    { label: 'default', edge: 'default' as const, expected: [[0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 255, 255], [0, 0, 0, 0]] },
    { label: 'maximum', edge: 'End' as const, expected: [[0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255], [0, 0, 0, 255]] },
  ] as const) {
    test(`image-change-colors parses its ${similarity.label} similarity`, async ({ page }, testInfo) => {
      await page.goto('/image-change-colors');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-color-swap.png', mimeType: 'image/png', buffer: await changeColorPng(page) });
      if (similarity.edge !== 'default') {
        await page.getByRole('slider', { name: 'Similarity (%)' }).press(similarity.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-color-swap-${similarity.label}.png`));
      expect([image.width, image.height]).toEqual([4, 1]);
      expect([0, 1, 2, 3].map((x) => pixelAt(image, x, 0))).toEqual(similarity.expected);
    });
  }

  test('image-change-colors makes selected colors or transparent pixels transparent', async ({ page }, testInfo) => {
    await page.goto('/image-change-colors');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-color-swap.png', mimeType: 'image/png', buffer: await changeColorPng(page) });
    await page.getByRole('checkbox', { name: 'Make it transparent' }).check();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const removedWhite = await readPng(await download(page, testInfo, 'lane-a-color-swap-to-transparent.png'));
    // The canvas drops the colour of a fully see-through pixel.
    expect([0, 1, 2, 3].map((x) => pixelAt(removedWhite, x, 0))).toEqual([
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 255, 255],
      [0, 0, 0, 0],
    ]);

    await page.getByRole('checkbox', { name: 'Make it transparent' }).uncheck();
    await page.getByRole('checkbox', { name: 'Replace the transparent parts' }).check();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const replacedTransparency = await readPng(await download(page, testInfo, 'lane-a-color-swap-from-transparent.png'));
    expect([0, 1, 2, 3].map((x) => pixelAt(replacedTransparency, x, 0))).toEqual([
      [255, 255, 255, 255],
      [250, 255, 255, 255],
      [0, 0, 255, 255],
      [0, 0, 0, 255],
    ]);
  });

  test('image-change-colors explains an unreadable image', async ({ page }) => {
    await page.goto('/image-change-colors');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const preset of [
    { label: 'Sunset', first: [255, 126, 95], second: [254, 180, 123] },
    { label: 'Ocean', first: [33, 147, 176], second: [109, 213, 237] },
    { label: 'Forest', first: [19, 78, 94], second: [113, 178, 128] },
    { label: 'Night', first: [15, 32, 39], second: [44, 83, 100] },
    { label: 'Candy', first: [255, 154, 158], second: [161, 140, 209] },
    { label: 'Gray', first: [233, 233, 233], second: [189, 189, 189] },
    { label: 'My colors', first: [255, 126, 95], second: [106, 90, 205] },
  ] as const) {
    test(`beautify-screenshot parses the ${preset.label} gradient and padded card`, async ({ page }, testInfo) => {
      await page.goto('/beautify-screenshot');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-card.png', mimeType: 'image/png', buffer: await solidPng(page, [100, 50, 25, 255]) });
      await selectOption(page, 'Background', preset.label);
      await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-beautified-${preset.label.toLowerCase().replace(/\s+/g, '-')}.png`));
      expect([image.width, image.height]).toEqual([10, 10]);
      expect(pixelAt(image, 5, 5)).toEqual([100, 50, 25, 255]);
      for (let channel = 0; channel < 3; channel += 1) {
        expect(Math.abs(pixelAt(image, 0, 0)[channel]! - preset.first[channel]!)).toBeLessThanOrEqual(8);
        expect(Math.abs(pixelAt(image, 9, 9)[channel]! - preset.second[channel]!)).toBeLessThanOrEqual(8);
      }
    });
  }

  for (const padding of [
    { label: 'minimum', edge: 'Home' as const, size: 8 },
    { label: 'default', edge: 'default' as const, size: 10 },
    { label: 'maximum', edge: 'End' as const, size: 14 },
  ]) {
    test(`beautify-screenshot parses its ${padding.label} padding dimensions`, async ({ page }, testInfo) => {
      await page.goto('/beautify-screenshot');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-card.png', mimeType: 'image/png', buffer: await solidPng(page, [100, 50, 25, 255]) });
      if (padding.edge !== 'default') {
        await page.getByRole('slider', { name: 'Space around' }).press(padding.edge);
      }
      await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-beautified-padding-${padding.label}.png`));
      expect([image.width, image.height]).toEqual([padding.size, padding.size]);
    });
  }

  for (const radius of [
    { label: 'minimum', edge: 'Home' as const, rounded: false },
    { label: 'default', edge: 'default' as const, rounded: false },
    { label: 'maximum', edge: 'End' as const, rounded: true },
  ]) {
    test(`beautify-screenshot parses its ${radius.label} corner radius`, async ({ page }, testInfo) => {
      await page.goto('/beautify-screenshot');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-card.png', mimeType: 'image/png', buffer: await solidPng(page, [100, 50, 25, 255]) });
      if (radius.edge !== 'default') {
        await page.getByRole('slider', { name: 'Rounded corners' }).press(radius.edge);
      }
      await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-beautified-radius-${radius.label}.png`));
      expect([image.width, image.height]).toEqual([10, 10]);
      const corner = pixelAt(image, 1, 1);
      if (radius.rounded) {
        expect(corner).not.toEqual([100, 50, 25, 255]);
      }
      else {
        expect(corner).toEqual([100, 50, 25, 255]);
      }
    });
  }

  test('beautify-screenshot applies the shadow without changing card pixels', async ({ page }, testInfo) => {
    await page.goto('/beautify-screenshot');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-card.png', mimeType: 'image/png', buffer: await solidPng(page, [100, 50, 25, 255]) });
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const withShadow = await readPng(await download(page, testInfo, 'lane-a-beautified-shadow.png'));
    await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const withoutShadow = await readPng(await download(page, testInfo, 'lane-a-beautified-no-shadow.png'));
    expect([withShadow.width, withShadow.height]).toEqual([withoutShadow.width, withoutShadow.height]);
    expect(pixelAt(withShadow, 5, 5)).toEqual([100, 50, 25, 255]);
    expect(pixelAt(withoutShadow, 5, 5)).toEqual([100, 50, 25, 255]);
    expect(withShadow.pixels.some((value, index) => value !== withoutShadow.pixels[index])).toBe(true);
  });

  test('beautify-screenshot explains an unreadable image', async ({ page }) => {
    await page.goto('/beautify-screenshot');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const direction of [
    { label: 'Side by side', size: [5, 2], first: [0, 0], second: [4, 0] },
    { label: 'One under the other', size: [2, 5], first: [0, 0], second: [0, 1] },
  ] as const) {
    test(`stitch-images parses its ${direction.label.toLowerCase()} matched layout`, async ({ page }, testInfo) => {
      await page.goto('/stitch-images');
      await page.locator('[data-test="file-input"]').setInputFiles([
        { name: 'lane-a-red.png', mimeType: 'image/png', buffer: await solidRectPng(page, 4, 2, [255, 0, 0, 255]) },
        { name: 'lane-a-blue.png', mimeType: 'image/png', buffer: await solidRectPng(page, 2, 4, [0, 0, 255, 255]) },
      ]);
      if (direction.label !== 'Side by side') {
        await page.getByRole('radiogroup', { name: 'Direction' }).getByRole('radio', { name: direction.label }).click();
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-stitch-${direction.label.toLowerCase().replace(/\s+/g, '-')}.png`));
      expect([image.width, image.height]).toEqual(direction.size);
      expect(pixelAt(image, direction.first[0], direction.first[1])).toEqual([255, 0, 0, 255]);
      expect(pixelAt(image, direction.second[0], direction.second[1])).toEqual([0, 0, 255, 255]);
    });
  }

  for (const alignment of [
    { label: 'Start', offset: 0 },
    { label: 'Middle', offset: 1 },
    { label: 'End', offset: 2 },
  ]) {
    test(`stitch-images places original sizes at the ${alignment.label.toLowerCase()} alignment`, async ({ page }, testInfo) => {
      await page.goto('/stitch-images');
      await page.locator('[data-test="file-input"]').setInputFiles([
        { name: 'lane-a-red.png', mimeType: 'image/png', buffer: await solidRectPng(page, 4, 2, [255, 0, 0, 255]) },
        { name: 'lane-a-blue.png', mimeType: 'image/png', buffer: await solidRectPng(page, 2, 4, [0, 0, 255, 255]) },
      ]);
      await page.getByRole('radiogroup', { name: 'Sizes' }).getByRole('radio', { name: 'Keep each size' }).click();
      await page.getByRole('radiogroup', { name: 'Alignment' }).getByRole('radio', { name: alignment.label }).click();
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-stitch-align-${alignment.label.toLowerCase()}.png`));
      expect([image.width, image.height]).toEqual([6, 4]);
      expect(pixelAt(image, 0, alignment.offset)).toEqual([255, 0, 0, 255]);
      expect(pixelAt(image, 4, 0)).toEqual([0, 0, 255, 255]);
      if (alignment.offset > 0) {
        expect(pixelAt(image, 0, 0)).toEqual([255, 255, 255, 255]);
      }
    });
  }

  test('stitch-images parses maximum gap and transparent background', async ({ page }, testInfo) => {
    await page.goto('/stitch-images');
    await page.locator('[data-test="file-input"]').setInputFiles([
      { name: 'lane-a-red.png', mimeType: 'image/png', buffer: await solidRectPng(page, 4, 2, [255, 0, 0, 255]) },
      { name: 'lane-a-blue.png', mimeType: 'image/png', buffer: await solidRectPng(page, 2, 4, [0, 0, 255, 255]) },
    ]);
    await page.getByRole('radiogroup', { name: 'Sizes' }).getByRole('radio', { name: 'Keep each size' }).click();
    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Transparent' }).click();
    await page.getByRole('slider', { name: 'Space between pictures' }).press('End');
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    const image = await readPng(await download(page, testInfo, 'lane-a-stitch-gap-transparent.png'));
    expect([image.width, image.height]).toEqual([206, 4]);
    expect(pixelAt(image, 4, 0)).toEqual([0, 0, 0, 0]);
  });

  test('stitch-images explains an unreadable image', async ({ page }) => {
    await page.goto('/stitch-images');
    await page.locator('[data-test="file-input"]').setInputFiles([
      { name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
      { name: 'lane-a-good.png', mimeType: 'image/png', buffer: await solidPng(page, [255, 0, 0, 255]) },
    ]);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const position of [
    { label: 'Top left', point: [0, 0] },
    { label: 'Top', point: [3, 0] },
    { label: 'Top right', point: [5, 0] },
    { label: 'Left', point: [0, 3] },
    { label: 'Middle', point: [3, 3] },
    { label: 'Right', point: [5, 3] },
    { label: 'Bottom left', point: [0, 5] },
    { label: 'Bottom', point: [3, 5] },
    { label: 'Bottom right', point: [5, 5] },
    { label: 'Custom', point: [3, 3] },
  ] as const) {
    test(`image-compose places its overlay at ${position.label.toLowerCase()}`, async ({ page }, testInfo) => {
      await composeFixture(page, [0, 0, 255, 255], [255, 0, 0, 255]);
      await selectOption(page, 'Position', position.label);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-compose-${position.label.toLowerCase().replace(/\s+/g, '-')}.png`));
      expect([image.width, image.height]).toEqual([8, 8]);
      expect(pixelAt(image, position.point[0], position.point[1])).toEqual([255, 0, 0, 255]);
    });
  }

  for (const blend of [
    { label: 'Normal', expected: [20, 120, 220] },
    { label: 'Darken colors', expected: [16, 38, 35] },
    { label: 'Lighten colors', expected: [204, 162, 225] },
    { label: 'Increase contrast', expected: [154, 75, 69] },
    { label: 'Keep darker parts', expected: [20, 80, 40] },
    { label: 'Keep lighter parts', expected: [200, 120, 220] },
    { label: 'Show differences', expected: [180, 40, 180] },
  ] as const) {
    test(`image-compose parses its ${blend.label.toLowerCase()} blend output`, async ({ page }, testInfo) => {
      await composeFixture(page, [200, 80, 40, 255], [20, 120, 220, 255]);
      await selectOption(page, 'Effect when combining pictures', blend.label);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-compose-${blend.label.toLowerCase().replace(/\s+/g, '-')}.png`));
      expect([image.width, image.height]).toEqual([8, 8]);
      const actual = pixelAt(image, 4, 4);
      expect(actual[3]).toBe(255);
      for (let channel = 0; channel < 3; channel += 1) {
        expect(Math.abs(actual[channel]! - blend.expected[channel]!)).toBeLessThanOrEqual(1);
      }
    });
  }

  for (const scale of [
    { label: 'minimum', edge: 'Home' as const, corner: [0, 0, 255, 255] },
    { label: 'default', edge: 'default' as const, corner: [0, 0, 255, 255] },
    { label: 'maximum', edge: 'End' as const, corner: [255, 0, 0, 255] },
  ]) {
    test(`image-compose parses its ${scale.label} overlay scale`, async ({ page }, testInfo) => {
      await composeFixture(page, [0, 0, 255, 255], [255, 0, 0, 255]);
      if (scale.edge !== 'default') {
        await page.getByRole('slider', { name: 'Width of the top picture (% of the first)' }).press(scale.edge);
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-compose-scale-${scale.label}.png`));
      expect([image.width, image.height]).toEqual([8, 8]);
      expect(pixelAt(image, 0, 0)).toEqual(scale.corner);
      expect(pixelAt(image, 4, 4)).toEqual([255, 0, 0, 255]);
    });
  }

  test('image-compose parses zero, default, and partial opacity', async ({ page }, testInfo) => {
    await composeFixture(page, [0, 0, 255, 255], [255, 0, 0, 255]);
    const zero = page.getByRole('slider', { name: 'Opacity' });
    await zero.press('Home');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const invisible = await readPng(await download(page, testInfo, 'lane-a-compose-opacity-zero.png'));
    expect(pixelAt(invisible, 4, 4)).toEqual([0, 0, 255, 255]);

    await zero.press('End');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const full = await readPng(await download(page, testInfo, 'lane-a-compose-opacity-full.png'));
    expect(pixelAt(full, 4, 4)).toEqual([255, 0, 0, 255]);

    await zero.press('Home');
    for (let step = 0; step < 50; step += 1) {
      await zero.press('ArrowRight');
    }
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const half = await readPng(await download(page, testInfo, 'lane-a-compose-opacity-half.png'));
    expect(pixelAt(half, 4, 4)).toEqual([128, 0, 128, 255]);
  });

  test('image-compose explains an unreadable overlay', async ({ page }) => {
    await page.goto('/image-compose');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-base.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 0, 255, 255]) });
    await page.locator('[data-kind="secondFile"] input[type="file"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the picture to place on top did not open.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('image-compose explains when no overlay is selected', async ({ page }) => {
    await page.goto('/image-compose');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-base.png', mimeType: 'image/png', buffer: await solidPng(page, [0, 0, 255, 255]) });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('no picture was chosen to place on top.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const spriteInputs = async (page: Page) => [
    { name: 'lane-a-red.png', mimeType: 'image/png', buffer: await solidRectPng(page, 2, 2, [255, 0, 0, 255]) },
    { name: 'lane-a-green.png', mimeType: 'image/png', buffer: await solidRectPng(page, 1, 2, [0, 255, 0, 255]) },
    { name: 'lane-a-blue.png', mimeType: 'image/png', buffer: await solidRectPng(page, 2, 1, [0, 0, 255, 255]) },
  ];

  for (const outputFormat of ['CSS', 'JSON'] as const) {
    test(`sprite-sheet parses its image and ${outputFormat} frame coordinates`, async ({ page }, testInfo) => {
      await page.goto('/sprite-sheet');
      await page.locator('[data-test="file-input"]').setInputFiles(await spriteInputs(page));
      await page.getByRole('radiogroup', { name: 'Positions as' }).getByRole('radio', { name: outputFormat }).click();
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-sprite-${outputFormat.toLowerCase()}.png`));
      expect([image.width, image.height]).toEqual([4, 4]);
      expect(pixelAt(image, 0, 0)).toEqual([255, 0, 0, 255]);
      expect(pixelAt(image, 2, 0)).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 0, 2)).toEqual([0, 0, 255, 255]);
      const text = await page.locator('[data-test="result-text"] textarea').inputValue();
      if (outputFormat === 'JSON') {
        const parsed = JSON.parse(text) as { image: string; size: { width: number; height: number }; frames: Record<string, { x: number; y: number; width: number; height: number }> };
        expect(parsed.image).toMatch(/\.png$/);
        expect(parsed.size).toEqual({ width: 4, height: 4 });
        expect(parsed.frames).toEqual({
          'lane-a-red': { x: 0, y: 0, width: 2, height: 2 },
          'lane-a-green': { x: 2, y: 0, width: 1, height: 2 },
          'lane-a-blue': { x: 0, y: 2, width: 2, height: 1 },
        });
      }
      else {
        expect(text).toContain('.sprite-lane-a-red');
        expect(text).toContain('.sprite-lane-a-green');
        expect(text).toContain('.sprite-lane-a-blue');
        expect(text).toContain('background-position: -2px 0;');
        expect(text).toContain('background-position: 0 -2px;');
      }
    });
  }

  for (const columns of [
    { label: 'minimum', edge: 'Home' as const, size: [4, 4] },
    { label: 'default', edge: 'default' as const, size: [4, 4] },
    { label: 'one per row', edge: 'one' as const, size: [2, 6] },
    { label: 'maximum', edge: 'End' as const, size: [6, 2] },
  ]) {
    test(`sprite-sheet parses its ${columns.label} columns layout`, async ({ page }, testInfo) => {
      await page.goto('/sprite-sheet');
      await page.locator('[data-test="file-input"]').setInputFiles(await spriteInputs(page));
      const slider = page.getByRole('slider', { name: 'Pictures per row' });
      if (columns.edge === 'one') {
        await slider.press('Home');
        await slider.press('ArrowRight');
      }
      else if (columns.edge !== 'default') {
        await page.getByRole('slider', { name: 'Pictures per row' }).press(columns.edge);
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-sprite-columns-${columns.label}.png`));
      expect([image.width, image.height]).toEqual(columns.size);
    });
  }

  test('sprite-sheet parses maximum padding and both background states', async ({ page }, testInfo) => {
    await page.goto('/sprite-sheet');
    await page.locator('[data-test="file-input"]').setInputFiles(await spriteInputs(page));
    await page.getByRole('slider', { name: 'Pictures per row' }).press('Home');
    await page.getByRole('slider', { name: 'Space between pictures' }).press('End');
    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Color' }).click();
    await page.locator('[data-test="run"]').click();
    const colored = await readPng(await download(page, testInfo, 'lane-a-sprite-color-background.png'));
    expect([colored.width, colored.height]).toEqual([54, 54]);
    expect(pixelAt(colored, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(colored, 3, 0)).toEqual([255, 255, 255, 255]);

    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Transparent' }).click();
    await page.locator('[data-test="rerun"]').click();
    const transparent = await readPng(await download(page, testInfo, 'lane-a-sprite-transparent-background.png'));
    expect(pixelAt(transparent, 3, 0)).toEqual([0, 0, 0, 0]);
  });

  test('sprite-sheet explains an unreadable image', async ({ page }) => {
    await page.goto('/sprite-sheet');
    await page.locator('[data-test="file-input"]').setInputFiles([
      { name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
      { name: 'lane-a-good.png', mimeType: 'image/png', buffer: await solidPng(page, [255, 0, 0, 255]) },
    ]);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('meme-generator parses top and bottom caption pixels on the image', async ({ page }, testInfo) => {
    await page.goto('/meme-generator');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-meme.png', mimeType: 'image/png', buffer: await solidRectPng(page, 128, 128, [32, 32, 32, 255]) });
    await page.getByRole('textbox', { name: 'Top text' }).fill('Lane A title');
    await page.getByRole('textbox', { name: 'Bottom text' }).fill('Lane A footer');
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const rendered = await readPng(await download(page, testInfo, 'lane-a-captioned-meme-large.png'));
    const whitePixels = (top: number, bottom: number) => {
      let count = 0;
      for (let y = top; y < bottom; y += 1) {
        for (let x = 0; x < rendered.width; x += 1) {
          const pixel = pixelAt(rendered, x, y);
          if (pixel[0]! > 230 && pixel[1]! > 230 && pixel[2]! > 230) {
            count += 1;
          }
        }
      }
      return count;
    };
    expect([rendered.width, rendered.height]).toEqual([128, 128]);
    expect(whitePixels(0, 32)).toBeGreaterThan(0);
    expect(whitePixels(96, 128)).toBeGreaterThan(0);
    expect(whitePixels(48, 80)).toBe(0);
  });

  test('meme-generator explains when both captions are empty', async ({ page }) => {
    await page.goto('/meme-generator');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-meme.png', mimeType: 'image/png', buffer: await solidPng(page, [32, 32, 32, 255]) });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('there is no text to add.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const position of [
    { label: 'Top', band: 'top' },
    { label: 'Middle', band: 'middle' },
    { label: 'Bottom', band: 'bottom' },
    { label: 'Custom', band: 'middle' },
  ] as const) {
    test(`text-overlay places text at the ${position.label.toLowerCase()} position`, async ({ page }, testInfo) => {
      await page.goto('/text-overlay');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-text.png', mimeType: 'image/png', buffer: await solidRectPng(page, 128, 128, [32, 32, 32, 255]) });
      await page.getByRole('textbox', { name: 'Text' }).fill('Lane A');
      await selectOption(page, 'Position', position.label);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-text-${position.label.toLowerCase()}.png`));
      const countWhite = (top: number, bottom: number) => {
        let count = 0;
        for (let y = top; y < bottom; y += 1) {
          for (let x = 0; x < image.width; x += 1) {
            const pixel = pixelAt(image, x, y);
            if (pixel[0]! > 230 && pixel[1]! > 230 && pixel[2]! > 230) {
              count += 1;
            }
          }
        }
        return count;
      };
      expect([image.width, image.height]).toEqual([128, 128]);
      expect(countWhite(position.band === 'top' ? 0 : position.band === 'middle' ? 40 : 96, position.band === 'top' ? 32 : position.band === 'middle' ? 88 : 128)).toBeGreaterThan(0);
      if (position.band === 'top') {
        expect(countWhite(40, 88)).toBe(0);
        expect(countWhite(96, 128)).toBe(0);
      }
      else if (position.band === 'bottom') {
        expect(countWhite(0, 32)).toBe(0);
        expect(countWhite(40, 88)).toBe(0);
      }
      else {
        expect(countWhite(0, 32)).toBe(0);
        expect(countWhite(96, 128)).toBe(0);
      }
    });
  }

  test('text-overlay scales its lettering from the minimum through the default to the maximum font size', async ({ page }, testInfo) => {
    const whitePixelsFor = async (label: string, edge?: 'Home' | 'End') => {
      await page.goto('/text-overlay');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-text.png', mimeType: 'image/png', buffer: await solidRectPng(page, 128, 128, [32, 32, 32, 255]) });
      await page.getByRole('textbox', { name: 'Text' }).fill('Lane A');
      if (edge) {
        await page.getByRole('slider', { name: 'Text size (% of the width)' }).press(edge);
        await expect(page.locator('[data-test="run-status"]')).not.toContainText('Result ready');
      }
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const image = await readPng(await download(page, testInfo, `lane-a-text-size-${label}.png`));
      expect([image.width, image.height]).toEqual([128, 128]);
      let whitePixels = 0;
      for (let index = 0; index < image.pixels.length; index += 4) {
        if (image.pixels[index]! > 230 && image.pixels[index + 1]! > 230 && image.pixels[index + 2]! > 230) {
          whitePixels += 1;
        }
      }
      return whitePixels;
    };
    const minimum = await whitePixelsFor('minimum', 'Home');
    const fallback = await whitePixelsFor('default');
    const maximum = await whitePixelsFor('maximum', 'End');
    expect(minimum).toBeGreaterThan(0);
    expect(fallback).toBeGreaterThan(minimum);
    expect(maximum).toBeGreaterThan(fallback);
    expect(maximum).toBeGreaterThan(20);
  });

  test('text-overlay paints the optional background box', async ({ page }, testInfo) => {
    await page.goto('/text-overlay');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-text.png', mimeType: 'image/png', buffer: await solidRectPng(page, 128, 128, [200, 200, 200, 255]) });
    await page.getByRole('textbox', { name: 'Text' }).fill('Lane A');
    await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const plain = await readPng(await download(page, testInfo, 'lane-a-text-no-box.png'));

    await page.locator('.vk-adv-head').click();
    await page.getByRole('checkbox', { name: 'Box behind the text' }).check();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const boxed = await readPng(await download(page, testInfo, 'lane-a-text-box.png'));
    const countDark = (image: { width: number; height: number; pixels: number[] }) => {
      let count = 0;
      for (let y = 0; y < image.height; y += 1) {
        for (let x = 0; x < image.width; x += 1) {
          const pixel = pixelAt(image, x, y);
          if (pixel[0]! < 120 && pixel[1]! < 120 && pixel[2]! < 120) {
            count += 1;
          }
        }
      }
      return count;
    };
    expect(countDark(plain)).toBe(0);
    expect(countDark(boxed)).toBeGreaterThan(0);
  });

  test('text-overlay explains when no text is entered', async ({ page }) => {
    await page.goto('/text-overlay');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-text.png', mimeType: 'image/png', buffer: await solidPng(page, [32, 32, 32, 255]) });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('there is no text to add.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  const collageInputs = async (page: Page, first: { width: number; height: number }, second: { width: number; height: number }) => [
    { name: 'lane-a-red.png', mimeType: 'image/png', buffer: await solidRectPng(page, first.width, first.height, [255, 0, 0, 255]) },
    { name: 'lane-a-blue.png', mimeType: 'image/png', buffer: await solidRectPng(page, second.width, second.height, [0, 0, 255, 255]) },
  ];

  for (const ratio of [
    { label: 'Square (1:1)', width: 1, height: 1 },
    { label: '4:3', width: 4, height: 3 },
    { label: '3:2', width: 3, height: 2 },
    { label: 'Wide (16:9)', width: 16, height: 9 },
    { label: 'Tall (3:4)', width: 3, height: 4 },
    { label: 'Tall (2:3)', width: 2, height: 3 },
    { label: 'Vertical (9:16)', width: 9, height: 16 },
  ] as const) {
    test(`image-collage parses its ${ratio.label} cell ratio`, async ({ page }, testInfo) => {
      await page.goto('/image-collage');
      await page.locator('[data-test="file-input"]').setInputFiles(await collageInputs(page, { width: 4, height: 2 }, { width: 2, height: 4 }));
      await page.locator('.vk-adv-head').click();
      await page.getByRole('spinbutton', { name: 'Width of each picture' }).fill('50');
      await selectOption(page, 'Shape of each picture', ratio.label);
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-collage-${ratio.label.replace(/[^a-z0-9]+/gi, '-')}.png`));
      expect([image.width, image.height]).toEqual([136, Math.round((50 * ratio.height) / ratio.width) + 24]);
      expect(pixelAt(image, 12, 12)).toEqual([255, 0, 0, 255]);
      expect(pixelAt(image, 74, 12)).toEqual([0, 0, 255, 255]);
    });
  }

  for (const columns of [
    { label: 'minimum', edge: 'Home' as const, size: [74, 136] },
    { label: 'maximum', edge: 'End' as const, size: [136, 74] },
  ]) {
    test(`image-collage parses its ${columns.label} column count`, async ({ page }, testInfo) => {
      await page.goto('/image-collage');
      await page.locator('[data-test="file-input"]').setInputFiles(await collageInputs(page, { width: 8, height: 8 }, { width: 8, height: 8 }));
      await page.locator('.vk-adv-head').click();
      await page.getByRole('spinbutton', { name: 'Width of each picture' }).fill('50');
      await page.getByRole('slider', { name: 'Pictures per row' }).press(columns.edge);
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-collage-columns-${columns.label}.png`));
      expect([image.width, image.height]).toEqual(columns.size);
    });
  }

  for (const gap of [
    { label: 'minimum', edge: 'Home' as const, size: [100, 50] },
    { label: 'default', edge: 'default' as const, size: [136, 74] },
    { label: 'maximum', edge: 'End' as const, size: [400, 250] },
  ]) {
    test(`image-collage parses its ${gap.label} gap size`, async ({ page }, testInfo) => {
      await page.goto('/image-collage');
      await page.locator('[data-test="file-input"]').setInputFiles(await collageInputs(page, { width: 8, height: 8 }, { width: 8, height: 8 }));
      await page.locator('.vk-adv-head').click();
      await page.getByRole('spinbutton', { name: 'Width of each picture' }).fill('50');
      if (gap.edge !== 'default') {
        await page.getByRole('slider', { name: 'Space between pictures' }).press(gap.edge);
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const image = await readPng(await download(page, testInfo, `lane-a-collage-gap-${gap.label}.png`));
      expect([image.width, image.height]).toEqual(gap.size);
    });
  }

  test('image-collage parses cover and contain with transparent background', async ({ page }, testInfo) => {
    await page.goto('/image-collage');
    await page.locator('[data-test="file-input"]').setInputFiles(await collageInputs(page, { width: 4, height: 2 }, { width: 2, height: 4 }));
    await page.locator('.vk-adv-head').click();
    await page.getByRole('spinbutton', { name: 'Width of each picture' }).fill('50');
    await page.getByRole('slider', { name: 'Space between pictures' }).press('Home');
    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Transparent' }).click();
    await page.getByRole('radiogroup', { name: 'How a picture fills its place' }).getByRole('radio', { name: 'Fit inside' }).click();
    await page.locator('[data-test="run"]').click();
    const contain = await readPng(await download(page, testInfo, 'lane-a-collage-contain.png'));
    expect([contain.width, contain.height]).toEqual([100, 50]);
    expect(pixelAt(contain, 1, 1)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(contain, 25, 25)).toEqual([255, 0, 0, 255]);
    await page.getByRole('radiogroup', { name: 'How a picture fills its place' }).getByRole('radio', { name: 'Fill (cuts the edges)' }).click();
    await page.locator('[data-test="rerun"]').click();
    const cover = await readPng(await download(page, testInfo, 'lane-a-collage-cover.png'));
    expect(pixelAt(cover, 1, 1)).toEqual([255, 0, 0, 255]);
  });

  test('image-collage explains an unreadable image', async ({ page }) => {
    await page.goto('/image-collage');
    await page.locator('[data-test="file-input"]').setInputFiles([
      { name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
      { name: 'lane-a-good.png', mimeType: 'image/png', buffer: await solidPng(page, [255, 0, 0, 255]) },
    ]);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const threshold of [
    { label: 'minimum', edge: 'Home' as const },
    { label: 'default', edge: 'default' as const },
    { label: 'maximum', edge: 'End' as const },
  ]) {
    test(`find-duplicate-images parses duplicate groups at its ${threshold.label} threshold`, async ({ page }, testInfo) => {
      await page.goto('/find-duplicate-images');
      const duplicate = await gradientPng(page, 'horizontal');
      await page.locator('[data-test="file-input"]').setInputFiles([
        { name: 'lane-a-first.png', mimeType: 'image/png', buffer: duplicate },
        { name: 'lane-a-copy.png', mimeType: 'image/png', buffer: duplicate },
        { name: 'lane-a-distinct.png', mimeType: 'image/png', buffer: await gradientPng(page, 'vertical') },
      ]);
      if (threshold.edge !== 'default') {
        await page.getByRole('slider', { name: 'How alike (0 = identical)' }).press(threshold.edge);
      }
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const text = (await download(page, testInfo, `lane-a-duplicates-${threshold.label}.txt`)).toString('utf8');
      expect(text).toContain('3 pictures checked.');
      expect(text).toContain('Group 1 (=)');
      expect(text).toContain('lane-a-first.png');
      expect(text).toContain('lane-a-copy.png');
      expect(text).not.toContain('lane-a-distinct.png');
    });
  }

  test('find-duplicate-images reports an unreadable file as skipped', async ({ page }, testInfo) => {
    await page.goto('/find-duplicate-images');
    await page.locator('[data-test="file-input"]').setInputFiles([
      { name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') },
      { name: 'lane-a-good.png', mimeType: 'image/png', buffer: await solidPng(page, [255, 0, 0, 255]) },
    ]);
    await page.locator('[data-test="run"]').click();
    const text = (await download(page, testInfo, 'lane-a-duplicates-skipped.txt')).toString('utf8');
    expect(text).toContain('1 picture checked.');
    expect(text).toContain('Could not open:');
    expect(text).toContain('lane-a-broken.png');
  });

  for (const format of [
    { label: 'WebP', target: MagickFormat.WebP, mime: 'image/webp' },
    { label: 'JPEG', target: MagickFormat.Jpeg, mime: 'image/jpeg' },
  ] as const) {
    for (const width of [
      { label: 'minimum', edge: 'Home' as const, value: 4, height: 2 },
      { label: 'default', edge: 'default' as const, value: 20, height: 10 },
      { label: 'maximum', edge: 'End' as const, value: 64, height: 32 },
    ]) {
      test(`lqip-placeholder parses ${format.label} at ${width.label} width`, async ({ page }, testInfo) => {
        await page.goto('/lqip-placeholder');
        await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-placeholder.png', mimeType: 'image/png', buffer: await solidRectPng(page, 64, 32, [30, 120, 220, 255]) });
        await page.getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: format.label, exact: true }).click();
        if (width.edge !== 'default') {
          await page.getByRole('slider', { name: 'Width of the tiny picture' }).press(width.edge);
        }
        await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
        const output = await download(page, testInfo, `lane-a-lqip-${format.label.toLowerCase()}-${width.label}.${format.label === 'WebP' ? 'webp' : 'jpg'}`);
        const image = await readMagick(output, format.target);
        expect([image.width, image.height]).toEqual([width.value, width.height]);
        const snippets = await page.locator('[data-test="result-text"] textarea').inputValue();
        expect(snippets).toContain(`width="64" height="32"`);
        expect(snippets).toContain(`data:${format.mime};base64,`);
      });
    }
  }

  test('lqip-placeholder parses its minimum and maximum quality bounds', async ({ page }, testInfo) => {
    const fixture = await noisyPng(page);
    const outputs: Buffer[] = [];
    for (const quality of [
      { label: 'minimum', edge: 'Home' },
      { label: 'maximum', edge: 'End' },
    ]) {
      await page.goto('/lqip-placeholder');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noisy-placeholder.png', mimeType: 'image/png', buffer: fixture.bytes });
      await page.getByRole('radiogroup', { name: 'Format' }).getByRole('radio', { name: 'WebP', exact: true }).click();
      await page.getByRole('slider', { name: 'Quality' }).press(quality.edge);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      const output = await download(page, testInfo, `lane-a-lqip-quality-${quality.label}.webp`);
      const image = await readMagick(output, MagickFormat.WebP);
      expect([image.width, image.height]).toEqual([20, 20]);
      outputs.push(output);
    }
    expect(outputs[1]!.length).toBeGreaterThan(outputs[0]!.length);
  });

  test('lqip-placeholder explains an unreadable image', async ({ page }) => {
    await page.goto('/lqip-placeholder');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'PNG', extension: 'png', type: 'image/png' as const, target: MagickFormat.Png, tolerance: 0 },
    { label: 'JPG', extension: 'jpg', type: 'image/jpeg' as const, target: MagickFormat.Jpeg, tolerance: 35 },
    { label: 'WebP', extension: 'webp', type: 'image/webp' as const, target: MagickFormat.WebP, tolerance: 35 },
  ]) {
    test(`image-compress keeps the parsed ${format.label} dimensions and marked pixels`, async ({ page }, testInfo) => {
      await page.goto('/image-compress');
      await page.locator('[data-test="file-input"]').setInputFiles({
        name: `lane-a-compress.${format.extension}`,
        mimeType: format.type,
        buffer: await compressionFixture(page, format.type),
      });
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-compress-output.${format.extension}`);
      const parsed = format.target === MagickFormat.Png ? await readPng(bytes) : await readMagick(bytes, format.target);
      expect([parsed.width, parsed.height]).toEqual([64, 64]);
      expectSamples(samplePixels(parsed, quadrantPoints), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], format.tolerance);
    });
  }

  test('image-compress parses the minimum and default file-size targets', async ({ page }, testInfo) => {
    const input = await noisyJpeg(page);
    const outputs: { bytes: Buffer; image: { width: number; height: number; pixels: number[] } }[] = [];
    for (const target of [
      { label: 'minimum', value: '0.1' },
      { label: 'default', value: '1' },
    ]) {
      await page.goto('/image-compress');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noisy.jpg', mimeType: 'image/jpeg', buffer: input });
      await page.getByRole('spinbutton', { name: 'Largest size per image (MB)' }).fill(target.value);
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-compressed-size-${target.label}.jpg`);
      const image = await readMagick(bytes, MagickFormat.Jpeg);
      expectShrunkSquare(image, bytes, Number(target.value));
      const points = [[1, 1], [3, 1], [1, 3], [3, 3]].map(([x, y]): [number, number] => [Math.floor((x! * image.width) / 4), Math.floor((y! * image.width) / 4)]);
      expectSamples(samplePixels(image, points), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], 45);
      outputs.push({ bytes, image });
    }
    expect(input.length).toBeGreaterThan(outputs[0]!.bytes.length);
    expect(outputs[1]!.bytes.length).toBeGreaterThan(outputs[0]!.bytes.length);
  });

  test('image-compress parses minimum, default and maximum quality without losing the markers', async ({ page }, testInfo) => {
    const input = await noisyJpeg(page);
    const source = await readMagick(input, MagickFormat.Jpeg);
    const outputs: { bytes: Buffer; image: { width: number; height: number; pixels: number[] } }[] = [];
    for (const quality of [
      { label: 'minimum', value: '10' },
      { label: 'default', value: '80' },
      { label: 'maximum', value: '100' },
    ]) {
      await page.goto('/image-compress');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-noisy.jpg', mimeType: 'image/jpeg', buffer: input });
      await page.getByRole('spinbutton', { name: 'Largest size per image (MB)' }).fill('1');
      await page.getByRole('spinbutton', { name: 'Quality (%)' }).fill(quality.value);
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-compressed-quality-${quality.label}.jpg`);
      const image = await readMagick(bytes, MagickFormat.Jpeg);
      expect([image.width, image.height]).toEqual([512, 512]);
      const points = [[1, 1], [3, 1], [1, 3], [3, 3]].map(([x, y]): [number, number] => [Math.floor((x! * image.width) / 4), Math.floor((y! * image.width) / 4)]);
      expectSamples(samplePixels(image, points), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], 45);
      outputs.push({ bytes, image });
    }
    const errorFromInput = (pixels: number[]) => pixels.reduce((sum, value, index) => index % 4 === 3 ? sum : sum + Math.abs(value - source.pixels[index]!), 0);
    expect(outputs[0]!.bytes.length).toBeLessThan(outputs[2]!.bytes.length);
    expect(errorFromInput(outputs[0]!.image.pixels)).toBeGreaterThan(errorFromInput(outputs[2]!.image.pixels));
  });

  for (const invalid of [
    { label: 'damaged PNG', name: 'lane-a-broken.png', type: 'image/png', bytes: Buffer.from('not a PNG'), message: 'Virki could not compress this image.' },
    { label: 'GIF', name: 'lane-a-animation.gif', type: 'image/gif', bytes: Buffer.from('GIF89a'), message: 'Virki does not compress GIF or SVG' },
    { label: 'SVG', name: 'lane-a-vector.svg', type: 'image/svg+xml', bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), message: 'Virki does not compress GIF or SVG' },
  ]) {
    test(`image-compress explains an invalid ${invalid.label}`, async ({ page }) => {
      await page.goto('/image-compress');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: invalid.name, mimeType: invalid.type, buffer: invalid.bytes });
      await page.locator('[data-test="run"]').click();
      await expect(page.locator('[data-test="run-alert"]')).toContainText(invalid.message);
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    });
  }

  // One test per model: all three together do not fit in one test's time on a shared runner.
  for (const model of [
    { label: 'Fast x2', key: 'fast', scale: 2 },
    { label: 'Quality x2', key: 'quality', scale: 2 },
    { label: 'Photo x4', key: 'photo', scale: 4 },
  ]) {
    test(`image-upscale parses the scale and marked colors of ${model.label}`, async ({ page }, testInfo) => {
      // The first run downloads the model (up to 54 MB) and then computes on a CPU-only runner.
      test.setTimeout(300_000);
      await page.goto('/image-upscale');
      await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-upscale.png', mimeType: 'image/png', buffer: await blockPng(page) });
      await page.getByRole('radiogroup', { name: 'Model' }).getByRole('radio', { name: model.label, exact: true }).click();
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      // The alert region is always in the page; only its text says something went wrong.
      await expect(page.locator('[data-test="download-one"]').or(page.locator('[data-test="run-alert"]').filter({ hasText: /\S/ })).first()).toBeVisible({ timeout: 240_000 });
      // A model failure shows its message here instead of a bare timeout.
      await expect(page.locator('[data-test="run-alert"]')).toHaveText('');
      const image = await readPng(await download(page, testInfo, `lane-a-upscale-${model.key}.png`));
      expect([image.width, image.height]).toEqual([64 * model.scale, 64 * model.scale]);
      const points = quadrantPoints.map(([x, y]) => [x * model.scale, y * model.scale] as [number, number]);
      expectSamples(samplePixels(image, points), [[255, 0, 0], [0, 255, 0], [0, 0, 255], [255, 255, 255]], 75);
    });
  }

  test('image-upscale explains an image above its pixel limit', async ({ page }) => {
    await page.goto('/image-upscale');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-too-large.png', mimeType: 'image/png', buffer: await solidRectPng(page, 633, 633, [10, 20, 30, 255]) });
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this picture is too big for the upscaler');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('image-upscale explains an unreadable image', async ({ page }) => {
    await page.goto('/image-upscale');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('sharpen-image parses the marked edge for both sharpening methods', async ({ page }, testInfo) => {
    const details = await runSharpen(page, testInfo, 'lane-a-sharpen-details.png');
    const edges = await runSharpen(page, testInfo, 'lane-a-sharpen-high-pass.png', { method: 'Sharpen edges' });
    expect([details.width, details.height]).toEqual([10, 5]);
    expect([edges.width, edges.height]).toEqual([10, 5]);
    expect(pixelAt(details, 4, 2)[0]).toBeLessThan(80);
    expect(pixelAt(details, 5, 2)[0]).toBeGreaterThan(160);
    expect(pixelAt(edges, 5, 2)[0]).toBeGreaterThan(160);
    expect(pixelAt(details, 0, 2)).toEqual([80, 80, 80, 255]);
  });

  test('sharpen-image parses minimum, default and maximum unsharp amount', async ({ page }, testInfo) => {
    const minimum = await runSharpen(page, testInfo, 'lane-a-sharpen-amount-minimum.png', { amount: 'minimum' });
    const standard = await runSharpen(page, testInfo, 'lane-a-sharpen-amount-default.png');
    const maximum = await runSharpen(page, testInfo, 'lane-a-sharpen-amount-maximum.png', { amount: 'maximum' });
    const brightEdge = (image: { width: number; pixels: number[] }) => pixelAt(image, 5, 2)[0]!;
    expect([minimum.width, minimum.height, standard.width, standard.height, maximum.width, maximum.height]).toEqual([10, 5, 10, 5, 10, 5]);
    expect(brightEdge(minimum)).toBe(160);
    expect(brightEdge(standard)).toBeGreaterThan(160);
    expect(brightEdge(maximum)).toBeGreaterThan(brightEdge(standard));
  });

  test('sharpen-image parses minimum, default and maximum radius and threshold', async ({ page }, testInfo) => {
    const radiusMinimum = await runSharpen(page, testInfo, 'lane-a-sharpen-radius-minimum.png', { radius: 'minimum' });
    const radiusDefault = await runSharpen(page, testInfo, 'lane-a-sharpen-radius-default.png');
    const radiusMaximum = await runSharpen(page, testInfo, 'lane-a-sharpen-radius-maximum.png', { radius: 'maximum' });
    const thresholdDefault = await runSharpen(page, testInfo, 'lane-a-sharpen-threshold-default.png');
    const thresholdMaximum = await runSharpen(page, testInfo, 'lane-a-sharpen-threshold-maximum.png', { threshold: 'maximum' });
    const brightEdge = (image: { width: number; pixels: number[] }) => pixelAt(image, 5, 2)[0]!;
    expect(brightEdge(radiusMinimum)).toBeGreaterThan(160);
    expect(brightEdge(radiusDefault)).toBeGreaterThan(160);
    expect(brightEdge(radiusMaximum)).toBeGreaterThan(brightEdge(radiusMinimum));
    expect(brightEdge(thresholdDefault)).toBeGreaterThan(160);
    expect(pixelAt(thresholdMaximum, 4, 2)).toEqual([80, 80, 80, 255]);
    expect(pixelAt(thresholdMaximum, 5, 2)).toEqual([160, 160, 160, 255]);
  });

  test('sharpen-image parses high-pass strength and both filter sizes', async ({ page }, testInfo) => {
    const strengthMinimum = await runSharpen(page, testInfo, 'lane-a-sharpen-strength-minimum.png', { method: 'Sharpen edges', strength: 'minimum' });
    const strengthDefault = await runSharpen(page, testInfo, 'lane-a-sharpen-strength-default.png', { method: 'Sharpen edges' });
    const strengthMaximum = await runSharpen(page, testInfo, 'lane-a-sharpen-strength-maximum.png', { method: 'Sharpen edges', strength: 'maximum' });
    const fine = await runSharpen(page, testInfo, 'lane-a-sharpen-kernel-fine.png', { method: 'Sharpen edges', kernelSize: 'Fine' });
    const wide = await runSharpen(page, testInfo, 'lane-a-sharpen-kernel-wide.png', { method: 'Sharpen edges', kernelSize: 'Wide' });
    const brightEdge = (image: { width: number; pixels: number[] }) => pixelAt(image, 5, 2)[0]!;
    expect(brightEdge(strengthMinimum)).toBe(160);
    expect(brightEdge(strengthDefault)).toBeGreaterThan(160);
    expect(brightEdge(strengthMaximum)).toBeGreaterThan(brightEdge(strengthDefault));
    expect([fine.width, fine.height, wide.width, wide.height]).toEqual([10, 5, 10, 5]);
    expect(brightEdge(wide)).toBeGreaterThan(brightEdge(fine));
  });

  test('sharpen-image explains an unreadable image', async ({ page }) => {
    await page.goto('/sharpen-image');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('transparency-fixer parses the minimum, default and maximum fringe cleanup', async ({ page }, testInfo) => {
    const minimum = await runTransparencyFixer(page, testInfo, 'lane-a-transparency-minimum.png', 'minimum');
    const standard = await runTransparencyFixer(page, testInfo, 'lane-a-transparency-default.png');
    const maximum = await runTransparencyFixer(page, testInfo, 'lane-a-transparency-maximum.png', 'maximum');
    expect([minimum.width, minimum.height, standard.width, standard.height, maximum.width, maximum.height]).toEqual([5, 1, 5, 1, 5, 1]);
    expect(Array.from({ length: 5 }, (_, x) => pixelAt(minimum, x, 0))).toEqual([
      [255, 0, 0, 255], [255, 255, 255, 128], [255, 255, 255, 10], [50, 60, 70, 250], [0, 0, 0, 0],
    ]);
    expect(pixelAt(standard, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(standard, 1, 0)[0]).toBe(255);
    expect(pixelAt(standard, 1, 0)[1]).toBeLessThan(255);
    expect(pixelAt(standard, 1, 0)[3]).toBe(128);
    expect(pixelAt(standard, 2, 0)[3]).toBe(0);
    expect(pixelAt(standard, 3, 0)[3]).toBe(255);
    expect(pixelAt(standard, 4, 0)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(maximum, 1, 0)).toEqual([255, 0, 0, 128]);
    expect(pixelAt(maximum, 2, 0)[3]).toBe(0);
    expect(pixelAt(maximum, 3, 0)[3]).toBe(255);
    expect(pixelAt(maximum, 4, 0)).toEqual([0, 0, 0, 0]);
  });

  test('transparency-fixer explains an unreadable image', async ({ page }) => {
    await page.goto('/transparency-fixer');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const ratio of [
    { label: 'Square (1:1)', width: 1, height: 1, custom: false },
    { label: '4:3', width: 4, height: 3, custom: false },
    { label: '3:2', width: 3, height: 2, custom: false },
    { label: 'Wide (16:9)', width: 16, height: 9, custom: false },
    { label: '4:5', width: 4, height: 5, custom: false },
    { label: '3:4', width: 3, height: 4, custom: false },
    { label: '2:3', width: 2, height: 3, custom: false },
    { label: 'Vertical (9:16)', width: 9, height: 16, custom: false },
    { label: 'My own', width: 16, height: 9, custom: true },
  ]) {
    test(`smart-crop parses its ${ratio.label} shape and keeps the marked detail`, async ({ page }, testInfo) => {
      const image = await runSmartCrop(page, testInfo, `lane-a-smart-crop-${ratio.width}x${ratio.height}.png`, {
        ratio: ratio.label,
        ...(ratio.custom ? { customRatio: [ratio.width, ratio.height] as [number, number] } : {}),
      });
      expect(Math.abs(image.width / image.height - ratio.width / ratio.height)).toBeLessThan(0.05);
      let markerPixels = 0;
      for (let index = 0; index < image.pixels.length; index += 4) {
        const red = image.pixels[index]!;
        const green = image.pixels[index + 1]!;
        const blue = image.pixels[index + 2]!;
        if ((red > 180 && green > 70 && green < 170 && blue < 120) || (blue > 160 && red < 80 && green < 100)) {
          markerPixels += 1;
        }
      }
      expect(markerPixels).toBeGreaterThan(100);
    });
  }

  test('smart-crop parses the selected output width and requested dimensions', async ({ page }, testInfo) => {
    const image = await runSmartCrop(page, testInfo, 'lane-a-smart-crop-width-80.png', { ratio: 'Square (1:1)', outputWidth: 80 });
    expect([image.width, image.height]).toEqual([80, 80]);
    expect(image.pixels.some((_, index) => index % 4 === 0 && image.pixels[index]! > 180)).toBe(true);
  });

  test('smart-crop explains an unreadable image', async ({ page }) => {
    await page.goto('/smart-crop');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  for (const format of [
    { label: 'PNG', type: 'image/png' as const, target: MagickFormat.Png, tolerance: 0 },
    { label: 'JPG', type: 'image/jpeg' as const, target: MagickFormat.Jpeg, tolerance: 18 },
    { label: 'WebP', type: 'image/webp' as const, target: MagickFormat.WebP, tolerance: 18 },
  ]) {
    test(`noise-removal keeps ${format.label} dimensions, clears a speck and preserves the edge`, async ({ page }, testInfo) => {
      await page.goto('/noise-removal');
      const input = await noiseRemovalFixture(page, format.type);
      const before = format.target === MagickFormat.Png ? await readPng(input) : await readMagick(input, format.target);
      await page.locator('[data-test="file-input"]').setInputFiles({ name: `lane-a-noise.${format.label.toLowerCase()}`, mimeType: format.type, buffer: input });
      await expect(page.locator('[data-test="run"]')).toBeEnabled();
      await page.locator('[data-test="run"]').click();
      const bytes = await download(page, testInfo, `lane-a-noise-${format.label.toLowerCase()}-output`);
      const after = format.target === MagickFormat.Png ? await readPng(bytes) : await readMagick(bytes, format.target);
      expect([after.width, after.height]).toEqual([32, 16]);
      const speckDistance = (image: { width: number; pixels: number[] }) => pixelAt(image, 4, 8).slice(0, 3).reduce((sum, value) => sum + Math.abs(value - 40), 0);
      expect(speckDistance(after)).toBeLessThan(speckDistance(before));
      expectSamples(samplePixels(after, [[15, 8], [16, 8], [0, 0]]), [[40, 40, 40], [200, 200, 200], [40, 40, 40]], format.tolerance);
    });
  }

  for (const strength of [
    { label: 'minimum', value: 'minimum' as const, speck: [80, 80, 80, 255] },
    { label: 'default', value: undefined, speck: [40, 40, 40, 255] },
    { label: 'maximum', value: 'maximum' as const, speck: [40, 40, 40, 255] },
  ]) {
    test(`noise-removal parses the ${strength.label} median strength and keeps the straight edge`, async ({ page }, testInfo) => {
      const image = await runNoiseRemoval(page, testInfo, `lane-a-noise-strength-${strength.label}.png`, {
        method: 'Remove specks',
        strength: strength.value,
        colorNoise: 'minimum',
      });
      expect([image.width, image.height]).toEqual([32, 16]);
      expect(pixelAt(image, 4, 8)).toEqual(strength.speck);
      expect(pixelAt(image, 15, 8)).toEqual([40, 40, 40, 255]);
      expect(pixelAt(image, 16, 8)).toEqual([200, 200, 200, 255]);
      expect(pixelAt(image, 0, 0)).toEqual([40, 40, 40, 255]);
    });
  }

  test('noise-removal detail protection keeps a stronger edge with Keep edges', async ({ page }, testInfo) => {
    const fixture = await noiseRemovalFixture(page, 'image/png', [100, 150]);
    const lowDetail = await runNoiseRemoval(page, testInfo, 'lane-a-noise-detail-low.png', { method: 'Keep edges', strength: 'maximum', detail: 'minimum', colorNoise: 'minimum', fixture });
    const highDetail = await runNoiseRemoval(page, testInfo, 'lane-a-noise-detail-high.png', { method: 'Keep edges', strength: 'maximum', detail: 'maximum', colorNoise: 'minimum', fixture });
    const distance = (value: number, target: number) => Math.abs(value - target);
    expect(distance(pixelAt(highDetail, 15, 8)[0]!, 100)).toBeLessThan(distance(pixelAt(lowDetail, 15, 8)[0]!, 100));
    expect(pixelAt(highDetail, 15, 8)[0]).toBeLessThan(110);
    expect(pixelAt(highDetail, 16, 8)[0]).toBeGreaterThan(140);
  });

  test('noise-removal parses minimum, default and maximum color-speckle removal', async ({ page }, testInfo) => {
    const minimum = await runNoiseRemoval(page, testInfo, 'lane-a-noise-color-minimum.png', { strength: 'minimum', colorNoise: 'minimum' });
    const standard = await runNoiseRemoval(page, testInfo, 'lane-a-noise-color-default.png', { strength: 'minimum' });
    const maximum = await runNoiseRemoval(page, testInfo, 'lane-a-noise-color-maximum.png', { strength: 'minimum', colorNoise: 'maximum' });
    const chroma = (image: { width: number; pixels: number[] }) => {
      const [red, , blue] = pixelAt(image, 10, 8);
      return Math.abs(red! - blue!);
    };
    expect(chroma(minimum)).toBe(80);
    expect(chroma(standard)).toBeLessThan(chroma(minimum));
    expect(chroma(maximum)).toBeLessThan(chroma(standard));
    expect(pixelAt(maximum, 0, 0)).toEqual([40, 40, 40, 255]);
  });

  test('noise-removal explains an unreadable image', async ({ page }) => {
    await page.goto('/noise-removal');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    // The same words are on screen and in the screen reader alert.
      await expect(page.getByText('this file did not open as an image.').first()).toBeVisible();
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('content-aware-resize parses the smaller width and preserves the marked feature', async ({ page }, testInfo) => {
    await page.goto('/content-aware-resize');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-feature.png', mimeType: 'image/png', buffer: await seamImage(page) });
    await page.getByRole('spinbutton', { name: 'New width' }).fill('8');
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-content-aware-width.png'));
    expect([image.width, image.height]).toEqual([8, 4]);
    for (let y = 0; y < image.height; y += 1) {
      const redPixels = Array.from({ length: image.width }, (_, x) => pixelAt(image, x, y))
        .filter((pixel) => pixel[0] === 255 && pixel[1] === 0 && pixel[2] === 0 && pixel[3] === 255);
      expect(redPixels).toHaveLength(2);
    }
  });

  test('content-aware-resize parses a height-only target and keeps the marked feature', async ({ page }, testInfo) => {
    await page.goto('/content-aware-resize');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-feature.png', mimeType: 'image/png', buffer: await seamImage(page) });
    await page.getByRole('spinbutton', { name: 'New height' }).fill('2');
    await expect(page.getByRole('spinbutton', { name: 'New width' })).toHaveValue('0');
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-content-aware-height.png'));
    expect([image.width, image.height]).toEqual([10, 2]);
    for (let y = 0; y < image.height; y += 1) {
      const redPixels = Array.from({ length: image.width }, (_, x) => pixelAt(image, x, y))
        .filter((pixel) => pixel[0] === 255 && pixel[1] === 0 && pixel[2] === 0 && pixel[3] === 255);
      expect(redPixels).toHaveLength(2);
    }
  });

  test('content-aware-resize parses width and height together and keeps the marked feature', async ({ page }, testInfo) => {
    await page.goto('/content-aware-resize');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-feature.png', mimeType: 'image/png', buffer: await seamImage(page) });
    await page.getByRole('spinbutton', { name: 'New width' }).fill('8');
    await page.getByRole('spinbutton', { name: 'New height' }).fill('2');
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
    const image = await readPng(await download(page, testInfo, 'lane-a-content-aware-both.png'));
    expect([image.width, image.height]).toEqual([8, 2]);
    for (let y = 0; y < image.height; y += 1) {
      const redPixels = Array.from({ length: image.width }, (_, x) => pixelAt(image, x, y))
        .filter((pixel) => pixel[0] === 255 && pixel[1] === 0 && pixel[2] === 0 && pixel[3] === 255);
      expect(redPixels).toHaveLength(2);
    }
  });

  test('content-aware-resize explains when both target dimensions are left at zero', async ({ page }) => {
    await page.goto('/content-aware-resize');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-feature.png', mimeType: 'image/png', buffer: await seamImage(page) });
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('no new size was given.');
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('content-aware-resize explains an unreadable image', async ({ page }) => {
    await page.goto('/content-aware-resize');
    await page.locator('[data-test="file-input"]').setInputFiles({ name: 'lane-a-broken.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });
});

// Option values the cases above leave at their default: colours, extra ranges and bounds.
async function pickColor(page: Page, label: string, hex: string) {
  await page.getByRole('button', { name: label }).click();
  const field = page.locator('.n-color-picker-panel:visible input').last();
  await field.fill(hex);
  await field.press('Enter');
  await page.mouse.click(5, 5);
  await expect(page.locator('.n-color-picker-panel:visible')).toHaveCount(0);
}

async function openImage(page: Page, tool: string, ...buffers: Buffer[]) {
  await page.goto(`/${tool}`);
  await page.locator('[data-test="file-input"]').setInputFiles(buffers.map((buffer, index) => ({ name: `lane-a-gap-${index}.png`, mimeType: 'image/png', buffer })));
}

/** A live tool redraws after each change, so the download is read again until it shows the new setting. */
async function expectImage(page: Page, testInfo: TestInfo, check: (image: { width: number; height: number; pixels: number[] }) => void) {
  await expect(async () => {
    check(await readPng(await download(page, testInfo, 'lane-a-gap-output.png')));
  }).toPass();
}

async function runTool(page: Page) {
  await expect(page.locator('[data-test="run"]')).toBeEnabled();
  await page.locator('[data-test="run"]').click();
}

/** Waits for a slow model run to either offer its download or announce a failure, then checks it succeeded. */
async function waitForRun(page: Page, timeout: number) {
  await expect(page.locator('[data-test="download-one"]').or(page.locator('[data-test="run-alert"]').filter({ hasText: /\S/ })).first()).toBeVisible({ timeout });
  await expect(page.locator('[data-test="run-alert"]')).toHaveText('');
}

function countColor(image: { pixels: number[] }, match: (r: number, g: number, b: number) => boolean) {
  let count = 0;
  for (let i = 0; i < image.pixels.length; i += 4) {
    if (match(image.pixels[i]!, image.pixels[i + 1]!, image.pixels[i + 2]!)) {
      count += 1;
    }
  }
  return count;
}

function colorBox(image: { width: number; pixels: number[] }, match: (r: number, g: number, b: number) => boolean) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < image.pixels.length; i += 4) {
    if (match(image.pixels[i]!, image.pixels[i + 1]!, image.pixels[i + 2]!)) {
      xs.push((i / 4) % image.width);
      ys.push(Math.floor(i / 4 / image.width));
    }
  }
  expect(xs.length).toBeGreaterThan(0);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

const isRed = (r: number, g: number, b: number) => r > 160 && g < 100 && b < 100;
const isGreen = (r: number, g: number, b: number) => g > 160 && r < 100 && b < 100;

test.describe('Lane A native image tools: remaining option values', () => {
  test('duotone applies chosen shadow and highlight colours', async ({ page }, testInfo) => {
    await openImage(page, 'duotone', await grayPng(page));
    await pickColor(page, 'Color for the dark parts', '#00ff00');
    await pickColor(page, 'Color for the light parts', '#ff0000');
    await expectImage(page, testInfo, (image) => {
      expect(pixelAt(image, 0, 0)).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 2, 0)).toEqual([255, 0, 0, 255]);
    });
  });

  test('image-pad applies a chosen colour and the widest and tallest own shapes', async ({ page }, testInfo) => {
    await openImage(page, 'image-pad', await solidPng(page, [0, 255, 0, 255]));
    await selectOption(page, 'Shape', 'Wide (16:9)');
    await pickColor(page, 'Color', '#ff00ff');
    await expectImage(page, testInfo, (image) => {
      expect(pixelAt(image, 0, 0)).toEqual([255, 0, 255, 255]);
    });
    await selectOption(page, 'Shape', 'My own');
    await page.locator('.vk-adv-head').click();
    for (const [width, height, size] of [[100, 1, [800, 8]], [1, 100, [8, 800]]] as const) {
      await page.getByRole('spinbutton', { name: 'My shape: width' }).fill(String(width));
      await page.getByRole('spinbutton', { name: 'My shape: height' }).fill(String(height));
      await expectImage(page, testInfo, (image) => {
        expect([image.width, image.height]).toEqual(size);
        expect(pixelAt(image, 0, 0)).toEqual([255, 0, 255, 255]);
      });
    }
  });

  test('image-opacity applies a chosen background colour', async ({ page }, testInfo) => {
    await openImage(page, 'image-opacity', await fixturePng(page));
    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Color', exact: true }).click();
    await pickColor(page, 'Background color', '#00ff00');
    await expectImage(page, testInfo, (image) => {
      expectSamples(image.pixels, [[128, 127, 0], [128, 127, 0], [128, 127, 0], [0, 127, 128]], 1);
    });
  });

  test('image-border applies a chosen border colour', async ({ page }, testInfo) => {
    await openImage(page, 'image-border', await solidPng(page, [0, 255, 0, 255]));
    await pickColor(page, 'Border color', '#ff00ff');
    await expectImage(page, testInfo, (image) => {
      expect(pixelAt(image, 0, 0)).toEqual([255, 0, 255, 255]);
      expect(pixelAt(image, 24, 24)).toEqual([0, 255, 0, 255]);
    });
  });

  test('circle-crop applies the corner roundness bounds, ring colour and largest size', async ({ page }, testInfo) => {
    await openImage(page, 'circle-crop', await blockPng(page));
    await page.getByRole('radiogroup', { name: 'Shape' }).getByRole('radio', { name: 'Rounded square', exact: true }).click();
    const radius = page.getByRole('slider', { name: 'Roundness of the corners (%)' });
    await radius.press('Home');
    await expectImage(page, testInfo, (image) => expect(pixelAt(image, 0, 0)[3]).toBe(255));
    await radius.press('End');
    await expectImage(page, testInfo, (image) => expect(pixelAt(image, 0, 16)[3]).toBe(0));
    // Square corners again, so the ring covers the edge pixel completely.
    await radius.press('Home');
    await page.locator('.vk-adv-head').click();
    await page.getByRole('slider', { name: 'Ring width' }).press('ArrowRight');
    await page.getByRole('slider', { name: 'Ring width' }).press('ArrowRight');
    await pickColor(page, 'Ring color', '#ff00ff');
    await expectImage(page, testInfo, (image) => expect(pixelAt(image, 32, 0)).toEqual([255, 0, 255, 255]));
    await page.getByRole('spinbutton', { name: 'Size of the result' }).fill('4096');
    await expect(async () => {
      expect(pngDimensions(await download(page, testInfo, 'lane-a-gap-largest.png'))).toEqual([4096, 4096]);
    }).toPass();
  });

  test('image-transparent erases a chosen colour', async ({ page }, testInfo) => {
    await openImage(page, 'image-transparent', await transparencyPng(page));
    await pickColor(page, 'Color to erase', '#000000');
    await expectImage(page, testInfo, (image) => {
      expect([0, 1, 2, 3, 4].map((x) => pixelAt(image, x, 0)[3])).toEqual([255, 255, 0, 255, 255]);
    });
  });

  test('image-change-colors swaps a chosen colour for another', async ({ page }, testInfo) => {
    await openImage(page, 'image-change-colors', await changeColorPng(page));
    await pickColor(page, 'Color to replace', '#0000ff');
    await pickColor(page, 'New color', '#ff0000');
    await expectImage(page, testInfo, (image) => {
      expect([0, 1, 2].map((x) => pixelAt(image, x, 0))).toEqual([[255, 255, 255, 255], [250, 255, 255, 255], [255, 0, 0, 255]]);
    });
  });

  test('beautify-screenshot applies own colours at the lowest, a quarter and the highest direction', async ({ page }, testInfo) => {
    await openImage(page, 'beautify-screenshot', await solidPng(page, [0, 255, 0, 255]));
    await selectOption(page, 'Background', 'My colors');
    await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
    await page.locator('.vk-adv-head').click();
    await pickColor(page, 'First color', '#ff0000');
    await pickColor(page, 'Second color', '#0000ff');
    const angle = page.getByRole('slider', { name: 'Direction of the gradient' });
    // 0 and 360 degrees run from bottom to top; 90 degrees runs from left to right.
    for (const [key, steps, first, last] of [['Home', 0, 'blue', 'red'], ['Home', 90, 'red', 'blue'], ['End', 0, 'blue', 'red']] as const) {
      await angle.press(key);
      for (let step = 0; step < steps; step += 1) {
        await angle.press('ArrowRight');
      }
      await expectImage(page, testInfo, (image) => {
        for (const [point, color] of [[0, first], [9, last]] as const) {
          const [red, , blue] = pixelAt(image, point, point);
          expect(color === 'red' ? red! - blue! : blue! - red!).toBeGreaterThan(200);
        }
      });
    }
  });

  test('stitch-images applies a chosen background colour', async ({ page }, testInfo) => {
    await openImage(page, 'stitch-images', await solidRectPng(page, 4, 2, [255, 0, 0, 255]), await solidRectPng(page, 2, 4, [0, 0, 255, 255]));
    await page.getByRole('radiogroup', { name: 'Sizes' }).getByRole('radio', { name: 'Keep each size' }).click();
    await pickColor(page, 'Background color', '#ff00ff');
    await runTool(page);
    await expectImage(page, testInfo, (image) => expect(pixelAt(image, 0, 0)).toEqual([255, 0, 255, 255]));
  });

  test('sprite-sheet applies a chosen background colour', async ({ page }, testInfo) => {
    await openImage(page, 'sprite-sheet', await solidRectPng(page, 2, 2, [255, 0, 0, 255]), await solidRectPng(page, 1, 2, [0, 255, 0, 255]));
    await page.getByRole('slider', { name: 'Pictures per row' }).press('Home');
    await page.getByRole('slider', { name: 'Space between pictures' }).press('End');
    await page.getByRole('radiogroup', { name: 'Background' }).getByRole('radio', { name: 'Color' }).click();
    await pickColor(page, 'Background color', '#ff00ff');
    await runTool(page);
    await expectImage(page, testInfo, (image) => expect(pixelAt(image, 3, 0)).toEqual([255, 0, 255, 255]));
  });

  test('image-collage applies a chosen colour, the cell size bounds and the largest rounding', async ({ page }, testInfo) => {
    await openImage(page, 'image-collage', await solidPng(page, [255, 0, 0, 255]), await solidPng(page, [0, 0, 255, 255]));
    await pickColor(page, 'Background color', '#00ff00');
    await page.locator('.vk-adv-head').click();
    const cell = page.getByRole('spinbutton', { name: 'Width of each picture' });
    await cell.fill('50');
    await page.getByRole('slider', { name: 'Rounded corners' }).press('End');
    await runTool(page);
    await expectImage(page, testInfo, (image) => {
      expect(pixelAt(image, 0, 0)).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 12, 12)).toEqual([0, 255, 0, 255]);
      expect(pixelAt(image, 37, 37)).toEqual([255, 0, 0, 255]);
    });
    // Three per row is capped at the two pictures: 2 cells and 3 gaps of 12.
    await cell.fill('2000');
    await page.locator('[data-test="rerun"]').click();
    await expect(async () => {
      expect(pngDimensions(await download(page, testInfo, 'lane-a-gap-collage.png'))).toEqual([4036, 2024]);
    }).toPass();
  });

  test('image-compose moves a custom overlay to both ends of each axis', async ({ page }, testInfo) => {
    await composeFixture(page, [0, 0, 255, 255], [255, 0, 0, 255]);
    await selectOption(page, 'Position', 'Custom');
    await page.locator('.vk-adv-head').click();
    for (const [x, y, red, blue] of [['Home', 'Home', [0, 0], [7, 7]], ['End', 'Home', [7, 0], [0, 7]], ['Home', 'End', [0, 7], [7, 0]], ['End', 'End', [7, 7], [0, 0]]] as const) {
      await page.getByRole('slider', { name: 'Horizontal place (%)' }).press(x);
      await page.getByRole('slider', { name: 'Vertical place (%)' }).press(y);
      await expectImage(page, testInfo, (image) => {
        expect(pixelAt(image, red[0], red[1])).toEqual([255, 0, 0, 255]);
        expect(pixelAt(image, blue[0], blue[1])).toEqual([0, 0, 255, 255]);
      });
    }
  });

  test('meme-generator applies text and outline colours and both text size bounds', async ({ page }, testInfo) => {
    await openImage(page, 'meme-generator', await solidRectPng(page, 128, 128, [32, 32, 32, 255]));
    await page.getByRole('textbox', { name: 'Top text' }).fill('AAA');
    await pickColor(page, 'Text color', '#ff0000');
    await pickColor(page, 'Outline color', '#00ff00');
    const size = page.getByRole('slider', { name: 'Text size (% of the width)' });
    await size.press('End');
    let largest = 0;
    await expectImage(page, testInfo, (image) => {
      expect(countColor(image, isRed)).toBeGreaterThan(0);
      expect(countColor(image, isGreen)).toBeGreaterThan(0);
      const box = colorBox(image, isGreen);
      largest = box.bottom - box.top;
      expect(largest).toBeGreaterThan(15);
    });
    await size.press('Home');
    await expectImage(page, testInfo, (image) => {
      const box = colorBox(image, isGreen);
      expect(box.bottom - box.top).toBeLessThan(largest);
    });
  });

  test('text-overlay applies text colour, every font and the box colour', async ({ page }, testInfo) => {
    await openImage(page, 'text-overlay', await solidRectPng(page, 128, 128, [200, 200, 200, 255]));
    await page.getByRole('textbox', { name: 'Text' }).fill('Iimw');
    await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
    await page.getByRole('slider', { name: 'Text size (% of the width)' }).press('End');
    await pickColor(page, 'Text color', '#ff0000');
    await page.locator('.vk-adv-head').click();
    const drawn: Record<string, string> = {};
    for (const font of ['Serif', 'Monospace', 'Bold impact', 'Sans-serif']) {
      await selectOption(page, 'Font', font);
      await expect(page.locator('[data-test="run-status"]')).toContainText('Result ready');
      await expectImage(page, testInfo, (image) => {
        expect(countColor(image, isRed)).toBeGreaterThan(20);
        drawn[font] = image.pixels.join(',');
        if (font !== 'Serif') {
          expect(drawn[font]).not.toBe(drawn.Serif);
        }
      });
    }
    await page.getByRole('checkbox', { name: 'Box behind the text' }).check();
    await pickColor(page, 'Box color', '#0000ff');
    await expectImage(page, testInfo, (image) => {
      expect(countColor(image, (r, g, b) => b > 220 && r < 90 && g < 90)).toBeGreaterThan(20);
    });
  });

  test('text-overlay wraps by the widest line and places custom text at both ends', async ({ page }, testInfo) => {
    await openImage(page, 'text-overlay', await solidRectPng(page, 128, 128, [32, 32, 32, 255]));
    await page.getByRole('textbox', { name: 'Text' }).fill('MM MM MM');
    await page.getByRole('checkbox', { name: 'Shadow' }).uncheck();
    await page.getByRole('slider', { name: 'Text size (% of the width)' }).press('End');
    await pickColor(page, 'Text color', '#ff0000');
    await page.locator('.vk-adv-head').click();
    const widest = page.getByRole('slider', { name: 'Widest line (% of the width)' });
    const height = (image: { width: number; pixels: number[] }) => {
      const box = colorBox(image, isRed);
      return box.bottom - box.top;
    };
    await widest.press('Home');
    await expectImage(page, testInfo, (image) => expect(height(image)).toBeGreaterThan(70));
    await page.getByRole('checkbox', { name: 'Break long text into lines' }).uncheck();
    await expectImage(page, testInfo, (image) => expect(height(image)).toBeLessThan(45));
    await page.getByRole('checkbox', { name: 'Break long text into lines' }).check();
    await widest.press('End');
    await page.getByRole('textbox', { name: 'Text' }).fill('M');
    await selectOption(page, 'Position', 'Custom');
    for (const [key, check] of [['Home', (box: { left: number; top: number; right: number; bottom: number }) => expect(Math.max(box.right, box.bottom)).toBeLessThan(64)], ['End', (box: { left: number; top: number; right: number; bottom: number }) => expect(Math.min(box.left, box.top)).toBeGreaterThan(64)]] as const) {
      await page.getByRole('slider', { name: 'Horizontal position (%)' }).press(key);
      await page.getByRole('slider', { name: 'Vertical position (%)' }).press(key);
      await expectImage(page, testInfo, (image) => check(colorBox(image, isRed)));
    }
  });

  test('smart-crop applies the own-shape bounds and the largest result width', async ({ page }, testInfo) => {
    const wide = await runSmartCrop(page, testInfo, 'lane-a-gap-smart-widest.png', { ratio: 'My own', customRatio: [100, 1], outputWidth: 8000 });
    expect([wide.width, wide.height]).toEqual([8000, 80]);
    const tall = await runSmartCrop(page, testInfo, 'lane-a-gap-smart-tallest.png', { ratio: 'My own', customRatio: [1, 100] });
    expect([tall.width, tall.height]).toEqual([1, 100]);
  });

  for (const format of [
    { label: 'JPEG XL', extension: 'jxl' },
    { label: 'JPG', extension: 'jpg' },
  ] as const) {
    test(`jxl-converter quality changes parsed ${format.label} output at min/default/max`, async ({ page }, testInfo) => {
      const input = await noisyPng(page);
      const errors: number[] = [];
      for (const quality of [10, 90, 100]) {
        await openImage(page, 'jxl-converter', input.bytes);
        await page.getByRole('radiogroup').getByRole('radio', { name: format.label, exact: true }).click();
        await setRange(page, 'Quality (100 = lossless)', quality, 10);
        await runTool(page);
        const parsed = await readVips(await download(page, testInfo, `lane-a-gap-quality-${quality}.${format.extension}`));
        expect([parsed.width, parsed.height]).toEqual([64, 64]);
        errors.push(input.pixels.reduce((sum, value, i) => i % 4 === 3 ? sum : sum + Math.abs(parsed.pixels[i]! - value), 0));
      }
      expect(errors[1]).toBeLessThan(errors[0]!);
      expect(errors[2]).toBeLessThan(errors[1]!);
    });
  }
});

type LaneAImage = { width: number; height: number; pixels: number[] };

function laneADiff(first: LaneAImage, second: LaneAImage) {
  expect([first.width, first.height]).toEqual([second.width, second.height]);
  let changed = 0;
  let total = 0;
  let max = 0;
  for (let offset = 0; offset < first.pixels.length; offset += 4) {
    let pixel = 0;
    for (let channel = 0; channel < 4; channel += 1) {
      pixel += Math.abs(first.pixels[offset + channel]! - second.pixels[offset + channel]!);
    }
    if (pixel > 18) {
      changed += 1;
    }
    total += pixel;
    max = Math.max(max, pixel);
  }
  return { changed, total, max };
}

test.describe('Lane A native image tools: face, background and object contracts', () => {
  test('blur-faces hides the detected face for every effect, strength and padding boundary', async ({ page }, testInfo) => {
    test.setTimeout(900_000);
    const portrait = await laneAPortrait(page);
    const source = await readPng(portrait);
    const run = async (name: string, settings: { effect?: 'Blur' | 'Pixelate' | 'Black out'; strength?: 'minimum' | 'maximum'; padding?: 'minimum' | 'maximum' } = {}) => {
      await openImage(page, 'blur-faces', portrait);
      if (settings.effect) {
        await page.getByRole('radiogroup', { name: 'How to hide' }).getByRole('radio', { name: settings.effect, exact: true }).click();
      }
      for (const [label, edge] of [
        ['Strength', settings.strength],
        ['Extra room around each face (%)', settings.padding],
      ] as const) {
        if (edge) {
          await page.getByRole('slider', { name: label }).press(edge === 'minimum' ? 'Home' : 'End');
        }
      }
      await runTool(page);
      await waitForRun(page, 600_000);
      return readPng(await download(page, testInfo, `lane-a-faces-${name}.png`));
    };

    const blurDefault = await run('blur-default');
    const blurred = laneADiff(source, blurDefault);
    expect(blurred.changed).toBeGreaterThan(400);
    for (const [x, y] of [[2, 2], [381, 2], [2, 381], [381, 381], [192, 360]] as const) {
      expect(pixelAt(blurDefault, x, y)).toEqual(pixelAt(source, x, y));
    }

    const blurMin = await run('blur-minimum', { strength: 'minimum' });
    const blurMax = await run('blur-maximum', { strength: 'maximum' });
    expect(laneADiff(source, blurMin).total).toBeGreaterThan(0);
    expect(laneADiff(source, blurMax).total).toBeGreaterThan(laneADiff(source, blurMin).total * 1.5);

    const pixelate = await run('pixelate', { effect: 'Pixelate' });
    const pixelated = laneADiff(source, pixelate);
    expect(pixelated.changed).toBeGreaterThan(300);
    const pixelateMax = await run('pixelate-maximum', { effect: 'Pixelate', strength: 'maximum' });
    expect(laneADiff(source, pixelateMax).changed).toBeGreaterThan(pixelated.changed);

    const black = await run('black', { effect: 'Black out' });
    let dark = 0;
    for (let offset = 0; offset < source.pixels.length; offset += 4) {
      if (Math.abs(source.pixels[offset]! - black.pixels[offset]!) > 10) {
        const luma = 0.2126 * black.pixels[offset]! + 0.7152 * black.pixels[offset + 1]! + 0.0722 * black.pixels[offset + 2]!;
        if (luma < 70) {
          dark += 1;
        }
      }
    }
    expect(laneADiff(source, black).changed).toBeGreaterThan(400);
    expect(dark).toBeGreaterThan(laneADiff(source, black).changed * 0.5);

    const paddingMin = await run('padding-minimum', { effect: 'Black out', padding: 'minimum' });
    const paddingMax = await run('padding-maximum', { effect: 'Black out', padding: 'maximum' });
    expect(laneADiff(source, paddingMin).changed).toBeGreaterThan(0);
    expect(laneADiff(source, black).changed).toBeGreaterThan(laneADiff(source, paddingMin).changed);
    expect(laneADiff(source, paddingMax).changed).toBeGreaterThan(laneADiff(source, black).changed);
  });

  test('red-eye-removal darkens only the red pupils at each sensitivity setting', async ({ page }, testInfo) => {
    test.setTimeout(600_000);
    const portrait = await laneAPortrait(page, { redEyes: 'mild' });
    const source = await readPng(portrait);
    const run = async (name: string, edge?: 'minimum' | 'maximum') => {
      await openImage(page, 'red-eye-removal', portrait);
      if (edge) {
        await page.getByRole('slider', { name: 'Sensitivity' }).press(edge === 'minimum' ? 'Home' : 'End');
      }
      await runTool(page);
      await waitForRun(page, 600_000);
      return readPng(await download(page, testInfo, `lane-a-redeye-${name}.png`));
    };

    const minimum = await run('minimum', 'minimum');
    const standard = await run('default');
    const maximum = await run('maximum', 'maximum');
    const minimumDiff = laneADiff(source, minimum);
    const maximumDiff = laneADiff(source, maximum);
    expect(minimumDiff.changed).toBeGreaterThan(10);
    expect(maximumDiff.changed).toBeGreaterThan(minimumDiff.changed);
    expect(laneADiff(source, standard).changed).toBeGreaterThanOrEqual(minimumDiff.changed);
    for (let offset = 0; offset < source.pixels.length; offset += 4) {
      const before = source.pixels.slice(offset, offset + 4);
      const after = maximum.pixels.slice(offset, offset + 4);
      if (Math.abs(before[0]! - after[0]!) + Math.abs(before[1]! - after[1]!) + Math.abs(before[2]! - after[2]!) > 10) {
        expect(before[0]!).toBeGreaterThan(before[1]!);
        expect(before[0]!).toBeGreaterThan(before[2]!);
        expect(after[0]!).toBeLessThan(before[0]!);
      }
    }
    for (const [x, y] of [[2, 2], [381, 2], [2, 381], [381, 381], [192, 170], [192, 300], [110, 170], [274, 170]] as const) {
      expect(pixelAt(maximum, x, y)).toEqual(pixelAt(source, x, y));
    }
  });

  test('passport-photo parses every size, dpi, background colour and head proportion', async ({ page }, testInfo) => {
    test.setTimeout(900_000);
    const portrait = await laneAPortrait(page);
    const sizes = [
      { label: '35 x 45 (Europe, UK, Brazil)', width: 35, height: 45 },
      { label: '51 x 51 (USA, 2 x 2 in)', width: 51, height: 51 },
      { label: '33 x 48 (China)', width: 33, height: 48 },
      { label: '40 x 50', width: 40, height: 50 },
    ] as const;
    for (const size of sizes) {
      for (const dpi of ['300', '600'] as const) {
        await openImage(page, 'passport-photo', portrait);
        await selectOption(page, 'Photo size (mm)', size.label);
        await page.getByRole('radiogroup', { name: 'Print quality (dpi)' }).getByRole('radio', { name: dpi, exact: true }).click();
        await runTool(page);
        await waitForRun(page, 600_000);
        const image = await readPng(await download(page, testInfo, `lane-a-passport-${size.width}x${size.height}-${dpi}.png`));
        const d = Number(dpi);
        expect([image.width, image.height]).toEqual([Math.round((size.width / 25.4) * d), Math.round((size.height / 25.4) * d)]);
        const skin = countColor(image, (r, g, b) => r > 150 && g > 90 && b > 60 && r > g + 15 && g > b);
        expect(skin).toBeGreaterThan(image.width * image.height * 0.1);
      }
    }

    const runHead = async (edge?: 'minimum' | 'maximum', color?: string) => {
      await openImage(page, 'passport-photo', portrait);
      if (color) {
        await pickColor(page, 'Color to fill empty areas', color);
      }
      if (edge) {
        await page.locator('.vk-adv-head').click();
        await page.getByRole('slider', { name: 'Head size (% of the photo height)' }).press(edge === 'minimum' ? 'Home' : 'End');
      }
      await runTool(page);
      await waitForRun(page, 600_000);
      return readPng(await download(page, testInfo, `lane-a-passport-head-${edge ?? 'default'}-${color ?? 'white'}.png`));
    };

    const defaultHead = await runHead(undefined, '#00ff00');
    expect(countColor(defaultHead, (r, g, b) => r < 30 && g > 220 && b < 30)).toBe(0);
    const green = await runHead('minimum', '#00ff00');
    expect(countColor(green, (r, g, b) => r < 30 && g > 220 && b < 30)).toBeGreaterThan(500);
    const smallHead = await runHead('minimum');
    expect(countColor(smallHead, (r, g, b) => r > 245 && g > 245 && b > 245)).toBeGreaterThan(500);
    const largeHead = await runHead('maximum');
    const skinCount = (image: LaneAImage) => countColor(image, (r, g, b) => r > 150 && g > 90 && b > 60 && r > g + 15 && g > b);
    expect(skinCount(largeHead)).toBeGreaterThan(skinCount(smallHead) * 1.5);
  });

  test('replace-background keeps the subject and applies every background mode, colour and blur boundary', async ({ page }, testInfo) => {
    test.setTimeout(900_000);
    const portrait = await laneAPortrait(page);
    const source = await readPng(portrait);
    const run = async (name: string, settings: { mode: 'blur' | 'color' | 'image'; color?: string; edge?: 'minimum' | 'maximum'; background?: Buffer }) => {
      await openImage(page, 'replace-background', portrait);
      if (settings.background) {
        await page.locator('[data-kind="secondFile"] input[type="file"]').setInputFiles({ name: 'lane-a-new-background.png', mimeType: 'image/png', buffer: settings.background });
      }
      const label = settings.mode === 'color' ? 'A color' : settings.mode === 'image' ? 'Another picture' : 'The same picture, blurred';
      await page.getByRole('radiogroup', { name: 'New background' }).getByRole('radio', { name: label, exact: true }).click();
      if (settings.color) {
        await pickColor(page, 'Color', settings.color);
      }
      if (settings.edge) {
        await page.getByRole('slider', { name: 'How blurred' }).press(settings.edge === 'minimum' ? 'Home' : 'End');
      }
      await runTool(page);
      await waitForRun(page, 900_000);
      return readPng(await download(page, testInfo, `lane-a-replace-${name}.png`));
    };

    const color = await run('color', { mode: 'color', color: '#00ff00' });
    expect([color.width, color.height]).toEqual([384, 384]);
    expect(laneADiff(source, color).changed).toBeGreaterThan(5000);
    const green = countColor(color, (r, g, b) => r < 40 && g > 210 && b < 40);
    expect(green).toBeGreaterThan(384 * 384 * 0.25);
    expect(Math.abs(color.pixels[((196 * 384) + 192) * 4]! - source.pixels[((196 * 384) + 192) * 4]!)).toBeLessThan(25);

    const blurMin = await run('blur-min', { mode: 'blur', edge: 'minimum' });
    const blurMax = await run('blur-max', { mode: 'blur', edge: 'maximum' });
    expect(laneADiff(source, blurMin).changed).toBeGreaterThan(0);
    expect(laneADiff(blurMin, blurMax).total).toBeGreaterThan(1000);

    const background = await solidRectPng(page, 32, 32, [255, 255, 0, 255]);
    const image = await run('image', { mode: 'image', background });
    expect(countColor(image, (r, g, b) => r > 230 && g > 230 && b < 30)).toBeGreaterThan(384 * 384 * 0.25);
    expect(Math.abs(image.pixels[((196 * 384) + 192) * 4]! - source.pixels[((196 * 384) + 192) * 4]!)).toBeLessThan(25);
  });

  test('replace-background explains unreadable pictures and missing background files', async ({ page }) => {
    test.setTimeout(300_000);
    const portrait = await laneAPortrait(page);
    await openImage(page, 'replace-background', Buffer.from('not an image'));
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openImage(page, 'replace-background', portrait);
    await page.getByRole('radiogroup', { name: 'New background' }).getByRole('radio', { name: 'Another picture', exact: true }).click();
    await runTool(page);
    await expect(page.locator('[data-test="run-alert"]')).toContainText('no picture was chosen for the background.', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openImage(page, 'replace-background', portrait);
    await page.locator('[data-kind="secondFile"] input[type="file"]').setInputFiles({ name: 'lane-a-broken-background.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
    await page.getByRole('radiogroup', { name: 'New background' }).getByRole('radio', { name: 'Another picture', exact: true }).click();
    await runTool(page);
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the background picture did not open.', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await page.route('**/briaai/RMBG-1.4/**', (route) => route.abort());
    await openImage(page, 'replace-background', portrait);
    await page.getByRole('radiogroup', { name: 'New background' }).getByRole('radio', { name: 'A color', exact: true }).click();
    await runTool(page);
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the cut-out model could not run.', { timeout: 120_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('object-eraser fills only the marked area at each grow and feather setting', async ({ page }, testInfo) => {
    test.setTimeout(1_200_000);
    const dataUrl = await page.evaluate(() => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#8090a0';
      context.fillRect(0, 0, 256, 256);
      context.fillStyle = '#e03020';
      context.beginPath();
      context.arc(128, 128, 26, 0, Math.PI * 2);
      context.fill();
      return canvas.toDataURL('image/png');
    });
    const fixture = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
    const source = await readPng(fixture);
    await openImage(page, 'object-eraser', fixture);
    const box = page.locator('[data-test="crop"]');
    await expect(box).toBeVisible();
    for (const [key, times] of [['Control+Shift+ArrowLeft', 10], ['Control+Shift+ArrowUp', 10], ['Control+ArrowRight', 5], ['Control+ArrowDown', 5]] as const) {
      for (let press = 0; press < times; press += 1) {
        await box.press(key);
      }
    }
    expect(JSON.parse((await box.getAttribute('data-rect'))!)).toEqual({ x: 0.35, y: 0.35, w: 0.3, h: 0.3 });

    const first = async () => {
      await waitForRun(page, 1_000_000);
      return readPng(await download(page, testInfo, 'lane-a-erased.png'));
    };
    await page.locator('[data-test="run"]').click();
    const standard = await first();
    expect([standard.width, standard.height]).toEqual([256, 256]);
    const standardDiff = laneADiff(source, standard);
    expect(standardDiff.changed).toBeGreaterThan(150);
    const center = pixelAt(standard, 128, 128);
    expect(Math.abs(center[0]! - 224) + Math.abs(center[1]! - 48) + Math.abs(center[2]! - 32)).toBeGreaterThan(55);
    for (let y = 0; y < 256; y += 1) {
      for (let x = 0; x < 256; x += 1) {
        if (x < 75 || x > 181 || y < 75 || y > 181) {
          expect(pixelAt(standard, x, y)).toEqual(pixelAt(source, x, y));
        }
      }
    }

    const grow = page.getByRole('slider', { name: 'Extra room around the box' });
    const feather = page.getByRole('slider', { name: 'Soft edge' });
    await grow.press('Home');
    await feather.press('Home');
    await page.locator('[data-test="rerun"]').click();
    await waitForRun(page, 1_000_000);
    const minimum = await readPng(await download(page, testInfo, 'lane-a-erased-min.png'));
    await grow.press('End');
    await feather.press('End');
    await page.locator('[data-test="rerun"]').click();
    await waitForRun(page, 1_000_000);
    const maximum = await readPng(await download(page, testInfo, 'lane-a-erased-max.png'));
    expect(laneADiff(source, minimum).changed).toBeGreaterThan(150);
    expect(laneADiff(source, maximum).changed).toBeGreaterThan(laneADiff(source, minimum).changed);
  });

  test('object-eraser explains an area too big and an unreadable image', async ({ page }) => {
    test.setTimeout(300_000);
    const wide = await solidRectPng(page, 300, 100, [120, 140, 160, 255]);
    await openImage(page, 'object-eraser', wide);
    await expect(page.locator('[data-test="run"]')).toBeEnabled();
    await page.locator('[data-test="run"]').click();
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the marked area is bigger than the part of the picture', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await openImage(page, 'object-eraser', Buffer.from('not an image'));
    await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.', { timeout: 60_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

    await page.route('**/Carve/LaMa-ONNX/**', (route) => route.abort());
    await openImage(page, 'object-eraser', await solidRectPng(page, 128, 128, [120, 140, 160, 255]));
    await runTool(page);
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the AI model could not run.', { timeout: 120_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
  });

  test('face tools explain unreadable files, pictures without a face and an unavailable face model', async ({ page }) => {
    test.setTimeout(600_000);
    const blank = await solidRectPng(page, 64, 64, [180, 180, 180, 255]);
    const portrait = await laneAPortrait(page);
    // Before the model is fetched once, so a browser cache cannot hide the failed download.
    await page.route('**/blaze_face_short_range.tflite*', (route) => route.abort());
    await openImage(page, 'blur-faces', portrait);
    await runTool(page);
    await expect(page.locator('[data-test="run-alert"]')).toContainText('the face finder could not start.', { timeout: 300_000 });
    await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    await page.unroute('**/blaze_face_short_range.tflite*');

    for (const tool of ['blur-faces', 'red-eye-removal', 'passport-photo']) {
      await openImage(page, tool, Buffer.from('not an image'));
      await expect(page.locator('[data-test="run-alert"]')).toContainText('this file did not open as an image.', { timeout: 60_000 });
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);

      await openImage(page, tool, blank);
      await runTool(page);
      await expect(page.locator('[data-test="run-alert"]')).toContainText('no face was found in this picture.', { timeout: 300_000 });
      await expect(page.locator('[data-test="download-one"]')).toHaveCount(0);
    }
  });
});
