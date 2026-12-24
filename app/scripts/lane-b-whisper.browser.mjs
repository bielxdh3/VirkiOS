import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const baseUrl = (process.env.LANE_B_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const audioFixture = fileURLToPath(new URL('./fixtures/lane-b-whisper.wav', import.meta.url));
const expectedWords = 'the blue square has four sides';

function normalizeTranscript(value) {
  return value.toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function waitForTranscript(page, expectedWords, modelName, threadCount, pageErrors, consoleErrors) {
  try {
    await page.waitForFunction(({ expected }) => {
      const text = document.querySelector('#output')?.value ?? '';
      const normalized = text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
      return normalized.includes(expected);
    }, { expected: expectedWords }, { timeout: 120_000 });
  } catch (error) {
    const state = await page.evaluate(() => ({
      output: document.querySelector('#output')?.value?.slice(-2_000),
      module: {
        calledRun: window.Module?.calledRun,
        runtimeInitialized: window.Module?.runtimeInitialized,
        runDependencies: window.Module?.runDependencies,
      },
      buttons: [...document.querySelectorAll('button')]
        .filter((button) => button.getClientRects().length > 0)
        .map((button) => ({ text: button.innerText.trim(), disabled: button.disabled })),
    }));
    throw new Error(`Whisper ${modelName} with ${threadCount} threads did not show ${JSON.stringify(expectedWords)}; state=${JSON.stringify(state)}; pageErrors=${JSON.stringify(pageErrors)}; consoleErrors=${JSON.stringify(consoleErrors)}; waitError=${error.message}`);
  }
  const text = await page.locator('#output').inputValue();
  assert.ok(normalizeTranscript(text).includes(expectedWords), `${modelName} with ${threadCount} threads should display the known spoken sentence; actual output: ${text}`);
}

async function downloadBundledModel(modelName, outputPath) {
  const response = await fetch(`${baseUrl}/whisper/models/ggml-${modelName}.bin`, {
    signal: AbortSignal.timeout(120_000),
  });
  assert.equal(response.status, 200, `the bundled ${modelName} model should be available to the UI test`);
  const model = Buffer.from(await response.arrayBuffer());
  assert.ok(model.length > 70_000_000, `ggml-${modelName}.bin should contain model data`);
  await writeFile(outputPath, model);
}

async function assertWhisperBrowserOutput(modelName, modelPath, audioPath, actionName, audioMode = 'file') {
  const browser = await chromium.launch({
    headless: true,
    ...(audioMode === 'microphone' ? {
      args: [
        '--use-fake-device-for-media-stream',
        '--use-fake-ui-for-media-stream',
        `--use-file-for-fake-audio-capture=${audioPath}`,
      ],
    } : {}),
  });
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  const pageErrors = [];
  const consoleErrors = [];

  try {
    await context.addInitScript(() => localStorage.setItem('locale', 'en'));
    const page = await context.newPage();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    const response = await page.goto(`${baseUrl}/whisper/`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    assert.equal(response?.status(), 200, 'Whisper should load');
    await page.waitForFunction(() =>
      typeof window.Module?.FS_createDataFile === 'function',
    undefined, { timeout: 120_000 });

    await page.locator('#whisper-file').setInputFiles(modelPath);
    await page.waitForFunction(() =>
      document.querySelector('#output')?.value.includes('storeFS: stored model:'),
    undefined, { timeout: 60_000 });
    assert.match(
      await page.locator('#output').inputValue(),
      new RegExp(`loadFile: loading model: ggml-${modelName}\\.bin`),
    );

    if (audioMode === 'microphone') {
      await page.locator('#mic').check();
      await page.locator('#start').click();
      await page.waitForFunction(() => document.querySelector('#stop')?.disabled === false, undefined, { timeout: 10_000 });
      await page.waitForTimeout(5_000);
      await page.locator('#stop').click();
      await page.waitForFunction(() =>
        document.querySelector('#output')?.value.includes('audio recorded, size:'),
      undefined, { timeout: 15_000 });
    } else {
      await page.locator('#whisper-audio-file').setInputFiles(audioPath);
      await page.waitForFunction(() =>
        document.querySelector('#output')?.value.includes('audio loaded, size:'),
      undefined, { timeout: 30_000 });
    }
    await page.locator('#language').selectOption('en');
    const threadSlider = page.locator('#threads');
    const output = page.locator('#output');
    await threadSlider.focus();
    await threadSlider.press('Home');
    const threadCounts = audioMode === 'microphone' ? [8] : Array.from({ length: 16 }, (_, index) => index + 1);
    let currentThreadCount = 1;
    for (const threadCount of threadCounts) {
      while (currentThreadCount < threadCount) {
        await threadSlider.press('ArrowRight');
        currentThreadCount += 1;
      }
      assert.equal(await threadSlider.inputValue(), String(threadCount));
      await output.fill('');
      await page.getByRole('button', { name: actionName, exact: true }).click();
      await waitForTranscript(page, expectedWords, modelName, threadCount, pageErrors, consoleErrors);
    }
    if (audioMode === 'file') {
      await threadSlider.press('Home');
      for (let index = 1; index < 8; index += 1) await threadSlider.press('ArrowRight');
      await output.fill('');
      await page.getByRole('button', { name: 'Translate', exact: true }).click();
      await waitForTranscript(page, expectedWords, modelName, 'Translate', pageErrors, consoleErrors);
    }
    assert.deepEqual(pageErrors, [], 'Whisper should run without uncaught browser errors');
  } finally {
    try {
      await context.close();
    } finally {
      await browser.close();
    }
  }
}

for (const modelName of ['tiny', 'base']) {
  test(`Whisper ${modelName} model transcribes known speech through its file UI`, { timeout: 300_000 }, async () => {
    const tempDirectory = await mkdtemp(path.join(tmpdir(), 'virki-lane-b-whisper-'));
    const modelPath = path.join(tempDirectory, `ggml-${modelName}.bin`);
    try {
      await downloadBundledModel(modelName, modelPath);
      await assertWhisperBrowserOutput(
        modelName,
        modelPath,
        audioFixture,
        'Transcribe',
      );
    } finally {
      await rm(tempDirectory, { recursive: true, force: true });
    }
  });
}

test('Whisper microphone mode transcribes the same known speech from the real recording UI', { timeout: 300_000 }, async () => {
  const tempDirectory = await mkdtemp(path.join(tmpdir(), 'virki-lane-b-whisper-mic-'));
  const modelPath = path.join(tempDirectory, 'ggml-tiny.bin');
  try {
    await downloadBundledModel('tiny', modelPath);
    await assertWhisperBrowserOutput('tiny', modelPath, audioFixture, 'Transcribe', 'microphone');
  } finally {
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
