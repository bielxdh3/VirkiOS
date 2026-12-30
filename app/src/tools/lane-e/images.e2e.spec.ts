import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import piexif from 'piexifjs';
import { download, file, pdfWithPages, readPdf, upload } from './helpers';

// The bundled piexifjs types leave out the GPS tag table.
const GPS = (piexif as unknown as { GPSIFD: Record<string, number> }).GPSIFD;

// Draws on a canvas in the page and returns the encoded image.
async function drawn(page: Page, width: number, height: number, rects: [string, number, number, number, number][], type = 'image/png') {
  const url = await page.evaluate(({ width, height, rects, type }) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const context = canvas.getContext('2d')!;
    for (const [colour, x, y, w, h] of rects) {
      context.fillStyle = colour;
      context.fillRect(x, y, w, h);
    }
    return canvas.toDataURL(type, 0.5);
  }, { width, height, rects, type });
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

// Decodes an image in the page: size, corner pixels, and where each primary colour is.
async function decoded(page: Page, bytes: Buffer) {
  return page.evaluate(async (base64) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), c => c.charCodeAt(0))]));
    const { width, height } = bitmap;
    const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const data = context.getImageData(0, 0, width, height).data;
    const pixel = (x: number, y: number) => Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 4));
    const tone = (main: number) => {
      const box = { count: 0, left: width, top: height, right: 0, bottom: 0, quadrants: [0, 0, 0, 0], darkest: 255 };
      for (let i = 0; i < data.length; i += 4) {
        const others = [0, 1, 2].filter(c => c !== main).map(c => data[i + c]!);
        if (data[i + main]! - Math.max(...others) < 40) {
          continue;
        }
        const x = (i / 4) % width;
        const y = Math.floor(i / 4 / width);
        box.count++;
        box.left = Math.min(box.left, x);
        box.right = Math.max(box.right, x);
        box.top = Math.min(box.top, y);
        box.bottom = Math.max(box.bottom, y);
        box.quadrants[(y < height / 2 ? 0 : 2) + (x < width / 2 ? 0 : 1)]!++;
        box.darkest = Math.min(box.darkest, ...others);
      }
      return box;
    };
    return { width, height, corners: [pixel(1, 1), pixel(width - 2, 1), pixel(1, height - 2), pixel(width - 2, height - 2)], red: tone(0), green: tone(1), blue: tone(2) };
  }, bytes.toString('base64'));
}

// An uncompressed GIF: one solid red (0) or blue (1) frame per entry, each shown for `delay` hundredths of a second.
function gif(frames: (0 | 1)[], delay = 100, size = 32) {
  const word = (n: number) => [n & 255, n >> 8];
  const out = [...Buffer.from('GIF89a'), ...word(size), ...word(size), 0x81, 0, 0, 255, 0, 0, 0, 0, 255, 0, 0, 0, 0, 0, 0];
  for (const colour of frames) {
    const codes: number[] = [];
    for (let i = 0; i < size * size; i++) {
      // A clear code before every other pixel keeps every code 3 bits wide.
      if (i % 2 === 0) {
        codes.push(4);
      }
      codes.push(colour);
    }
    codes.push(5);
    const packed: number[] = [];
    let buffer = 0;
    let bits = 0;
    for (const code of codes) {
      buffer |= code << bits;
      bits += 3;
      while (bits >= 8) {
        packed.push(buffer & 255);
        buffer >>= 8;
        bits -= 8;
      }
    }
    if (bits) {
      packed.push(buffer);
    }
    out.push(0x21, 0xF9, 4, 4, ...word(delay), 0, 0, 0x2C, 0, 0, 0, 0, ...word(size), ...word(size), 0, 2);
    for (let i = 0; i < packed.length; i += 255) {
      const block = packed.slice(i, i + 255);
      out.push(block.length, ...block);
    }
    out.push(0);
  }
  return Buffer.from([...out, 0x3B]);
}

const isRed = (p: number[]) => p[0]! > 180 && p[2]! < 80;
const isBlue = (p: number[]) => p[2]! > 180 && p[0]! < 80;

