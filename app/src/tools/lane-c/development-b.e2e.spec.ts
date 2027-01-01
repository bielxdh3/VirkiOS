import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function showsNormalized(target: Locator, expected: string) {
  await expect
    .poll(
      async () =>
        (await target.innerText())
          .replace(/\r/g, '')
          .split('\n')
          .map((line) => line.replace(/\s+/g, ' ').trim())
          .filter((line) => line.length > 0)
          .join('\n'),
      { timeout: 15000 },
    )
    .toBe(expected);
}

const validPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==',
  'base64',
);

test('favicon-generator: builds every favicon size, head tags and ZIP and reports invalid PNG files', async ({
  page,
}) => {
  const tool = texts('favicon-generator');
  await page.goto('/favicon-generator');
  const fileInput = page.locator('input[type="file"]');
  const invalid = page.locator('.c-alert');

  await fileInput.setInputFiles({ name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a png') });
  await expect(invalid).toHaveText(tool['invalid-png-file']);
  await expect(page.locator('img[alt^="Favicon "]')).toHaveCount(0);
  await expect(page.getByTestId('area-content')).toHaveCount(0);
  await expect(page.getByRole('button', { name: tool['tag-download-zip'], exact: true })).toHaveCount(0);

  await fileInput.setInputFiles({ name: 'icon.png', mimeType: 'image/png', buffer: validPng });
  await expect(invalid).toHaveCount(0);
  const previews = page.locator('img[alt^="Favicon "]');
  const sizes = [16, 32, 48, 64, 180, 192, 512];
  await expect(previews).toHaveCount(sizes.length);
  await expect
    .poll(() => previews.evaluateAll((images) => images.map((image) => image.getAttribute('alt'))))
    .toEqual(sizes.map((size) => `Favicon ${size}`));
  await expect
    .poll(() => previews.evaluateAll((images) => images.map((image) => image.getAttribute('width'))))
    .toEqual(sizes.map(String));
  for (const size of sizes) {
    await expect(page.getByText(`${size}×${size}`, { exact: true })).toBeVisible();
  }

  const headTags = join(
    ...sizes.map(
      (size) => `<link rel="icon" type="image/png" sizes="${size}x${size}" href="favicon-${size}x${size}.png">`,
    ),
    ...sizes
      .slice(4)
      .map((size) => `<link rel="apple-touch-icon" sizes="${size}x${size}" href="favicon-${size}x${size}.png">`),
    '<link rel="manifest" href="site.webmanifest">',
  );
  await shows(area(page), headTags);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: tool['tag-download-zip'], exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('favicons.zip');
  const zip = await JSZip.loadAsync(readFileSync(await download.path()));
  expect(Object.keys(zip.files).sort()).toEqual(
    [
      ...sizes.map((size) => `favicon-${size}x${size}.png`),
      'favicon.ico',
      'head-tags.html',
      'site.webmanifest',
    ].sort(),
  );
  expect(await zip.file('head-tags.html')!.async('string')).toBe(headTags);
  expect(await zip.file('site.webmanifest')!.async('string')).toBe(
    JSON.stringify(
      {
        name: '',
        short_name: '',
        icons: sizes.map((size) => ({
          src: `favicon-${size}x${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
        theme_color: '#ffffff',
        background_color: '#ffffff',
        display: 'standalone',
      },
      null,
      2,
    ),
  );
  const ico = await zip.file('favicon.ico')!.async('nodebuffer');
  expect(Array.from(ico.subarray(0, 6))).toEqual([0, 0, 1, 0, 5, 0]);

  await fileInput.setInputFiles({ name: 'broken-again.png', mimeType: 'image/png', buffer: Buffer.from('nope') });
  await expect(invalid).toHaveText(tool['invalid-png-file']);
  await expect(previews).toHaveCount(0);
  await expect(page.getByTestId('area-content')).toHaveCount(0);
  await expect(page.getByRole('button', { name: tool['tag-download-zip'], exact: true })).toHaveCount(0);
});

test('pomodoro-timer: settings, colors, long durations, pause and reset produce the exact timer state', async ({
  page,
}) => {
  const pomodoro = en.tools['pomodoro-timer'];
  const home = pomodoro.Home.text;
  const reset = pomodoro.ResetDropup.text;
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/pomodoro-timer');

  await expect(page.getByText(home['welcome'], { exact: true })).toBeVisible();
  const tab = (label: string) => page.locator('.pomodoro-timer-app .n-tabs-tab').getByText(label, { exact: true });
  await tab(pomodoro.PomodoroApp.text.settings).click();

  const input = (id: string) => page.locator(`#${id}`);
  await expect(input('workInterval')).toHaveValue('25');
  await expect(input('shortBreak')).toHaveValue('5');
  await expect(input('shortBreakCount')).toHaveValue('3');
  await expect(input('longBreak')).toHaveValue('30');
  await input('prefersAlarmSound').click();
  await expect(input('prefersAlarmSound')).toBeChecked();
  await page.locator('.red-dot').click();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pomodoro-app-accent-color'))).toBe(
    '#c93232',
  );
  await page.locator('.green-dot').click();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pomodoro-app-accent-color'))).toBe(
    '#008000',
  );

  await page.locator('.reset-btn').click();
  await expect(input('workInterval')).toHaveValue('25');
  await expect(input('shortBreak')).toHaveValue('5');
  await expect(input('shortBreakCount')).toHaveValue('3');
  await expect(input('longBreak')).toHaveValue('30');
  await expect(input('prefersAlarmSound')).not.toBeChecked();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--pomodoro-app-accent-color'))).toBe(
    '#3b83b0',
  );

  await input('workInterval').fill('120');
  await page.locator('.lets-go').click();
  const counter = page.locator('.counter > span');
  await expect(counter).toHaveText('120:00');

  await tab(pomodoro.PomodoroApp.text.settings).click();
  await input('workInterval').fill('60');
  await page.locator('.lets-go').click();
  await expect(counter).toHaveText('60:00');
  const play = page.locator('.pp-btn-container [role="button"]:visible');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
  await play.click();
  await page.clock.runFor(10_000);
  await expect(counter).toHaveText('59:50');
  await play.click();
  await page.clock.runFor(5_000);
  await expect(counter).toHaveText('59:50');
  await play.click();
  await page.clock.runFor(5_000);
  await expect(counter).toHaveText('59:45');

  await page.getByRole('button', { name: reset.reset, exact: true }).click();
  await expect(page.getByRole('button', { name: reset['reset-all'], exact: true })).toBeVisible();
  await page.getByRole('button', { name: reset['reset-current'], exact: true }).click();
  await expect(page.getByRole('button', { name: reset['reset-current'], exact: true })).toBeHidden();
  await expect(counter).toHaveText('60:00');
  await page.getByRole('button', { name: reset.reset, exact: true }).click();
  await page.getByRole('button', { name: reset['reset-all'], exact: true }).click();
  await expect(counter).toHaveText('60:00');

  await tab(pomodoro.PomodoroApp.text.about).click();
  await expect(page.locator('.about-root h1')).toHaveText(en.home.nav.aboutLabel);
  await expect(page.locator('.about-root h2')).toHaveText([
    pomodoro.PomodoroAbout.text['the-pomodoro-technique'],
    pomodoro.PomodoroAbout.text['five-steps-of-the-pomodoro-technique'],
  ]);
  await expect(page.locator('.about-root ol li')).toHaveText([
    pomodoro.PomodoroAbout.text['decide-on-a-task-and-set-the-timer-25-minutes-is-common'],
    pomodoro.PomodoroAbout.text['work-on-the-task-during-that-time'],
    pomodoro.PomodoroAbout.text['when-the-timer-rings-take-a-short-break-5-10-minutes-is-common'],
    pomodoro.PomodoroAbout.text['keep-repeating-steps-1-3-but-after-your-4th-task-take-a-long-break-instead-of-a-short-break-20-30-minutes-is-common'],
    pomodoro.PomodoroAbout.text['once-the-long-break-is-finished-return-to-step-1'],
  ]);
});

test('pomodoro-timer: completes work, short break, work and long break then resets to work', async ({ page }) => {
  const pomodoro = en.tools['pomodoro-timer'];
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/pomodoro-timer');
  const tab = (label: string) => page.locator('.pomodoro-timer-app .n-tabs-tab').getByText(label, { exact: true });
  await tab(pomodoro.PomodoroApp.text.settings).click();
  await page.locator('#workInterval').fill('1');
  await page.locator('#shortBreak').fill('2');
  await page.locator('#shortBreakCount').fill('1');
  await page.locator('#longBreak').fill('3');
  await page.locator('.lets-go').click();
  const counter = page.locator('.counter > span');
  await expect(counter).toHaveText('01:00');
  const play = page.locator('.pp-btn-container [role="button"]:visible');
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));

  const finish = async (elapsed: number, message: string, next: string) => {
    if (await play.isVisible()) {
      await play.click();
    }
    await page.clock.runFor(elapsed);
    await expect(page.getByText(pomodoro.FinishedPopup.text['timer-finished'], { exact: true })).toBeVisible();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(counter).toHaveText('00:00');
    await page.getByRole('button', { name: pomodoro.FinishedPopup.text.ok, exact: true }).click();
    await expect(counter).toHaveText(next);
    await page.clock.runFor(1_000);
    await expect(page.getByText(pomodoro.FinishedPopup.text['timer-finished'], { exact: true })).toBeHidden();
  };

  await finish(60_200, 'The work interval timer has finished. Next up is a short break.', '02:00');
  await finish(120_200, 'The short break timer has finished. Next up is a work interval.', '01:00');
  await finish(60_200, 'The work interval timer has finished. Next up is a long break.', '03:00');
  await finish(180_200, 'The long break timer has finished. Next up is a work interval.', '01:00');
});

test('swagger-ui-tester: renders JSON and YAML manifests and reports invalid YAML', async ({ page }) => {
  const tool = texts('swagger-ui-tester');
  const open = async (manifest: string) => {
    await page.goto('/swagger-ui-tester');
    await page.getByText(tool['tag-swagger-manifest'], { exact: true }).click();
    const input = page.getByPlaceholder(tool['placeholder-paste-your-swagger-openapi-json-manifest-here']);
    await input.fill(manifest);
    await page.getByRole('button', { name: tool['tag-render-swagger-ui'], exact: true }).click();
  };

  await open(
    JSON.stringify({
      openapi: '3.0.0',
      info: { title: 'Demo API', version: '1.0.0' },
      paths: {
        '/pets': {
          get: { summary: 'List pets', responses: { 200: { description: 'OK' } } },
        },
      },
    }),
  );
  const ui = page.locator('.swagger-ui');
  await expect(ui.locator('.info .title')).toContainText('Demo API');
  await expect(ui.locator('.info .version').first()).toHaveText('1.0.0');
  await expect(ui.locator('.opblock-summary-method')).toHaveText('GET');
  await expect(ui.locator('.opblock-summary-path')).toHaveText('/pets');
  await expect(ui.locator('.opblock-summary-description')).toHaveText('List pets');

  await open(
    join(
      'openapi: 3.0.0',
      'info:',
      '  title: YAML API',
      '  version: 2.0.0',
      'paths:',
      '  /users:',
      '    get:',
      '      summary: List users',
      '      responses:',
      "        '200':",
      '          description: OK',
    ),
  );
  await expect(ui.locator('.info .title')).toContainText('YAML API');
  await expect(ui.locator('.info .version').first()).toHaveText('2.0.0');
  await expect(ui.locator('.opblock-summary-path')).toHaveText('/users');
  await expect(ui.locator('.opblock-summary-description')).toHaveText('List users');

  await open('openapi: [unclosed');
  await expect(page.locator('.c-alert .c-alert--content')).toContainText('YAMLParseError');
});

test('stacktrace-prettier: formats four languages, copies text and Markdown, and downloads PNG', async ({ page }) => {
  const tool = texts('stacktrace-prettier');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/stacktrace-prettier');
  const input = page.getByPlaceholder(tool['placeholder-paste-your-stacktrace-here']);
  const pre = page.locator('pre.stacktrace');
  const markdown = (language: string, trace: string) => `\`\`\`${language}\n${trace}\n\`\`\``;

  const cases = [
    [
      tool['label-net'],
      'csharp',
      'System.Exception: boom\n   at Program.Main(String[] args) in C:\\app\\Program.cs:line 12',
    ],
    [
      tool['label-javascript'],
      'javascript',
      'Error: boom\n    at foo (https://example.com/app.js:10:5)',
    ],
    [tool['label-python'], 'python', 'Traceback (most recent call last):\n  File "app.py", line 3\nValueError: boom'],
    [tool['label-java'], 'java', 'java.lang.RuntimeException: boom\n\tat App.main(App.java:12)'],
  ] as const;

  for (const [label, language, trace] of cases) {
    await page.locator('.n-radio').filter({ has: page.getByText(label, { exact: true }) }).click();
    await input.fill(trace);
    await showsNormalized(
      pre,
      trace
        .replace(/\r/g, '')
        .split('\n')
        .map((line) => line.replace(/\s+/g, ' ').trim())
        .join('\n'),
    );
    const visibleTrace = await pre.innerText();
    await page.getByRole('button', { name: tool['tag-copy-formatted-text'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(visibleTrace);
    await page.getByRole('button', { name: tool['tag-copy-formatted-markdown'], exact: true }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(markdown(language, visibleTrace));
  }

  await page.locator('.n-checkbox').click();
  await expect(pre).toHaveCSS('white-space', 'pre');
  await page.locator('.n-checkbox').click();
  await expect(pre).toHaveCSS('white-space', 'pre-wrap');

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: tool['tag-download-as-png'], exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('stacktrace.png');
  expect(readFileSync(await download.path()).subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
});