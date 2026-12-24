import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect, test, type Browser, type Page } from '@playwright/test';

const beforeUrl = process.env.MOTION_BEFORE_URL?.replace(/\/$/, '');
const afterUrl = process.env.MOTION_AFTER_URL?.replace(/\/$/, '');
const outputDirectory = path.resolve(process.env.MOTION_EVIDENCE_DIR ?? 'output/playwright/motion-pass');

const tools = [
  { name: 'ansi-tester', path: '/ansi-escape-tester', title: 'Testador de fuga ANSI' },
  { name: 'converter', path: '/base64-string-converter', title: 'Codificador/decodificador de string Base64' },
  { name: 'generator', path: '/uuid-generator', title: 'Gerador de UUIDs' },
  { name: 'calculator', path: '/percentage-calculator', title: 'Calculadora de porcentagem' },
  { name: 'text-tool', path: '/case-converter', title: 'Conversor de caixa' },
  { name: 'crypto-tool', path: '/jwt-parser', title: 'Analisador JWT' },
];

const viewports = [
  { name: 'desktop-1280', width: 1280, height: 800 },
  { name: 'mobile-375', width: 375, height: 812 },
];

function luminance(color: string) {
  const channels = color.match(/[\d.]+/g)?.slice(0, 3).map(Number);
  if (!channels || channels.length !== 3) {
    throw new Error(`Expected a computed RGB color, received ${color}.`);
  }

  const [red = 0, green = 0, blue = 0] = channels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrastRatio(first: string, second: string) {
  const [lighter = 0, darker = 0] = [luminance(first), luminance(second)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

async function createEvidencePage(browser: Browser, viewport: typeof viewports[number], reducedMotion?: 'reduce') {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    locale: 'pt-BR',
    colorScheme: 'dark',
    ...(reducedMotion ? { reducedMotion } : {}),
  });
  await context.addInitScript(() => localStorage.setItem('locale', 'pt'));
  return { context, page: await context.newPage() };
}

async function openAfter(page: Page, route: string) {
  if (!afterUrl) {
    throw new Error('CI must provide MOTION_AFTER_URL.');
  }
  const response = await page.goto(`${afterUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  expect(response?.status(), `after ${route} should return HTTP 200`).toBe(200);
}

async function capture(page: Page, name: string, animations: 'allow' | 'disabled' = 'allow') {
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({ path: path.join(outputDirectory, `${name}.png`), fullPage: true, animations });
}

for (const tool of tools) {
  for (const viewport of viewports) {
    test(`captures ${tool.name} before and after at ${viewport.width}px`, async ({ browser }) => {
      test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
      test.setTimeout(120_000);

      if (!beforeUrl || !afterUrl) {
        throw new Error('CI must provide both MOTION_BEFORE_URL and MOTION_AFTER_URL.');
      }
      await mkdir(outputDirectory, { recursive: true });

      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
        locale: 'pt-BR',
        colorScheme: 'dark',
      });
      try {
        await context.addInitScript(() => localStorage.setItem('locale', 'pt'));
        const page = await context.newPage();
        for (const [version, baseUrl] of [['before', beforeUrl], ['after', afterUrl]] as const) {
          const response = await page.goto(`${baseUrl}${tool.path}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
          expect(response?.status(), `${version} ${tool.path} should return HTTP 200`).toBe(200);
          await expect(page.locator('.tool-header h1')).toHaveText(tool.title, { timeout: 60_000 });
          await page.waitForFunction(() => (document.querySelector('.tool-content')?.childElementCount ?? 0) > 0);
          await page.evaluate(() => document.fonts.ready.then(() => true));
          await page.screenshot({
            path: path.join(outputDirectory, `${version}-${tool.name}-${viewport.name}.png`),
            fullPage: true,
            animations: 'disabled',
          });
          if (version === 'after' && tool.name === 'ansi-tester') {
            const pickers = page.locator('.tool-content .n-color-picker');
            await expect(pickers.first()).toBeVisible();
            const pickerStyles = await pickers.evaluateAll((elements) => elements.map((element) => {
              const style = getComputedStyle(element);
              const fill = element.querySelector('.n-color-picker__fill');
              return {
                minHeight: style.minHeight,
                minWidth: style.minWidth,
                borderRadius: style.borderRadius,
                fillBackgroundImage: fill ? getComputedStyle(fill).backgroundImage : '',
                fillBorderRadius: fill ? getComputedStyle(fill).borderRadius : '',
              };
            }));
            expect(pickerStyles).toHaveLength(2);
            for (const pickerStyle of pickerStyles) {
              expect(pickerStyle.minHeight).toBe(viewport.width <= 640 ? '44px' : '36px');
              expect(pickerStyle.minWidth).toBe('44px');
              expect(pickerStyle.borderRadius).toBe('8px');
              expect(pickerStyle.fillBackgroundImage).toBe('none');
              expect(pickerStyle.fillBorderRadius).toBe('5px');
            }

            const radios = page.locator('.tool-content .n-radio');
            await expect(radios).toHaveCount(3);
            const radioColors = await radios.first().evaluate((element) => {
              const resolveColor = (token: string) => {
                const probe = document.createElement('span');
                probe.style.color = `var(${token})`;
                element.append(probe);
                const color = getComputedStyle(probe).color;
                probe.remove();
                return color;
              };
              return { controlBorder: resolveColor('--vk-control-border'), brand: resolveColor('--vk-brand') };
            });
            const restingRadio = page.locator('.tool-content .n-radio:not(.n-radio--checked)').first();
            await expect(restingRadio).toBeVisible();
            const restingShadow = await restingRadio.locator('.n-radio__dot').evaluate((element) => getComputedStyle(element).boxShadow);
            expect(restingShadow).toContain(radioColors.controlBorder);

            const selectedRadio = page.locator('.tool-content .n-radio.n-radio--checked').first();
            await expect(selectedRadio).toBeVisible();
            const selectedDot = selectedRadio.locator('.n-radio__dot');
            const selectedStyles = await selectedDot.evaluate((element) => ({
              boxShadow: getComputedStyle(element).boxShadow,
              dotColor: getComputedStyle(element, '::before').backgroundColor,
            }));
            expect(selectedStyles.boxShadow).toContain(radioColors.brand);
            expect(selectedStyles.dotColor).toBe(radioColors.brand);

            const radioInput = selectedRadio.locator('input[type="radio"]');
            await radioInput.focus();
            await expect(radioInput).toBeFocused();
            const focusShadow = await selectedRadio.evaluate((element) => {
              const probe = document.createElement('span');
              probe.style.boxShadow = 'var(--n-box-shadow-focus)';
              element.append(probe);
              const shadow = getComputedStyle(probe).boxShadow;
              probe.remove();
              return shadow;
            });
            await expect.poll(() => selectedDot.evaluate((element) => getComputedStyle(element).boxShadow)).toBe(focusShadow);
          }
          if (version === 'after' && tool.name === 'converter') {
            const input = page.locator('.c-input-text .input-wrapper').first();
            await expect(input).toBeVisible();
            const colors = await input.evaluate((element) => {
              const style = getComputedStyle(element);
              return { border: style.borderColor, background: style.backgroundColor };
            });
            const ratio = contrastRatio(colors.border, colors.background);
            expect(ratio, `resting input border ${colors.border} against ${colors.background}`).toBeGreaterThanOrEqual(3);
            const select = page.locator('.c-select-input').first();
            await expect(select).toBeVisible();
            await expect(select).not.toBeFocused();
            const selectColors = await select.evaluate((element) => {
              const style = getComputedStyle(element);
              return { border: style.borderColor, background: style.backgroundColor };
            });
            const selectRatio = contrastRatio(selectColors.border, selectColors.background);
            expect(selectRatio, `resting select border ${selectColors.border} against ${selectColors.background}`).toBeGreaterThanOrEqual(3);
          }
        }
      }
      finally {
        await context.close();
      }
    });
  }
}