test('gif-to-mp4 and video-frame-extractor keep the frames and timing of the animation', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/gif-to-mp4');
  const loop = page.locator('.n-input-number input');
  const convert = (loops: string) => download(page, async () => {
    await loop.fill(loops);
    await loop.press('Enter');
    await upload(page, file('lane-e.gif', gif([0, 1]), 'image/gif'));
  });
  const measure = (bytes: Buffer) => page.evaluate(async (base64) => {
    const video = document.createElement('video');
    const ready = new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error('unreadable video'));
    });
    video.src = `data:video/mp4;base64,${base64}`;
    await ready;
    return [video.videoWidth, video.videoHeight, video.duration] as const;
  }, bytes.toString('base64'));

  const once = await convert('1');
  expect(once.name).toBe('lane-e.mp4');
  const [width, height, duration] = await measure(once.bytes);
  expect([width, height]).toEqual([32, 32]);
  const twice = await convert('2');
  // Each extra loop plays the two one-second frames again.
  expect((await measure(twice.bytes))[2] - duration).toBeCloseTo(2, 0);

  let extra = 0;
  page.on('download', () => extra++);
  await upload(page, file('broken.gif', 'this is not a gif', 'image/gif'));
  await expect(page.locator('.c-alert')).toContainText('Could not convert this GIF');
  expect(extra, 'an invalid GIF must not hand out the previous video').toBe(0);

  await page.goto('/video-frame-extractor');
  await upload(page, file('lane-e.mp4', twice.bytes, 'video/mp4'));
  await expect.poll(() => page.locator('video').evaluate((v: HTMLVideoElement) => v.videoWidth)).toBe(32);
  const images = page.locator('.c-card img');
  const save = (index: number) => download(page, () => page.getByRole('button', { name: 'Download', exact: true }).nth(index).click());
  const colour = async (bytes: Buffer) => {
    const image = await decoded(page, bytes);
    expect([image.width, image.height]).toEqual([32, 32]);
    return isRed(image.corners[0]!) ? 'red' : isBlue(image.corners[0]!) ? 'blue' : String(image.corners[0]);
  };
  for (const [format, magic] of [['png', '89504e47'], ['jpg', 'ffd8ffe0']] as const) {
    await page.locator('.n-radio').filter({ hasText: format.toUpperCase() }).click();
    await page.getByRole('button', { name: 'Extract current frame' }).click();
    await expect(images).toHaveCount(1);
    const frame = await save(0);
    expect(frame.name).toBe(`lane-e_00-00-00-000.${format}`);
    expect(frame.bytes.subarray(0, 4).toString('hex')).toBe(magic);
    expect(await colour(frame.bytes)).toBe('red');
    await page.getByRole('button', { name: 'Clear' }).click();
    await expect(images).toHaveCount(0);
  }
  const every = page.locator('.n-input-number input').nth(0);
  const most = page.locator('.n-input-number input').nth(1);
  await page.locator('.n-radio').filter({ hasText: 'PNG' }).click();
  await every.fill('1.3');
  await every.press('Enter');
  const extract = page.getByRole('button', { name: 'Extract frames at interval' });
  await extract.click();
  // 0, 1.3 and 2.6 seconds, plus 3.9 when the clip reaches it.
  await expect(extract).toBeEnabled();
  await expect.poll(() => images.count()).toBeGreaterThanOrEqual(3);
  const colours = [];
  for (const index of [0, 1, 2]) {
    colours.push(await colour((await save(index)).bytes));
  }
  expect(colours).toEqual(['red', 'blue', 'red']);
  const zip = await download(page, () => page.getByRole('button', { name: 'Download ZIP' }).click());
  expect(zip.name).toBe('lane-e_frames.zip');
  const names = Object.keys((await JSZip.loadAsync(zip.bytes)).files);
  expect(names.slice(0, 3)).toEqual(['lane-e_00-00-00-000.png', 'lane-e_00-00-01-300.png', 'lane-e_00-00-02-600.png']);
  await page.getByRole('button', { name: 'Remove' }).first().click();
  await expect(images).toHaveCount(names.length - 1);
  await page.getByRole('button', { name: 'Clear' }).click();
  await most.fill('2');
  await most.press('Enter');
  await extract.click();
  await expect(extract).toBeEnabled();
  await expect(images).toHaveCount(2);

  await upload(page, file('broken.mp4', 'this is not a video', 'video/mp4'));
  await expect(page.locator('.c-alert')).toContainText('This video cannot be read');
});

