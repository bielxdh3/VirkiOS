import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { expect, test, type Locator, type Page } from '@playwright/test';

const cameraFixture = fileURLToPath(new URL('../../../smoke/lane-c/fixtures/camera-quadrants.y4m', import.meta.url));

test.use({
  launchOptions: {
    args: [
      '--use-fake-device-for-media-stream=device-count=1',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-video-capture=${cameraFixture}`,
    ],
  },
});

const EXPECTED_GRAYSCALE = [0, 56, 130, 255] as const;
const PIXEL_TOLERANCE = 12;

async function expectDownloadMatchesVisibleSource(
  page: Page,
  source: Locator,
  downloadButton: Locator,
  extension: 'png' | 'webm',
) {
  const downloadPromise = page.waitForEvent('download');
  await downloadButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename().endsWith(`.${extension}`)).toBe(true);

  const downloadedBytes = await readFile(await download.path());
  const visibleBytes = await source.evaluate(async (element) => {
    const media = element as HTMLImageElement | HTMLVideoElement;
    const sourceUrl = media instanceof HTMLImageElement ? media.currentSrc : media.src;
    const response = await fetch(sourceUrl);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  });

  expect(downloadedBytes).toEqual(Buffer.from(visibleBytes));
}

async function exerciseDeviceOptions(page: Page, select: Locator) {
  const root = select.locator('..');
  const menu = root.locator('.c-select-dropdown:visible');
  await select.click();
  await expect(menu).toHaveCount(1);
  const options = menu.locator('.c-select-dropdown-option');
  await expect.poll(async () => options.count(), { timeout: 15_000 }).toBeGreaterThan(0);
  const offeredLabels = (await options.allTextContents()).map((label) => label.trim());
  expect(offeredLabels.length).toBeGreaterThan(0);
  expect(new Set(offeredLabels).size).toBe(offeredLabels.length);
  for (const label of offeredLabels) {
    expect(label.length).toBeGreaterThan(0);
  }

  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);

  for (const [index, label] of offeredLabels.entries()) {
    await select.click();
    await expect(menu).toHaveCount(1);
    await options.nth(index).click();
    await expect(menu).toHaveCount(0);
    await expect(select).toContainText(label);
    await expect(root.locator('.placeholder')).toHaveCount(0);
  }
}

async function sampleQuadrantPixels(media: Locator): Promise<number[][]> {
  return media.evaluate((element) => {
    const source = element as HTMLImageElement | HTMLVideoElement;
    const width = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const height = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

    if (width < 4 || height < 4) {
      throw new Error(`Media output has invalid dimensions: ${width}x${height}`);
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) {
      throw new Error('Could not create a canvas context for visible media output');
    }

    context.drawImage(source, 0, 0, width, height);
    const samplePoints: [number, number][] = [
      [Math.floor(width / 4), Math.floor(height / 4)],
      [Math.floor((width * 3) / 4), Math.floor(height / 4)],
      [Math.floor(width / 4), Math.floor((height * 3) / 4)],
      [Math.floor((width * 3) / 4), Math.floor((height * 3) / 4)],
    ];

    return samplePoints.map(([x, y]) => Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3)));
  });
}

async function expectQuadrantPixels(media: Locator, outputName: string) {
  const actualPixels = await sampleQuadrantPixels(media);
  expect(actualPixels, `${outputName} should contain all four fixture quadrants`).toHaveLength(
    EXPECTED_GRAYSCALE.length,
  );

  for (const [quadrantIndex, expectedValue] of EXPECTED_GRAYSCALE.entries()) {
    const actualPixel = actualPixels[quadrantIndex];
    if (!actualPixel) {
      throw new Error(`${outputName} quadrant ${quadrantIndex + 1} was not decoded`);
    }
    expect(actualPixel, `${outputName} quadrant ${quadrantIndex + 1} should be RGB`).toHaveLength(3);

    for (const actualChannel of actualPixel) {
      expect(
        Math.abs(actualChannel - expectedValue),
        `${outputName} quadrant ${quadrantIndex + 1} channel should match gray ${expectedValue}`,
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    }
  }
}

test('camera recorder captures fixture pixels in its screenshot and recorded video', async ({ page }) => {
  await page.context().grantPermissions(['camera', 'microphone']);
  await page.goto('/camera-recorder');

  await expect(page.locator('input[type="file"]')).toHaveCount(0);

  const deviceSelectors = page.locator('.c-select-input');
  await expect(deviceSelectors).toHaveCount(2);
  for (let index = 0; index < 2; index++) {
    await exerciseDeviceOptions(page, deviceSelectors.nth(index));
  }

  await page.getByRole('button', { name: 'Start webcam', exact: true }).click();
  const preview = page.locator('video').first();
  await expect(preview).toBeVisible();
  await expect
    .poll(() =>
      preview.evaluate((element) => {
        const video = element as HTMLVideoElement;
        return video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0;
      }),
    )
    .toBe(true);

  await page.getByRole('button', { name: 'Take screenshot', exact: true }).click();
  const screenshot = page.locator('img[alt="screenshot"]');
  await expect(screenshot).toBeVisible();
  await expect
    .poll(() =>
      screenshot.evaluate((element) => {
        const image = element as HTMLImageElement;
        return image.complete && image.naturalWidth > 0;
      }),
    )
    .toBe(true);
  await expectQuadrantPixels(screenshot, 'Visible screenshot');
  const screenshotActions = page.locator('.c-card').filter({ has: screenshot }).getByRole('button');
  await expect(screenshotActions).toHaveCount(2);
  await expectDownloadMatchesVisibleSource(page, screenshot, screenshotActions.nth(0), 'png');
  await screenshotActions.nth(1).click();
  await expect(screenshot).toHaveCount(0);

  await page.getByRole('button', { name: 'Start recording', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  await preview.evaluate(
    (element) => {
      const video = element as HTMLVideoElement;
      return new Promise<void>((resolve) => {
        let frameCount = 0;
        const waitForFrame = () => {
          video.requestVideoFrameCallback(() => {
            frameCount += 1;
            if (frameCount === 6) {
              resolve();
            } else {
              waitForFrame();
            }
          });
        };
        waitForFrame();
      });
    },
  );

  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const recordedVideo = page.locator('video[src^="blob:"]');
  await expect(recordedVideo).toBeVisible();
  await recordedVideo.evaluate(async (element) => {
    const video = element as HTMLVideoElement;
    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await new Promise<void>((resolve, reject) => {
        video.addEventListener('loadeddata', () => resolve(), { once: true });
        video.addEventListener('error', () => reject(new Error('Recorded video did not decode')), { once: true });
      });
    }
    video.muted = true;
    await video.play();
    await new Promise<void>((resolve) => video.requestVideoFrameCallback(() => resolve()));
    video.pause();
  });
  await expectQuadrantPixels(recordedVideo, 'Visible recorded video');
  const recordedVideoActions = page.locator('.c-card').filter({ has: recordedVideo }).getByRole('button');
  await expect(recordedVideoActions).toHaveCount(2);
  await expectDownloadMatchesVisibleSource(page, recordedVideo, recordedVideoActions.nth(0), 'webm');
  await recordedVideoActions.nth(1).click();
  await expect(recordedVideo).toHaveCount(0);
});