for (const viewport of viewports) {
  test(`captures home console and sidebar states at ${viewport.width}px`, async ({ browser }) => {
    test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
    test.setTimeout(120_000);
    await mkdir(outputDirectory, { recursive: true });

    const { context, page } = await createEvidencePage(browser, viewport);
    try {
      await openAfter(page, '/');
      await expect(page.locator('.console h1')).toBeVisible();
      await capture(page, `after-home-console-${viewport.name}`);

      const sidebar = page.locator('.vk-sidebar');
      if (viewport.width <= 900) {
        await page.locator('.navbar button').first().click();
        await expect(sidebar.locator('a.item').first()).toBeVisible();
        await capture(page, `after-sidebar-open-${viewport.name}`);
      }
      else {
        await expect(sidebar).toBeVisible();
      }

      await sidebar.locator('.items > a.item').nth(1).click();
      await expect(page).toHaveURL(/\/c\/[a-z0-9-]+$/);
      if (viewport.width <= 900) {
        await expect(page.locator('.n-layout-sider')).not.toHaveClass(/drawer-open/);
        await page.locator('.navbar button').first().click();
      }
      await expect(sidebar.locator('.subitems')).toBeVisible();
      await capture(page, `after-sidebar-category-${viewport.name}`);
    }
    finally {
      await context.close();
    }
  });

  test(`captures tool rail and control feedback at ${viewport.width}px`, async ({ browser }) => {
    test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
    test.setTimeout(120_000);
    await mkdir(outputDirectory, { recursive: true });

    const { context, page } = await createEvidencePage(browser, viewport);
    try {
      await openAfter(page, '/uuid-generator');
      await expect(page.locator('.tool-header h1')).toBeVisible();
      const rail = page.locator('.vk-rail');
      await expect(rail).toBeVisible();

      if (viewport.width > 900) {
        const toggle = page.locator('[data-test="rail-toggle"]');
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(rail).toHaveClass(/open/);
        await capture(page, `after-tool-rail-expanded-${viewport.name}`);
      }
      else {
        await expect(rail).toHaveClass(/phone/);
        await capture(page, `after-tool-rail-phone-${viewport.name}`);
      }

      await openAfter(page, '/uuid-generator');
      await expect(page.locator('.tool-header h1')).toBeVisible();
      const firstRailItem = rail.locator('.it').first();
      const nextRailItem = rail.locator('.it').nth(1);
      await firstRailItem.focus();
      await page.keyboard.press('Tab');
      await expect(nextRailItem).toBeFocused();
      await expect(nextRailItem).toBeVisible();
      expect(await nextRailItem.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
      expect(await nextRailItem.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe('2px');
      await capture(page, `after-tool-rail-keyboard-focus-${viewport.name}`);

      const control = page.locator('.tool-content .c-button').first();
      await expect(control).toBeVisible();
      await control.hover();
      await capture(page, `after-control-hover-${viewport.name}`);
      const hoverTransform = await control.evaluate((element) => getComputedStyle(element).transform);
      expect(await control.evaluate((element) => element.matches(':hover'))).toBe(true);
      await page.mouse.down();
      try {
        await expect.poll(() => control.evaluate((element) => element.matches(':active'))).toBe(true);
        await expect(control).toHaveCSS('transform', 'matrix(0.98, 0, 0, 0.98, 0, 0)');
        const pressedTransform = await control.evaluate((element) => getComputedStyle(element).transform);
        expect(pressedTransform).not.toBe(hoverTransform);
        await capture(page, `after-control-press-${viewport.name}`);
      }
      finally {
        await page.mouse.up();
      }
    }
    finally {
      await context.close();
    }
  });

  test(`captures search result entry and replacement state at ${viewport.width}px`, async ({ browser }) => {
    test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
    test.setTimeout(120_000);
    await mkdir(outputDirectory, { recursive: true });

    const { context, page } = await createEvidencePage(browser, viewport);
    try {
      await openAfter(page, '/');
      await expect(page.locator('.console h1')).toBeVisible();
      const search = page.getByRole('combobox');
      await page.keyboard.press('/');
      await expect(search).toBeFocused();
      expect(await search.evaluate((element) => element.matches(':focus-visible'))).toBe(true);
      await capture(page, `after-search-keyboard-focus-${viewport.name}`);
      await page.keyboard.press('Escape');

      await search.fill('base64');
      await expect(search).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByRole('option').first()).toBeVisible();
      const oldResult = page.locator('#home-search-results a.result-link[href$="/base64-string-converter"]');
      await expect(oldResult).toBeVisible();
      await capture(page, `after-search-results-enter-${viewport.name}`);

      await search.fill('uuid');
      await expect(search).toHaveAttribute('aria-expanded', 'true');
      const results = page.getByRole('listbox');
      await expect(results).toBeVisible();
      await expect(page.getByRole('option').first()).toBeVisible();
      const optionIds = await results.locator('[role="option"]').evaluateAll((options) => options.map((option) => option.id));
      expect(new Set(optionIds).size).toBe(optionIds.length);
      const activeId = await search.getAttribute('aria-activedescendant');
      const selectedOption = page.getByRole('option').first();
      const selectedOptionPath = await selectedOption.getAttribute('href');
      expect(activeId).toBe(`home-search-result-${selectedOptionPath}`);
      expect(await oldResult.count()).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
      await capture(page, `after-search-results-replacement-${viewport.name}`);

      await search.fill('base64');
      await expect(page.getByRole('option').first()).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/base64-file-converter$/);
      await expect(page.locator('.tool-header h1')).toBeVisible();
      await capture(page, `after-search-route-transition-${viewport.name}`);
    }
    finally {
      await context.close();
    }
  });

  test(`captures and verifies reduced motion at ${viewport.width}px`, async ({ browser }) => {
    test.skip(process.env.MOTION_EVIDENCE_CAPTURE !== 'true', 'Only runs in the dedicated CI evidence step.');
    test.setTimeout(120_000);
    await mkdir(outputDirectory, { recursive: true });

    const { context, page } = await createEvidencePage(browser, viewport, 'reduce');
    try {
      await openAfter(page, '/');
      await expect(page.locator('html')).toHaveClass(/vk-motion-reduzidas/);
      expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);

      const search = page.getByRole('combobox');
      await search.fill('base64');
      const result = page.getByRole('option').first();
      await expect(result).toBeVisible();
      expect(await result.evaluate((element) => getComputedStyle(element).transitionProperty)).toBe('opacity');
      await capture(page, `after-reduced-motion-results-${viewport.name}`);

      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/base64-file-converter$/);
      await expect(page.locator('.tool-header h1')).toBeVisible();
      await capture(page, `after-reduced-motion-route-${viewport.name}`);
    }
    finally {
      await context.close();
    }
  });
}