test('image-resizer applies every ratio preset and saves every format at the chosen size', async ({ page }) => {
  await page.goto('/image-resizer');
  // Left half red, right half transparent.
  const source = await drawn(page, 32, 16, [['#ff0000', 0, 0, 16, 16]]);
  await upload(page, file('photo.png', source, 'image/png'));
  await expect(page.getByText('Original Image Dimensions: 32x16px')).toBeVisible();
  const width = page.locator('#widthInput input');
  const height = page.locator('#heightInput input');
  const choose = async (name: string) => {
    await page.locator('#aspectRatioSelect').click();
    await page.locator('.n-base-select-option').filter({ hasText: name }).click();
  };
  for (const [preset, expected] of [['21:9', '14'], ['16:9', '18'], ['4:3', '24'], ['3:2', '21'], ['1:1', '32'], ['3:4', '43'], ['9:16', '57'], ['Original', '16']] as const) {
    await choose(preset);
    await expect(height, preset).toHaveValue(expected);
  }
  await choose('Custom');
  const ratio = page.locator('.custom-ratio-inputs-compact input');
  await ratio.nth(0).fill('4');
  await ratio.nth(0).press('Enter');
  await ratio.nth(1).fill('1');
  await ratio.nth(1).press('Enter');
  await expect(height).toHaveValue('8');
  // Locked: typing a height drives the width.
  await height.fill('10');
  await height.press('Enter');
  await expect(width).toHaveValue('40');
  await page.getByRole('button', { name: /Reset/ }).click();
  await expect(width).toHaveValue('32');
  await expect(height).toHaveValue('16');
  // Unlocked after reset: the two sides are free.
  await width.fill('10');
  await width.press('Enter');
  await height.fill('20');
  await height.press('Enter');
  await expect(width).toHaveValue('10');
  for (const [index, extension, magic] of [[0, 'jpg', 'ffd8ff'], [1, 'png', '89504e'], [2, 'webp', '524946']] as const) {
    const saved = await download(page, () => page.locator('.download-grid button').nth(index).click());
    expect(saved.name).toBe(`photo-10x20.${extension}`);
    expect(saved.bytes.subarray(0, 3).toString('hex')).toBe(magic);
    const image = await decoded(page, saved.bytes);
    expect([image.width, image.height]).toEqual([10, 20]);
    expect(isRed(image.corners[0]!), extension).toBe(true);
    // Only JPEG has no transparency, so it is painted white.
    const right = image.corners[1]!;
    if (extension === 'jpg') {
      expect(Math.min(right[0]!, right[1]!, right[2]!)).toBeGreaterThan(200);
    }
    else {
      expect(right[3]).toBe(0);
    }
  }
  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('This image cannot be read');
});

test('watermarker burns the text and logo with every setting into PNG and JPEG', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/watermarker');
  const white = await drawn(page, 200, 100, [['#ffffff', 0, 0, 200, 100]]);
  const logo = await drawn(page, 10, 10, [['#00ff00', 0, 0, 10, 10]]);
  const base = { w: 'HHHH', col: '#ff0000', opa: '100', rot: '0', fs: '20', pos: 'center', tilespc: '5', repeat: 'false', logow: '40' };
  const open = async (settings: Partial<typeof base> = {}) => {
    // A parameter equal to the tool's default is taken from storage, so start empty.
    await page.evaluate(() => localStorage.clear());
    await page.goto(`/watermarker?${new URLSearchParams({ ...base, ...settings })}`);
    await upload(page, file('white.png', white, 'image/png'));
    await expect(page.locator('canvas').first()).toBeVisible();
  };
  const current = () => page.getByRole('button', { name: 'Download Current' });
  const render = async (settings: Partial<typeof base> = {}) => {
    await open(settings);
    const saved = await download(page, () => current().click());
    expect(saved.name).toBe('watermarked-white.png');
    const image = await decoded(page, saved.bytes);
    expect([image.width, image.height]).toEqual([200, 100]);
    return image;
  };
  const centre = (box: { left: number; right: number; top: number; bottom: number }) => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const plain = await render();
  expect(Math.abs(centre(plain.red)[0]! - 100)).toBeLessThan(5);
  expect(Math.abs(centre(plain.red)[1]! - 50)).toBeLessThan(5);
  expect(plain.red.right - plain.red.left).toBeGreaterThan(plain.red.bottom - plain.red.top);
  for (const [pos, quadrant] of [['top-left', 0], ['top-right', 1], ['bottom-left', 2], ['bottom-right', 3]] as const) {
    const { red } = await render({ pos });
    expect(red.quadrants[quadrant], pos).toBe(red.count);
  }
  const turned = await render({ rot: '90' });
  expect(turned.red.bottom - turned.red.top).toBeGreaterThan(turned.red.right - turned.red.left);
  expect((await render({ fs: '40' })).red.count).toBeGreaterThan(plain.red.count * 2);
  expect((await render({ opa: '40' })).red.darkest).toBeGreaterThan(140);
  const blue = await render({ col: '#0000ff' });
  expect([blue.red.count, blue.blue.count > 0]).toEqual([0, true]);
  expect(Math.min(...(await render({ repeat: 'true' })).red.quadrants)).toBeGreaterThan(0);
  expect((await render({ w: 'I' })).red.count).toBeLessThan(plain.red.count);

  await open();
  await page.locator('.n-upload input[type="file"]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: logo });
  await expect.poll(async () => {
    await page.getByRole('button', { name: 'Apply to Current' }).click();
    return page.locator('canvas').first().evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(100, 75, 1, 1).data).join());
  }).toBe('0,255,0,255');
  const withLogo = await decoded(page, (await download(page, () => current().click())).bytes);
  expect(withLogo.green.right - withLogo.green.left + 1).toBe(40);
  await page.locator('.n-radio').filter({ hasText: 'JPEG' }).click();
  const jpeg = await download(page, () => current().click());
  expect([jpeg.name, jpeg.bytes.subarray(0, 3).toString('hex')]).toEqual(['watermarked-white.jpeg', 'ffd8ff']);
  expect((await decoded(page, jpeg.bytes)).red.count).toBeGreaterThan(0);

  await upload(page, [file('one.png', white, 'image/png'), file('two.png', white, 'image/png')]);
  const names: string[] = [];
  page.on('download', saved => names.push(saved.suggestedFilename()));
  await expect(page.locator('.n-select').filter({ hasText: /\.png/ })).toContainText(/one\.png|two\.png/);
  await page.getByRole('button', { name: 'Apply & Download All' }).click();
  await expect.poll(() => [...names].sort().join()).toBe('watermarked-one.jpeg,watermarked-two.jpeg');

  await upload(page, file('broken.png', 'this is not an image', 'image/png'));
  await expect(page.locator('.c-alert')).toContainText('This image cannot be read');
});

test('pdf-compressor keeps the text at every level and version and downsamples images', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/pdf-compressor');
  const choose = async (select: number, name: string) => {
    await page.locator('.c-select-input').nth(select).click();
    await page.locator('.c-select-dropdown:visible').getByText(name, { exact: true }).click();
  };
  const source = await pdfWithPages('first page', 'second page');
  const compress = (name: string, bytes: Buffer) => download(page, () => upload(page, file(name, bytes, 'application/pdf')));
  const levels = ['Screen (smallest)', 'eBook (balanced)', 'Printer (high quality)', 'Prepress (best quality)'];
  for (const [index, version] of ['1.4', '1.5', '1.6', '1.7'].entries()) {
    await choose(0, levels[index]!);
    await choose(1, `PDF ${version}`);
    const saved = await compress(`v${index}.pdf`, source);
    expect(saved.name).toBe(`compressed_v${index}.pdf`);
    expect(saved.bytes.subarray(0, 8).toString()).toBe(`%PDF-${version}`);
    expect((await readPdf(saved.bytes)).pages).toEqual(['first page', 'second page']);
  }

  // A 600 dpi noise picture: the screen level must throw most of it away, prepress must not.
  const noise = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 600, height: 600 });
    const context = canvas.getContext('2d')!;
    const image = context.createImageData(600, 600);
    let seed = 1;
    for (let i = 0; i < image.data.length; i++) {
      seed = (seed * 48271) % 2147483647;
      image.data[i] = i % 4 === 3 ? 255 : seed % 256;
    }
    context.putImageData(image, 0, 0);
    return canvas.toDataURL('image/png');
  });
  const pdf = await PDFDocument.create();
  pdf.addPage([72, 72]).drawImage(await pdf.embedPng(noise), { x: 0, y: 0, width: 72, height: 72 });
  const heavy = Buffer.from(await pdf.save());
  await choose(0, levels[0]!);
  const screen = await compress('heavy.pdf', heavy);
  await choose(0, levels[3]!);
  const prepress = await compress('heavy.pdf', heavy);
  expect(screen.bytes.length).toBeLessThan(prepress.bytes.length / 4);

  await upload(page, file('broken.pdf', 'this is not a pdf', 'application/pdf'));
  await expect(page.locator('.c-alert')).toContainText('broken.pdf');
});

test('image-exif-reader reads tags, GPS and JPEG quality and reports a broken file', async ({ page }) => {
  await page.goto('/image-exif-reader');
  const jpeg = await drawn(page, 40, 20, [['#336699', 0, 0, 40, 20]], 'image/jpeg');
  const exif = {
    '0th': { [piexif.ImageIFD.Make]: 'LaneE Maker', [piexif.ImageIFD.Model]: 'LaneE Model' },
    'GPS': {
      [GPS.GPSLatitudeRef!]: 'N',
      [GPS.GPSLatitude!]: [[37, 1], [48, 1], [0, 1]],
      [GPS.GPSLongitudeRef!]: 'W',
      [GPS.GPSLongitude!]: [[122, 1], [24, 1], [0, 1]],
      [GPS.GPSAltitudeRef!]: 0,
      [GPS.GPSAltitude!]: [125, 10],
    },
  };
  const tagged = piexif.insert(piexif.dump(exif as unknown as Parameters<typeof piexif.dump>[0]), `data:image/jpeg;base64,${jpeg.toString('base64')}`);
  await upload(page, file('tagged.jpg', Buffer.from(tagged.split(',')[1]!, 'base64'), 'image/jpeg'));
  await expect(page.getByLabel('Make', { exact: true })).toHaveValue('LaneE Maker');
  await expect(page.getByLabel('Model', { exact: true })).toHaveValue('LaneE Model');
  await expect(page.getByLabel('Image Width', { exact: true })).toHaveValue('40px');
  // drawn() encodes at quality 0.5.
  await expect(page.getByLabel('JPEG Quality (%)')).toHaveValue(/^(4[5-9]|5[0-5])(\.\d+)?$/);
  for (const [label, value] of [['Latitude', '37.8000'], ['Longitude', '-122.4000'], ['Altitude', '12.5000']] as const) {
    await expect(page.getByText(label, { exact: true }).locator('..'), label).toHaveText(new RegExp(`^\\s*${label}\\s*${value.replace('.', '\\.')}\\s*$`));
  }
  await expect(page.getByRole('link', { name: 'Localize on Open Street Map' })).toHaveAttribute('href', /mlat=37\.8&mlon=-122\.4/);

  await upload(page, file('plain.png', await drawn(page, 12, 7, [['#000000', 0, 0, 12, 7]]), 'image/png'));
  await expect(page.getByText('No GPS Information')).toBeVisible();
  await expect(page.getByLabel('Image Width', { exact: true }).first()).toHaveValue('12px');
  await expect(page.getByLabel('JPEG Quality (%)')).toHaveCount(0);

  await upload(page, file('broken.jpg', 'this is not an image', 'image/jpeg'));
  await expect(page.locator('.c-alert')).toContainText('Error parsing image file');
});
