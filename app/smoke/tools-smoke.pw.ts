import { expect, test, type Browser, type BrowserContext, type Download, type Page } from '@playwright/test';
import { basename, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import {
  compactSmokeProgressError,
  knownSmokeFailure,
  markdownReport,
  smokeFunctionalProblem,
  type SmokeFunctionalResult as FunctionalResult,
  type SmokeKnownFailureGroup,
  type SmokeToolResult as ToolResult,
} from './tools-smoke-report';
import {
  hasSmokePageLabel,
  isExpectedSmokeRouteRedirect,
  isMainDocumentNavigationRequest,
  smokeToolMountProblem,
  smokeToolRoot,
  smokeToolLabelTimeoutMs,
  smokeToolNavigationTimeoutMs,
  smokeToolNavigationWaitUntil,
} from './tools-smoke-navigation';
import { shouldFillNumericSmokeInputs, smokeFieldHint, smokeFileFixture, smokeFillsTextBeforeAction, smokeInputValue, smokeNumericSample, smokeProcessesOnUpload, smokeSelectOptions } from './tools-smoke-input';
import {
  closeSmokeContext,
  firstToolActionResult,
  firstSuccessfulDownload,
  smokeContextCloseTimeoutMs,
  waitForDownload,
  withDeadline,
  withSmokeWorkerContext,
} from './tools-smoke-download';
import { clickSmokeAction, closeSmokeSuccessDialogs, firstSmokeActionButton, firstSmokeConfirmationButton, firstSmokeDownloadButton, isSmokeStampExporterReady, smokeButtonName, smokeEnabledButtonSelector } from './tools-smoke-action';
import { isExpectedAbortedAudioRequest, isSmokeBlobUrl, shouldBlockSmokeRequest } from './tools-smoke-request';
import {
  parseToolSmokeShard,
  parseToolSmokeWorkers,
  selectToolSmokeShard,
  smokeToolLocatorTimeoutMs,
  smokeToolFunctionalOutputTimeoutMs,
  smokeToolObservationWindowMs,
  smokeFailureScreenshotTimeoutMs,
  smokeToolTimeouts,
  settleSmokeWorkers,
} from './tools-smoke-scheduling';
import {
  hasChangedPeerValue,
  hasSmokeFunctionalEvidence,
  hasSmokeOutput,
  isSmokeBoldTransform,
  smokeFunctionalStatus,
  smokeIncludesEditableValues,
  smokeProgressSelector,
  serializeSmokeOutputSnapshot,
  smokeOutputControls,
  smokeOutputCopyButtonSelector,
  smokeOutputGroupSelector,
  smokeFileBaseline,
} from './tools-smoke-output';

type CatalogRoute = {
  url: string;
  path: string;
  subApp?: string;
};

type CatalogDiscovery = {
  routes: CatalogRoute[];
  source: 'live' | 'repository';
  warning?: string;
};

type SubAppMenu = {
  prefix: string;
  showcase?: boolean;
  tools: { path: string; category?: string; replaces?: string }[];
};

type ToolFilters = {
  excludeCategoryFilterRegex?: string;
  includeCategoryFilterRegex?: string;
  excludeToolsFilterRegex?: string;
  includeToolsFilterRegex?: string;
};

type RepositoryTool = { path: string; category?: string };

class CatalogAccessDenied extends Error {}

const appRoot = resolve(fileURLToPath(new URL('../', import.meta.url)));
const sourceSubApps = resolve(appRoot, 'src/external-tools');
const baseUrl = process.env.BASE_URL || 'http://127.0.0.1:8473/';
const base = new URL(baseUrl);
const outputDir = resolve(appRoot, process.env.TOOL_SMOKE_OUTPUT_DIR || 'test-results/tools-smoke');
const fixtures = resolve(outputDir, 'fixtures');
const sameOrigin = base.origin;
const sourceTools = resolve(appRoot, 'src/tools');
const publicDir = resolve(appRoot, 'public');
const knownFailures = JSON.parse(readFileSync(resolve(appRoot, 'smoke/known-failures.json'), 'utf8')) as SmokeKnownFailureGroup[];
const generatorPattern = /generate|create|random|refresh|gerar|criar|aleat[oó]rio/i;

function normalizedUrl(value: string): string {
  const url = new URL(value);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  return `${url.origin}${path}${url.search}`;
}

function absoluteToolUrl(path: string): string {
  const root = new URL('.', base);
  return new URL(path.replace(/^\/+/, ''), root).toString();
}

function addRoute(routes: Map<string, CatalogRoute>, url: string, subApp?: string) {
  const absolute = new URL(url, base).toString();
  const key = normalizedUrl(absolute);
  const existing = routes.get(key);
  routes.set(key, {
    url: absolute,
    path: new URL(absolute).pathname,
    subApp: existing?.subApp ?? subApp,
  });
}

function subAppMenus(): { name: string; menu: SubAppMenu }[] {
  return readdirSync(sourceSubApps)
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({
      name: basename(name, '.json'),
      menu: JSON.parse(readFileSync(resolve(sourceSubApps, name), 'utf8')) as SubAppMenu,
    }));
}

function readOptionalJson<T>(path: string, fallback: T): T {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) as T : fallback;
}

function filterAllows(path: string, category: string, filters: ToolFilters): boolean {
  const matches = (pattern: string | undefined, value: string) => Boolean(pattern && new RegExp(pattern, 'i').test(value));
  if (matches(filters.includeToolsFilterRegex, path) || matches(filters.includeCategoryFilterRegex, category)) {
    return true;
  }
  return !matches(filters.excludeToolsFilterRegex, path) && !matches(filters.excludeCategoryFilterRegex, category);
}

function stringProperty(source: string, property: 'path' | 'id' | 'category'): string | undefined {
  return source.match(new RegExp(`^\\s*${property}\\s*:\\s*(['\"])([^'\"]+)\\1`, 'm'))?.[2];
}

function repositoryCatalogRoutes(): CatalogRoute[] {
  const routes = new Map<string, CatalogRoute>();
  const menus = subAppMenus();
  const replacedPaths = new Set(menus.flatMap(({ menu }) => menu.tools.map((tool) => tool.replaces).filter((path): path is string => Boolean(path))));
  const filters = readOptionalJson<ToolFilters>(resolve(publicDir, 'tools-filter.json'), {});
  const settings = readOptionalJson<{ offline?: boolean }>(resolve(publicDir, 'tools-settings.json'), {});

  for (const directory of readdirSync(sourceTools, { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const indexPath = resolve(sourceTools, directory.name, 'index.ts');
    if (!existsSync(indexPath)) continue;
    const source = readFileSync(indexPath, 'utf8');
    const path = stringProperty(source, 'path') ?? (stringProperty(source, 'id') ? `/${stringProperty(source, 'id')}` : undefined);
    if (!path) throw new Error(`Could not derive the catalog route from ${indexPath}.`);
    const category = stringProperty(source, 'category') ?? 'Development';
    const requiresInternet = /defineNetTool\s*\(|\brequiresInternet\s*:\s*true\b/.test(source);
    if (replacedPaths.has(path) || (settings.offline && requiresInternet) || !filterAllows(path, category, filters)) continue;
    addRoute(routes, absoluteToolUrl(path));
  }

  for (const { name, menu } of menus) {
    for (const tool of menu.tools) {
      if (menu.showcase || filterAllows(tool.path, tool.category ?? 'Development', filters)) {
        addRoute(routes, absoluteToolUrl(tool.path), name);
      }
    }
  }

  const externalTools = readOptionalJson<RepositoryTool[]>(resolve(publicDir, 'external-tools.json'), []);
  for (const tool of externalTools) {
    if (filterAllows(tool.path, tool.category ?? 'Development', filters)) {
      addRoute(routes, absoluteToolUrl(tool.path));
    }
  }

  return [...routes.values()].sort((a, b) => a.path.localeCompare(b.path));
}

async function configureSmokeContext(context: BrowserContext, blockedWrites: Set<string>) {
  await context.addInitScript(() => {
    try {
      Object.defineProperty(navigator, 'doNotTrack', { configurable: true, get: () => '1' });
    } catch {}
    try {
      Object.defineProperty(navigator, 'globalPrivacyControl', { configurable: true, get: () => true });
    } catch {}
  });
  await context.route('**/*', async (route) => {
    if (shouldBlockSmokeRequest(route.request().method(), process.env.SMOKE_TARGET, route.request().url(), sameOrigin)) {
      blockedWrites.add(`${route.request().method()} ${route.request().url()}`);
      await route.abort('blockedbyclient');
      return;
    }
    await route.continue();
  });
}

async function discoverLiveCatalog(browser: Browser): Promise<CatalogRoute[]> {
  const routes = new Map<string, CatalogRoute>();
  const blockedWrites = new Set<string>();
  const context = await browser.newContext({ locale: 'en-US', serviceWorkers: 'block' });
  await configureSmokeContext(context, blockedWrites);
  const page = await context.newPage();

  try {
    const response = await page.goto(base.toString(), { waitUntil: 'domcontentloaded', timeout: 20_000 });
    if (response?.status() === 403) {
      throw new CatalogAccessDenied('The live catalog homepage returned HTTP 403.');
    }
    if (!response || response.status() >= 400) {
      throw new Error(`Catalog home returned ${response?.status() ?? 'no response'}`);
    }
    await page.locator('input[role="combobox"]').waitFor({ state: 'attached', timeout: 10_000 });
    await page.locator('input[role="combobox"]').evaluate((input) => (input as HTMLInputElement).blur());
    await page.keyboard.press('/');

    const categoryLinks = await page.locator('#home-search-results a[href*="/c/"]').evaluateAll((anchors) =>
      anchors.map((anchor) => (anchor as HTMLAnchorElement).href),
    );
    if (categoryLinks.length === 0) {
      throw new Error('The live home page did not expose any category links from the catalog.');
    }

    for (const categoryUrl of [...new Set(categoryLinks)]) {
      const categoryResponse = await page.goto(categoryUrl, { waitUntil: 'domcontentloaded', timeout: 20_000 });
      if (categoryResponse?.status() === 403) {
        throw new CatalogAccessDenied(`The live catalog category returned HTTP 403: ${categoryUrl}`);
      }
      if (!categoryResponse || categoryResponse.status() >= 400) {
        throw new Error(`Catalog category ${categoryUrl} returned ${categoryResponse?.status() ?? 'no response'}`);
      }
      await page.locator('.category-page').waitFor({ state: 'visible', timeout: 10_000 });
      const toolLinks = await page.locator('.category-page a.row-link').evaluateAll((anchors) =>
        anchors.map((anchor) => (anchor as HTMLAnchorElement).href),
      );
      for (const toolUrl of toolLinks) {
        addRoute(routes, toolUrl);
      }
    }
  } finally {
    await context.close();
  }

  // The live category pages contain all menu tools. Include showcase sub-app routes
  // as well; they are deliberately absent from the category menu.
  for (const { name: appName, menu } of subAppMenus()) {
    for (const tool of menu.tools) {
      addRoute(routes, absoluteToolUrl(tool.path), appName);
    }
  }

  return [...routes.values()].sort((a, b) => a.path.localeCompare(b.path));
}

// Without a secure context, Web Crypto, AudioWorklet and SharedArrayBuffer are missing and tools fail for the wrong reason.
async function assertSecureContext(browser: Browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    await configureSmokeContext(context, new Set());
    const page = await context.newPage();
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    if (!(await page.evaluate(() => window.isSecureContext))) {
      throw new Error(`The smoke browser does not treat ${sameOrigin} as a secure context.`);
    }
  } finally {
    await context.close();
  }
}

async function discoverCatalog(browser: Browser): Promise<CatalogDiscovery> {
  try {
    return { routes: await discoverLiveCatalog(browser), source: 'live' };
  } catch (error) {
    if (!(error instanceof CatalogAccessDenied)) throw error;
    const routes = repositoryCatalogRoutes();
    if (routes.length === 0) {
      throw new Error(`${error.message} The repository catalog contained no routes.`);
    }
    return {
      routes,
      source: 'repository',
      warning: `${error.message} Testing ${routes.length} routes from the repository catalog.`,
    };
  }
}

function isCloudflareInsightsUrl(value: string): boolean {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return hostname === 'cloudflareinsights.com' || hostname.endsWith('.cloudflareinsights.com');
  } catch {
    return false;
  }
}

async function outputSnapshot(page: Page, includeVisibleText = true, includeEditableValues = false): Promise<string> {
  const snapshot = await (await smokeToolRoot(page)).evaluate((root, { groupSelector, copyButtonSelector, includeEditableValues, progressSelector }) => {
    const progressText = [...root.querySelectorAll(progressSelector)].map((node) => {
      const element = node as HTMLElement;
      const text = (typeof element.innerText === 'string' ? element.innerText : element.textContent ?? '').trim();
      const value = element.getAttribute('aria-valuetext') ?? element.getAttribute('aria-valuenow');
      return text || (value === null ? '' : value.endsWith('%') ? value : `${value}%`);
    }).filter(Boolean);
    const visibleOutputText = root.cloneNode(true) as HTMLElement;
    visibleOutputText.querySelectorAll('input, textarea, select, button, label, [contenteditable="true"]').forEach((node) => node.remove());
    visibleOutputText.querySelectorAll(progressSelector).forEach((node) => node.remove());
    const selectors = [
      'textarea[readonly]',
      'input[readonly]',
      'pre',
      'code',
      'output',
      '[class*="output"]',
      '[class*="result"]',
      'canvas',
      'img',
      'audio',
      'video',
    ].join(',');
    const values = [...root.querySelectorAll(selectors)].filter((node) => !node.closest(progressSelector)).map((node) => {
      const element = node as HTMLInputElement | HTMLTextAreaElement | HTMLElement;
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        return element.value.trim();
      }
      if (element instanceof HTMLCanvasElement) {
        try {
          const context = element.getContext('2d', { willReadFrequently: true });
          if (!context || !element.width || !element.height) return `${element.width}x${element.height}`;
          const points = [
            [0, 0],
            [Math.floor(element.width / 2), Math.floor(element.height / 2)],
            [element.width - 1, element.height - 1],
          ];
          const samples = points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data].join(','));
          return `${element.width}x${element.height}:${samples.join(';')}`;
        } catch {
          return `${element.width}x${element.height}`;
        }
      }
      if (element instanceof HTMLImageElement) {
        return `${element.naturalWidth}x${element.naturalHeight}:${element.currentSrc || element.src}`;
      }
      if (element instanceof HTMLMediaElement) {
        return `${element.currentSrc || element.src}:${element.duration}`;
      }
      return (typeof element.innerText === 'string' ? element.innerText : element.textContent ?? '').trim();
    }).filter((value) => value && !/^(?:processing|loading|converting|working|please wait|carregando|processando|convertendo|aguarde)(?:[.\s\u2026]*)$/i.test(value));
    const copyableValues = [...root.querySelectorAll('input, textarea')]
      .filter((node) => node.closest(groupSelector)?.querySelector(copyButtonSelector))
      .map((node) => (node as HTMLInputElement | HTMLTextAreaElement).value.trim())
      .filter(Boolean);
    const editableValues = includeEditableValues
      ? [...root.querySelectorAll('input:not([readonly]), textarea:not([readonly])')]
        .map((node) => (node as HTMLInputElement | HTMLTextAreaElement).value.trim())
        .filter(Boolean)
      : [];
    const text = typeof visibleOutputText.innerText === 'string' ? visibleOutputText.innerText : visibleOutputText.textContent ?? '';
    return { text: text.trim(), values: [...values, ...copyableValues, ...editableValues], progressText };
  }, {
    groupSelector: smokeOutputGroupSelector,
    copyButtonSelector: smokeOutputCopyButtonSelector,
    includeEditableValues,
    progressSelector: smokeProgressSelector,
  });
  return serializeSmokeOutputSnapshot(snapshot.text, snapshot.values, includeVisibleText, snapshot.progressText);
}

test('reads SVG progress text without failing the output snapshot', async ({ page }) => {
  await page.setContent('<div class="tool-content"><svg role="progressbar" aria-valuenow="38"><text>38%</text></svg></div>');

  await expect(outputSnapshot(page)).resolves.toBe('{"text":"","values":[]}');
});

async function firstActionButton(root: ReturnType<Page['locator']>, page: Page) {
  const confirmation = await firstSmokeConfirmationButton(page.locator(`${smokeEnabledButtonSelector}:visible`));
  if (confirmation) return confirmation;
  const buttons = root.locator(`${smokeEnabledButtonSelector}:visible`);
  return firstSmokeActionButton(buttons);
}

async function exerciseDeadPixelTool(page: Page, root: ReturnType<Page['locator']>): Promise<FunctionalResult> {
  try {
    const action = await firstActionButton(root, page);
    if (!action) return { kind: 'interactive', status: 'failed', error: 'The dead-pixel start control is unavailable.' };
    await clickSmokeAction(page, action);
    const body = page.frameLocator('iframe.dead-pixel-iframe').locator('body');
    await body.waitFor({ state: 'visible', timeout: smokeToolLocatorTimeoutMs });
    const before = await body.evaluate((element) => getComputedStyle(element).backgroundColor);
    await body.press('ArrowRight');
    const after = await body.evaluate((element) => getComputedStyle(element).backgroundColor);
    await page.keyboard.press('Escape').catch(() => undefined);
    return before && after && before !== after
      ? { kind: 'interactive', status: 'passed' }
      : { kind: 'interactive', status: 'failed', error: 'ArrowRight did not change the dead-pixel test color.' };
  } catch (error) {
    return { kind: 'interactive', status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

async function exerciseMicrophoneTester(root: ReturnType<Page['locator']>): Promise<FunctionalResult> {
  const controls = root.locator('.control-buttons button:visible');
  try {
    if (await controls.count() < 2) {
      return { kind: 'interactive', status: 'failed', error: 'The microphone start and stop controls are unavailable.' };
    }
    const start = controls.nth(0);
    const stop = controls.nth(1);
    await start.click();
    await expect(start).toHaveClass(/(?:^|\s)disabled(?:\s|$)/, { timeout: smokeToolFunctionalOutputTimeoutMs });
    await expect(stop).not.toHaveClass(/(?:^|\s)disabled(?:\s|$)/, { timeout: smokeToolFunctionalOutputTimeoutMs });
    await stop.click();
    await expect(start).not.toHaveClass(/(?:^|\s)disabled(?:\s|$)/, { timeout: smokeToolFunctionalOutputTimeoutMs });
    await expect(stop).toHaveClass(/(?:^|\s)disabled(?:\s|$)/, { timeout: smokeToolFunctionalOutputTimeoutMs });
    return { kind: 'interactive', status: 'passed' };
  } catch (error) {
    return { kind: 'interactive', status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

async function exerciseSecurityChecklist(page: Page, root: ReturnType<Page['locator']>): Promise<FunctionalResult> {
  try {
    const checkbox = root.getByRole('checkbox').first();
    if (await checkbox.count() === 0) {
      return { kind: 'interactive', status: 'failed', error: 'The checklist has no checkbox to exercise.' };
    }
    const before = await checkbox.getAttribute('aria-checked');
    if (before === null) {
      return { kind: 'interactive', status: 'failed', error: 'The checklist checkbox exposes no checked state.' };
    }
    await checkbox.click();
    await expect(checkbox).not.toHaveAttribute('aria-checked', before, { timeout: smokeToolFunctionalOutputTimeoutMs });
    return { kind: 'interactive', status: 'passed' };
  } catch (error) {
    return { kind: 'interactive', status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

async function fillFileToolMetadataOptions(root: ReturnType<Page['locator']>, route: CatalogRoute): Promise<void> {
  if (!smokeFillsTextBeforeAction(route.path)) return;

  const fields = root.locator('input[type="text"]:visible:not([readonly]):not([disabled]), input[type="number"]:visible:not([readonly]):not([disabled]), input[type="date"]:visible:not([readonly]):not([disabled]), textarea:visible:not([readonly]):not([disabled])');
  for (let index = 0; index < await fields.count(); index += 1) {
    const field = fields.nth(index);
    const hint = await field.evaluate(smokeFieldHint);
    const type = await field.getAttribute('type') ?? 'text';
    await field.fill(smokeInputValue(route.path, hint, type, index));
  }
}

async function waitForOutputChange(
  page: Page,
  before: string,
  timeout = 4_000,
  includeVisibleText = true,
  includeEditableValues = false,
): Promise<boolean> {
  const deadline = Date.now() + timeout;
  let lastObservedSnapshot = before;
  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return false;
    try {
      const changed = await page.waitForFunction(({ initial, includeText, groupSelector, copyButtonSelector, includeEditableValues, progressSelector }) => {
        const root = document.querySelector('.tool-content') ?? document.querySelector('main') ?? document.body;
        const progressText = [...root.querySelectorAll(progressSelector)].map((node) => {
          const element = node as HTMLElement;
          const text = (typeof element.innerText === 'string' ? element.innerText : element.textContent ?? '').trim();
          const value = element.getAttribute('aria-valuetext') ?? element.getAttribute('aria-valuenow');
          return text || (value === null ? '' : value.endsWith('%') ? value : `${value}%`);
        }).filter(Boolean);
        const visibleOutputText = root.cloneNode(true) as HTMLElement;
        visibleOutputText.querySelectorAll('input, textarea, select, button, label, [contenteditable="true"]').forEach((node) => node.remove());
        visibleOutputText.querySelectorAll(progressSelector).forEach((node) => node.remove());
        const selectors = [
          'textarea[readonly]', 'input[readonly]', 'pre', 'code', 'output', '[class*="output"]',
          '[class*="result"]', 'canvas', 'img', 'audio', 'video',
        ].join(',');
        const values = [...root.querySelectorAll(selectors)].filter((node) => !node.closest(progressSelector)).map((node) => {
          const element = node as HTMLInputElement | HTMLTextAreaElement | HTMLCanvasElement | HTMLImageElement | HTMLElement;
          if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) return element.value.trim();
          if (element instanceof HTMLCanvasElement) {
            try {
              const context = element.getContext('2d', { willReadFrequently: true });
              if (!context || !element.width || !element.height) return `${element.width}x${element.height}`;
              const points = [[0, 0], [Math.floor(element.width / 2), Math.floor(element.height / 2)], [element.width - 1, element.height - 1]];
              const samples = points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data].join(','));
              return `${element.width}x${element.height}:${samples.join(';')}`;
            }
            catch { return `${element.width}x${element.height}`; }
          }
          if (element instanceof HTMLImageElement) return `${element.naturalWidth}x${element.naturalHeight}:${element.currentSrc || element.src}`;
          if (element instanceof HTMLMediaElement) return `${element.currentSrc || element.src}:${element.duration}`;
          return (typeof element.innerText === 'string' ? element.innerText : element.textContent ?? '').trim();
        }).filter((value) => value && !/^(?:processing|loading|converting|working|please wait|carregando|processando|convertendo|aguarde)(?:[.\s\u2026]*)$/i.test(value));
        const copyableValues = [...root.querySelectorAll('input, textarea')]
          .filter((node) => node.closest(groupSelector)?.querySelector(copyButtonSelector))
          .map((node) => (node as HTMLInputElement | HTMLTextAreaElement).value.trim())
          .filter(Boolean);
        const editableValues = includeEditableValues
          ? [...root.querySelectorAll('input:not([readonly]), textarea:not([readonly])')]
            .map((node) => (node as HTMLInputElement | HTMLTextAreaElement).value.trim())
            .filter(Boolean)
          : [];
        const outputValues = [...values, ...copyableValues, ...editableValues];
        const visibleText = typeof visibleOutputText.innerText === 'string' ? visibleOutputText.innerText : visibleOutputText.textContent ?? '';
        const text = includeText ? visibleText.trim() : '';
        const snapshot = JSON.stringify({ text, values: outputValues });
        return snapshot !== initial && (includeText ? text.length > 0 || outputValues.length > 0 : outputValues.length > 0)
          ? { text, values: outputValues, progressText }
          : false;
      }, {
        initial: lastObservedSnapshot,
        includeText: includeVisibleText,
        groupSelector: smokeOutputGroupSelector,
        copyButtonSelector: smokeOutputCopyButtonSelector,
        includeEditableValues,
        progressSelector: smokeProgressSelector,
      }, { timeout: remaining });
      try {
        const snapshot = await changed.jsonValue() as { text?: unknown; values?: unknown; progressText?: unknown } | false;
        if (!snapshot || typeof snapshot !== 'object') return false;
        const text = typeof snapshot.text === 'string' ? snapshot.text : '';
        const values = Array.isArray(snapshot.values) ? snapshot.values.filter((value): value is string => typeof value === 'string') : [];
        const progressText = Array.isArray(snapshot.progressText)
          ? snapshot.progressText.filter((value): value is string => typeof value === 'string')
          : [];
        const normalizedSnapshot = serializeSmokeOutputSnapshot(text, values, includeVisibleText, progressText);
        if (hasSmokeOutput(before, normalizedSnapshot)) return true;
        lastObservedSnapshot = JSON.stringify({ text, values });
      } finally {
        await changed.dispose();
      }
    } catch {
      return false;
    }
  }
  return false;
}

const smokeOutputRefreshTrackerKey = '__virkiSmokeOutputRefreshTracker';

async function prepareSameValueOutputRefresh(page: Page, timeout = smokeToolFunctionalOutputTimeoutMs): Promise<() => Promise<boolean>> {
  const outputSelector = 'input[readonly], textarea[readonly], pre, code, output, [class*="output" i], [class*="result" i], canvas, img, audio, video';
  await page.evaluate(({ key, progressSelector, outputSelector, groupSelector, copyButtonSelector }) => {
    const root = document.querySelector('.tool-content') ?? document.querySelector('main') ?? document.body;
    const collect = () => [...root.querySelectorAll('*')].flatMap((node) => {
      if (!(node instanceof HTMLElement) || node.closest(`button, label, [contenteditable="true"], ${progressSelector}`)) return [];
      const outputNode = node.matches(outputSelector);
      const copyableInput = (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement)
        && Boolean(node.closest(groupSelector)?.querySelector(copyButtonSelector));
      if (!outputNode && !copyableInput) return [];
      let value = '';
      if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) value = node.value.trim();
      else if (node instanceof HTMLCanvasElement) value = `${node.width}x${node.height}`;
      else if (node instanceof HTMLImageElement) value = `${node.naturalWidth}x${node.naturalHeight}:${node.currentSrc || node.src}`;
      else if (node instanceof HTMLMediaElement) value = `${node.currentSrc || node.src}:${node.duration}`;
      else value = node.innerText.trim();
      return value ? [{ node, value }] : [];
    });
    const before = collect();
    const state: { refreshed: boolean; observer?: MutationObserver } = { refreshed: false };
    state.observer = new MutationObserver(() => {
      const current = collect();
      state.refreshed = before.some((previous) => !root.contains(previous.node)
        && current.some((next) => next.node !== previous.node && next.value === previous.value));
      if (state.refreshed) state.observer?.disconnect();
    });
    state.observer.observe(root, { childList: true, subtree: true, characterData: true });
    (window as unknown as Record<string, unknown>)[key] = state;
  }, {
    key: smokeOutputRefreshTrackerKey,
    progressSelector: smokeProgressSelector,
    outputSelector,
    groupSelector: smokeOutputGroupSelector,
    copyButtonSelector: smokeOutputCopyButtonSelector,
  });

  return () => page.waitForFunction((key) => {
    const state = (window as unknown as Record<string, unknown>)[key] as { refreshed?: boolean } | undefined;
    return state?.refreshed === true;
  }, smokeOutputRefreshTrackerKey, { timeout })
    .then(async (refreshed) => Boolean(await refreshed.jsonValue()))
    .catch(() => false)
    .finally(async () => {
      await page.evaluate((key) => {
        const pageWindow = window as unknown as Record<string, unknown>;
        const state = pageWindow[key] as { observer?: MutationObserver } | undefined;
        state?.observer?.disconnect();
        delete pageWindow[key];
      }, smokeOutputRefreshTrackerKey).catch(() => undefined);
    });
}

test('does not count remounted help text when an interactive result stays stale', async ({ page }) => {
  await page.setContent('<main class="tool-content"><div class="result">Heads</div><p class="help">Click to flip.</p></main>');
  const waitForRefresh = await prepareSameValueOutputRefresh(page, 100);
  const refreshed = waitForRefresh();
  await page.locator('.help').evaluate((node) => node.replaceWith(node.cloneNode(true)));

  await expect(refreshed).resolves.toBe(false);
});

test('keeps waiting after a progress percentage changes before the result appears', async ({ page }) => {
  await page.setContent(`
    <main class="tool-content">
      <div class="progress" role="progressbar" aria-valuenow="0">0%</div>
      <div class="c-input-text"><input readonly value="0%"><button aria-label="Copy"></button></div>
      <pre class="result"></pre>
    </main>
  `);
  const before = await outputSnapshot(page);
  let resolved = false;
  const outputChange = waitForOutputChange(page, before, 300).then((changed) => {
    resolved = true;
    return changed;
  });
  await page.locator('[role="progressbar"]').evaluate((node) => {
    node.textContent = '38%';
    node.setAttribute('aria-valuenow', '38');
  });
  await page.locator('input').evaluate((node) => {
    (node as HTMLInputElement).value = '38%';
  });
  await page.waitForTimeout(60);
  expect(resolved).toBe(false);

  await page.locator('.result').evaluate((node) => {
    node.textContent = 'Converted result';
  });
  await expect(outputChange).resolves.toBe(true);
});

function numericSample(minAttr: string | null, maxAttr: string | null, stepAttr: string | null, preferred: number): number {
  const min = minAttr === null ? 0 : Number(minAttr);
  const max = maxAttr === null ? 100 : Number(maxAttr);
  const parsedStep = stepAttr === null ? 1 : Number(stepAttr);
  const step = Number.isFinite(parsedStep) && parsedStep > 0 ? parsedStep : 1;
  const base = Number.isFinite(min) ? min : 0;
  const lower = Number.isFinite(min) ? min : 0;
  const upper = Number.isFinite(max) ? max : 100;
  const minStepIndex = Math.ceil((lower - base) / step);
  const maxStepIndex = Math.floor((upper - base) / step);
  const stepIndex = Math.min(maxStepIndex, Math.max(minStepIndex, Math.round((preferred - base) / step)));
  const value = base + stepIndex * step;
  return Number(value.toFixed(10));
}

async function visibleToolError(root: ReturnType<Page['locator']>): Promise<string | undefined> {
  const errorNodes = root.locator('[role="alert"], [data-test*="error"], .error, [class*="error"]:visible');
  const messages: string[] = [];
  for (let index = 0; index < await errorNodes.count(); index += 1) {
    const message = (await errorNodes.nth(index).innerText().catch(() => '')).trim();
    if (message && /error|erro|fail|falha|invalid|inv[aá]lid|could not|cannot|n[aã]o foi/i.test(message)) messages.push(message);
  }
  return messages.length ? [...new Set(messages)].join(' | ') : undefined;
}

// Filling the textarea changes the page by itself, so only a change made by a format button counts.
async function exerciseUnicodeFormatter(root: ReturnType<Page['locator']>, route: CatalogRoute): Promise<FunctionalResult> {
  try {
    const textarea = root.locator('textarea:visible').first();
    await textarea.fill(smokeInputValue(route.path, 'Text'));
    const baseline = await textarea.inputValue();
    await textarea.selectText();
    await root.locator('button[title="Bold"]').click({ timeout: 3_000 });
    return isSmokeBoldTransform(baseline, await textarea.inputValue())
      ? { kind: 'text', status: 'passed' }
      : { kind: 'text', status: 'failed', error: 'The Bold button did not transform the selected text.' };
  } catch (error) {
    return { kind: 'text', status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

async function exerciseTool(page: Page, route: CatalogRoute): Promise<FunctionalResult> {
  const timeouts = smokeToolTimeouts(route.path);
  const mountProblem = await smokeToolMountProblem(page, Boolean(route.subApp));
  if (mountProblem) return { kind: 'route', status: 'failed', error: mountProblem };
  const root = await smokeToolRoot(page);
  if (route.path === '/dead-pixel') return exerciseDeadPixelTool(page, root);
  if (route.path === '/mic-tester') return exerciseMicrophoneTester(root);
  if (route.path === '/security-checklist') return exerciseSecurityChecklist(page, root);
  if (route.path === '/unicode-formatter') return exerciseUnicodeFormatter(root, route);
  const scopedFileInputs = root.locator('input[type="file"]:not([webkitdirectory])');
  const scopedFileCount = await scopedFileInputs.count();
  // Some dropzones mount their native file input outside the tool content wrapper.
  const fileInputs = scopedFileCount > 0 ? scopedFileInputs : page.locator('input[type="file"]:not([webkitdirectory])');
  const fileCount = scopedFileCount || await fileInputs.count();

  if (fileCount > 0) {
    const includeEditableValues = smokeIncludesEditableValues(route.path);
    const uploads: { input: ReturnType<typeof root.locator>; fixture: string; multiple: boolean }[] = [];
    for (let index = 0; index < fileCount; index += 1) {
      const input = fileInputs.nth(index);
      const accept = await input.getAttribute('accept') ?? '';
      const fixture = smokeFileFixture(accept, route.path, fixtures);
      if (!fixture) {
        return { kind: 'file', status: 'skipped', error: `No safe fixture matches accept="${accept}" on file input ${index + 1}.` };
      }
      uploads.push({ input, fixture, multiple: await input.getAttribute('multiple') !== null });
    }
    const downloadWaiters = [waitForDownload(page)];
    try {
      const beforeUpload = await outputSnapshot(page, true, includeEditableValues);
      for (const upload of uploads) {
        // The first upload can replace the page's other inputs.
        if (!await upload.input.count()) continue;
        await upload.input.setInputFiles(upload.multiple ? [upload.fixture, upload.fixture] : upload.fixture);
      }
      // The second picture's input only appears among the options once the first file is in.
      if (route.path === '/image-compose') {
        await root.locator('input[type="file"][accept="image/*"]').last().setInputFiles(uploads[0].fixture);
      }
      await fillFileToolMetadataOptions(root, route);
      if (route.path === '/csv-split') {
        const rowsPerPart = root.locator('.n-input-number input:visible').first();
        if (await rowsPerPart.count()) {
          await rowsPerPart.fill(String(smokeNumericSample(route.path, 0)));
        }
      }
      if (route.path === '/audio-converter') {
        const outputFormat = root.locator('[role="combobox"]:visible').first();
        if (await outputFormat.count()) {
          const current = await outputFormat.inputValue().catch(async () =>
            await outputFormat.getAttribute('aria-valuetext') ?? await outputFormat.innerText().catch(() => ''),
          );
          await outputFormat.click();
          const options = page.getByRole('option');
          for (let index = 0; index < await options.count(); index += 1) {
            const option = options.nth(index);
            const name = (await option.innerText().catch(() => '')).trim();
            if (name && name.toLowerCase() !== current.toLowerCase()) {
              await option.click();
              break;
            }
          }
        }
      }
      if (route.path === '/pdf/add-stamps') {
        // A viewer that never becomes ready still fails below, on the missing download.
        await page.waitForFunction(isSmokeStampExporterReady, undefined, { timeout: 15_000 }).catch(() => undefined);
      }
      const { action, baseline } = await smokeFileBaseline({
        beforeUpload,
        // Closed before each reading, so closing a dialog never counts as the action's output.
        snapshot: async () => {
          await page.evaluate(closeSmokeSuccessDialogs);
          return outputSnapshot(page, true, includeEditableValues);
        },
        wait: () => page.waitForTimeout(500),
        findAction: async () => smokeProcessesOnUpload(route.path) ? undefined : firstActionButton(root, page),
        hasAction: route.path === '/omni/csv/csv-to-xml'
          ? async () => Boolean(await firstSmokeActionButton(root.locator('button:visible')))
          : undefined,
      });
      const outputChanged = waitForOutputChange(page, baseline, timeouts.functionalOutput, true, includeEditableValues);
      const actionName = action ? await smokeButtonName(action) : '';
      if (action) {
        downloadWaiters.push(waitForDownload(page));
        await clickSmokeAction(page, action);
      }
      const result = await firstToolActionResult(firstSuccessfulDownload(downloadWaiters), outputChanged);
      const error = await visibleToolError(root);
      if (error) return { kind: 'file', status: 'failed', error: `The tool displayed an error: ${error}` };
      let downloaded = Boolean(result.download);
      if (!result.download && action && !/download|baixar/i.test(actionName)) {
        const downloadAction = await firstSmokeDownloadButton(root.locator(`${smokeEnabledButtonSelector}:visible`));
        if (downloadAction) {
          const download = waitForDownload(page);
          await clickSmokeAction(page, downloadAction);
          downloaded = Boolean(await download);
        }
      }
      const finalError = await visibleToolError(root);
      if (finalError) return { kind: 'file', status: 'failed', error: `The tool displayed an error: ${finalError}` };
      const finalSnapshot = await outputSnapshot(page, true, includeEditableValues);
      return downloaded || hasSmokeOutput(baseline, finalSnapshot)
        ? { kind: 'file', status: 'passed' }
        : {
          kind: 'file',
          status: 'failed',
          error: !action && route.path === '/omni/csv/csv-to-xml'
            ? 'No enabled file action appeared after upload; the uploaded fixture produced no visible result or download.'
            : 'The uploaded fixture produced no visible result or download.',
        };
    } catch (error) {
      return { kind: 'file', status: 'failed', error: error instanceof Error ? error.message : String(error) };
    }
  }

  const action = await firstActionButton(root, page);
  const numberInputs = root.locator('input[type="number"]:visible:not([readonly]):not([disabled]), [role="spinbutton"]:visible:not([readonly]):not([disabled]), .n-input-number input:visible:not([readonly]):not([disabled])');
  const unitConverterInputs = root.locator('.n-input-group .n-input-number input:visible:not([readonly]):not([disabled])');
  const unitConverter = await root.locator('.n-input-group').count() > 1 && await unitConverterInputs.count() > 1;
  const editable = root.locator('textarea:visible:not([readonly]):not([disabled]), input[type="text"]:visible:not([readonly]):not([disabled]):not([role="spinbutton"]), input[type="search"]:visible:not([readonly]):not([disabled]), input[type="url"]:visible:not([readonly]):not([disabled]), input[type="email"]:visible:not([readonly]):not([disabled]), input[type="date"]:visible:not([readonly]):not([disabled]), input[type="color"]:visible:not([readonly]):not([disabled]), [contenteditable="true"]:visible');
  const passwords = root.locator('input[type="password"]:visible:not([readonly]):not([disabled])');
  const editableDescriptors = await Promise.all(Array.from({ length: await editable.count() }, async (_, index) => {
    const field = editable.nth(index);
    const [descriptor, hint] = await Promise.all([
      field.evaluate((element, { groupSelector, copyButtonSelector }) => ({
        value: element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element.value : element.textContent ?? '',
        copyable: Boolean(element.closest(groupSelector)?.querySelector(copyButtonSelector)),
        numericWidget: Boolean(element.closest('.n-input-number, [role="spinbutton"]')),
      }), { groupSelector: smokeOutputGroupSelector, copyButtonSelector: smokeOutputCopyButtonSelector }),
      field.evaluate(smokeFieldHint),
    ]);
    return { index, ...descriptor, hint };
  }));
  const outputControlIndexes = new Set(smokeOutputControls(editableDescriptors, route.path).map(({ index }) => index));
  const numericWidgetIndexes = new Set(editableDescriptors.filter(({ numericWidget }) => numericWidget).map(({ index }) => index));
  const actionName = action ? await smokeButtonName(action) : '';
  const hasGeneratorAction = generatorPattern.test(actionName);
  const kind = hasGeneratorAction ? 'generator' : await numberInputs.count() > 0 ? 'calculator' : await editable.count() > 0 ? 'text' : 'interactive';
  const includeVisibleText = true;
  const includeEditableValues = smokeIncludesEditableValues(route.path);
  const before = await outputSnapshot(page, includeVisibleText, includeEditableValues);
  let changedUnitOutput = false;
  let calculatorInputsChanged = false;

  try {
    if (shouldFillNumericSmokeInputs(kind)) {
      const calculatorValuesBefore = await numberInputs.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
      const valuesBefore = unitConverter
        ? await unitConverterInputs.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value))
        : [];
      for (let index = 0; index < await numberInputs.count(); index += 1) {
        if (unitConverter && index > 0) break;
        const input = numberInputs.nth(index);
        const minAttr = await input.getAttribute('min');
        const maxAttr = await input.getAttribute('max');
        const stepAttr = await input.getAttribute('step');
        const candidate = smokeNumericSample(route.path, index);
        const value = numericSample(minAttr, maxAttr, stepAttr, candidate);
        await input.fill(String(value));
        await input.evaluate((element) => (element as HTMLElement).blur());
      }
      const calculatorValuesAfter = await numberInputs.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
      calculatorInputsChanged = calculatorValuesBefore.some((value, index) => value !== calculatorValuesAfter[index])
        || calculatorValuesBefore.length !== calculatorValuesAfter.length;
      if (unitConverter) {
        const valuesAfter = await unitConverterInputs.evaluateAll((fields) => fields.map((field) => (field as HTMLInputElement).value));
        changedUnitOutput = hasChangedPeerValue(valuesBefore, valuesAfter);
      }
    }

    for (let index = 0; index < editableDescriptors.length; index += 1) {
      if (outputControlIndexes.has(index) || numericWidgetIndexes.has(index)) continue;
      const field = editable.nth(index);
      const hint = await field.evaluate(smokeFieldHint);
      const type = await field.getAttribute('type') ?? 'text';
      const value = route.path === '/api-tester' && /base api url/i.test(hint)
        ? new URL(page.url()).origin
        : smokeInputValue(route.path, hint, type, index);
      if (type === 'color') {
        await field.evaluate((element, nextValue) => {
          const input = element as HTMLInputElement;
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, nextValue);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }, value);
      } else {
        await field.fill(value);
      }
    }

    if (route.path === '/docker-pangolin-labels') {
      const composeInput = root.locator('textarea:visible').first();
      if (await composeInput.count()) {
        await composeInput.fill(smokeInputValue(route.path, 'Docker Compose YAML'));
      }
    }

    for (const optionName of smokeSelectOptions(route.path)) {
      const select = root.locator('.n-base-selection').first();
      if (!await select.count()) break;
      await select.click({ timeout: 3_000 });
      const filter = select.locator('input').first();
      if (await filter.count()) {
        await filter.fill(optionName, { timeout: 3_000 });
        await filter.press('ArrowDown');
        await filter.press('Enter');
      } else {
        await page.getByText(optionName, { exact: true }).last().click({ timeout: 5_000 });
      }
    }

    if (route.path === '/paste-as-markdown') {
      const field = editable.first();
      await field.fill('');
      await field.evaluate((element, text) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData('text/plain', text);
        clipboardData.setData('text/html', '<table><thead><tr><th>Name</th><th>Count</th></tr></thead><tbody><tr><td>Virki</td><td>2</td></tr></tbody></table>');
        element.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
      }, smokeInputValue(route.path, 'Content'));
    }

    if (route.path === '/color-wheel') {
      const palette = root.getByRole('radio').first();
      if (await palette.count()) await palette.locator('xpath=ancestor::label[1]').click({ timeout: 3_000 });
    }

    if (route.path === '/json-linter') {
      const editor = root.locator('.monaco-editor').first();
      if (await editor.count()) {
        await editor.click({ timeout: 3_000 });
        await page.keyboard.press('Control+A');
        await page.keyboard.press('Backspace');
        await page.keyboard.type(smokeInputValue(route.path, 'JSON content'));
      }
    }

    if (route.path === '/api-tester') {
      const method = root.locator('.c-select').first();
      await method.locator('.c-select-input').click({ timeout: 3_000 });
      await method.getByText('GET', { exact: true }).click({ timeout: 3_000 });
    }

    for (let index = 0; index < await passwords.count(); index += 1) {
      const field = passwords.nth(index);
      const hint = await field.getAttribute('aria-label') ?? await field.getAttribute('placeholder') ?? 'password';
      await field.fill(smokeInputValue(route.path, hint, 'password', index));
    }

    if (route.path.includes('ansible-vault-crypt-decrypt')) {
      const encrypted = await root.locator('pre').first().innerText().catch(() => '');
      if (encrypted.startsWith('$ANSIBLE_VAULT;')) {
        for (let index = 0; index < await editable.count(); index += 1) {
          const field = editable.nth(index);
          const hint = (await field.evaluate(smokeFieldHint)).toLowerCase();
          if (/decrypt|encrypted/.test(hint)) {
            await field.fill(encrypted);
          } else if (/decryption password/.test(hint)) {
            await field.fill(smokeInputValue(route.path, hint, 'password'));
          }
        }
      }
    }

    const actionAfterInput = await firstActionButton(root, page);
    const outputChanged = waitForOutputChange(
      page,
      before,
      timeouts.functionalOutput,
      includeVisibleText,
      includeEditableValues,
    );
    let sameValueOutputRefreshed = false;
    let sameValueOutputRefresh: Promise<boolean> = Promise.resolve(false);
    if (actionAfterInput && kind === 'interactive') {
      const waitForRefresh = await prepareSameValueOutputRefresh(page);
      sameValueOutputRefresh = waitForRefresh().then((refreshed) => {
        sameValueOutputRefreshed = refreshed;
        return refreshed;
      });
    }
    let download: Promise<Download | undefined> | undefined;
    if (actionAfterInput) {
      download = waitForDownload(page);
      await clickSmokeAction(page, actionAfterInput);
    }
    const result = await firstToolActionResult(download ?? Promise.resolve(undefined), outputChanged, sameValueOutputRefresh);
    const error = await visibleToolError(root);
    if (error) return { kind, status: 'failed', error: `The tool displayed an error: ${error}` };
    const finalSnapshot = await outputSnapshot(page, includeVisibleText, includeEditableValues);
    const hasEvidence = hasSmokeFunctionalEvidence({
      kind,
      before,
      after: finalSnapshot,
      calculatorInputsChanged,
      changedUnitOutput,
      downloaded: Boolean(result.download),
      sameValueOutputRefreshed,
    });
    const actionAvailable = action !== undefined || actionAfterInput !== undefined;
    const status = smokeFunctionalStatus(kind, actionAvailable, hasEvidence);
    if (status === 'passed') return { kind, status };
    const errorMessage = status === 'skipped'
      ? 'No safe text, numeric, file, or generate action was exposed.'
      : actionAvailable
        ? 'The interactive action produced no visible result or download.'
        : 'The sample input produced no visible result or download.';
    return { kind, status, error: errorMessage };
  } catch (error) {
    return { kind, status: 'failed', error: error instanceof Error ? error.message : String(error) };
  }
}

async function inspectTool(page: Page, route: CatalogRoute, index: number, blockedWrites: Set<string>): Promise<ToolResult> {
  const errors: string[] = [];
  const failedRequests: string[] = [];
  const navigations: number[] = [];
  const startedAt = Date.now();
  let subAppHeader: string | undefined;

  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (isMainDocumentNavigationRequest(request, page.mainFrame())) navigations.push(Date.now());
  });
  page.on('requestfailed', (request) => {
    if (blockedWrites.has(`${request.method()} ${request.url()}`)) return;
    try {
      const errorText = request.failure()?.errorText ?? 'request failed';
      if (new URL(request.url()).origin === sameOrigin
        && !isSmokeBlobUrl(request.url())
        && !isCloudflareInsightsUrl(request.url())
        && !isExpectedAbortedAudioRequest(request.url(), errorText)) {
        failedRequests.push(`${request.method()} ${request.url()}: ${errorText}`);
      }
    } catch {}
  });
  page.on('response', (response) => {
    try {
      if (response.request().isNavigationRequest()) {
        const header = response.headers()['x-virki-sub-app'];
        if (header) subAppHeader = header;
      }
      if (response.status() >= 400 && new URL(response.url()).origin === sameOrigin
        && !isSmokeBlobUrl(response.url())
        && !isCloudflareInsightsUrl(response.url())) {
        failedRequests.push(`${response.status()} ${response.url()}`);
      }
    } catch {}
  });
  page.on('dialog', (dialog) => void dialog.dismiss());
  page.on('popup', (popup) => void popup.close());

  const problems: string[] = [];
  let functional: FunctionalResult = { kind: 'route', status: 'skipped', error: 'The route did not reach a usable page.' };
  try {
    const response = await page.goto(route.url, {
      waitUntil: smokeToolNavigationWaitUntil,
      timeout: smokeToolNavigationTimeoutMs,
    });
    if (!response || response.status() >= 400) problems.push(`Page returned ${response?.status() ?? 'no response'}.`);
    const finalUrl = new URL(page.url());
    const requestedUrl = new URL(route.url);
    const redirectedToExpectedNativeTool = isExpectedSmokeRouteRedirect(
      route.path,
      finalUrl.pathname,
      finalUrl.origin === requestedUrl.origin,
    );
    if (normalizedUrl(page.url()) !== normalizedUrl(route.url) && !redirectedToExpectedNativeTool) {
      problems.push(`Final URL ${page.url()} differs from requested tool URL ${route.url}.`);
    }
    await page.waitForFunction(() => {
      const heading = [...document.querySelectorAll('h1')].some((item) => Boolean(item.textContent?.trim()));
      return heading || Boolean(document.title.trim());
    }, undefined, { timeout: smokeToolLabelTimeoutMs }).catch(() => undefined);
    const headings = await page.locator('h1').evaluateAll((items) => items.map((item) => item.textContent?.trim() ?? '')).catch(() => []);
    const heading = headings.find((item) => item.trim())?.trim() ?? '';
    const title = await page.title().catch(() => '');
    if (!hasSmokePageLabel(title, headings)) problems.push('Page has no title or heading.');
    if (/^(404|not found|page not found|tool not found)$/i.test(heading.trim())) problems.push(`Page shows an error heading: ${heading.trim()}.`);

    if (route.subApp && subAppHeader !== route.subApp && !redirectedToExpectedNativeTool) {
      problems.push(`Expected x-virki-sub-app=${route.subApp}, received ${subAppHeader ?? '(missing)'}.`);
    }

    functional = await exerciseTool(page, route);
    const functionalProblem = smokeFunctionalProblem(functional);
    if (functionalProblem) problems.push(functionalProblem);
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error));
  }

  const remaining = smokeToolObservationWindowMs - (Date.now() - startedAt);
  if (remaining > 0) {
    await page.waitForTimeout(remaining).catch((error: unknown) => {
      problems.push(`The page closed during the ${smokeToolObservationWindowMs / 1_000}-second observation window: ${error instanceof Error ? error.message : String(error)}`);
    });
  }
  if (navigations.filter((time) => time - startedAt <= smokeToolObservationWindowMs).length > 2) {
    problems.push(`Main document requested ${navigations.length} top-level navigations within ${smokeToolObservationWindowMs / 1_000} seconds.`);
  }
  problems.push(...[...new Set(errors)].map((error) => `Uncaught JavaScript errors: ${error}`));
  problems.push(...[...new Set(failedRequests)].map((request) => `Failed same-origin requests: ${request}`));

  let screenshot: string | undefined;
  if (problems.length) {
    const safeName = `${String(index + 1).padStart(4, '0')}-${route.path.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'root'}.png`;
    const screenshotPath = resolve(outputDir, 'screenshots', safeName);
    mkdirSync(resolve(outputDir, 'screenshots'), { recursive: true });
    try {
      await page.screenshot({ path: screenshotPath, timeout: smokeFailureScreenshotTimeoutMs });
      screenshot = relative(appRoot, screenshotPath).replace(/\\/g, '/');
    } catch {}
  }

  return {
    path: route.path,
    url: route.url,
    kind: functional.kind,
    status: problems.length ? 'failed' : 'passed',
    error: problems.length ? problems.join(' ') : undefined,
    problems: problems.length ? problems : undefined,
    screenshot,
    subApp: route.subApp,
    functional,
  };
}

async function checkTool(
  context: BrowserContext,
  blockedWrites: Set<string>,
  route: CatalogRoute,
  index: number,
  onPageCloseFailure: () => void,
): Promise<ToolResult> {
  const timeouts = smokeToolTimeouts(route.path);
  let page: Page | undefined;
  let pageClose: Promise<void> | undefined;

  try {
    blockedWrites.clear();
    await context.clearCookies();
    page = await context.newPage();
    // Without this a locator that never resolves stalls the whole route and the report cannot say where.
    page.setDefaultTimeout(timeouts.locator);
    await page.addInitScript(() => {
      try { localStorage.clear(); } catch {}
      try { sessionStorage.clear(); } catch {}
    });
    return await withDeadline(inspectTool(page, route, index, blockedWrites), timeouts.check, () => {
      pageClose ??= Promise.resolve().then(() => page!.close());
    });
  } finally {
    if (page) {
      await closeSmokeContext(() => pageClose ?? page!.close(), smokeContextCloseTimeoutMs, onPageCloseFailure);
    }
  }
}

test('discovers and smoke-tests every tool in the catalog', async ({ browser }, testInfo) => {
  mkdirSync(outputDir, { recursive: true });
  const startedAt = new Date().toISOString();
  const results: ToolResult[] = [];
  let discoveryError: string | undefined;
  let discoveryWarning: string | undefined;
  let workerErrors: string[] = [];
  let catalogSource: CatalogDiscovery['source'] | 'unavailable' = 'live';
  let catalogTotal = 0;
  let shardIndex = 0;
  let shardCount = 1;
  let workerCount = 4;

  try {
    await assertSecureContext(browser);
    const discovery = await discoverCatalog(browser);
    const allRoutes = discovery.routes;
    catalogSource = discovery.source;
    discoveryWarning = discovery.warning;
    catalogTotal = allRoutes.length;
    const shard = parseToolSmokeShard(process.env.TOOL_SMOKE_SHARD_INDEX, process.env.TOOL_SMOKE_SHARD_COUNT);
    shardIndex = shard.index;
    shardCount = shard.count;
    workerCount = parseToolSmokeWorkers(process.env.TOOL_SMOKE_WORKERS);
    const routes = selectToolSmokeShard(allRoutes, shardIndex, shardCount);
    if (allRoutes.length === 0) throw new Error('The catalog returned no tool routes.');
    if (routes.length === 0) throw new Error(`Smoke shard ${shardIndex + 1}/${shardCount} received no catalog routes.`);
    let next = 0;
    let stopScheduling = false;
    const worker = async () => {
      const blockedWrites = new Set<string>();
      await withSmokeWorkerContext(
        () => browser.newContext({ locale: 'en-US', serviceWorkers: 'block' }),
        async (context) => {
          await configureSmokeContext(context, blockedWrites);
          while (!stopScheduling && next < routes.length) {
            const assignment = routes[next++];
            const { route, globalIndex: index } = assignment;
            const routeStartedAt = Date.now();
            let result: ToolResult;
            try {
              result = await checkTool(context, blockedWrites, route, index, () => {
                stopScheduling = true;
              });
            } catch (error) {
              const message = error instanceof Error ? error.message : String(error);
              result = {
                path: route.path,
                url: route.url,
                kind: 'route',
                status: 'failed',
                error: `The smoke runner could not open or observe this route: ${message}`,
                subApp: route.subApp,
                functional: { kind: 'route', status: 'failed', error: message },
              };
            }
            // The list was recorded on the Compose stack, so it never excuses a production failure.
            if (process.env.SMOKE_TARGET !== 'production') result.known = knownSmokeFailure(result, knownFailures);
            results.push(result);
            const passing = results.filter((item) => item.status === 'passed').length;
            const failing = results.filter((item) => item.status === 'failed').length;
            const error = compactSmokeProgressError(result.error);
            const progress = [
              `[tools-smoke] shard=${shardIndex + 1}/${shardCount}`,
              `workers=${workerCount}`,
              `tested=${results.length}/${routes.length}`,
              `catalog=${catalogTotal}`,
              `passing=${passing}`,
              `failing=${failing}`,
              `elapsed=${Date.now() - routeStartedAt}ms`,
              `last=${result.path}:${result.status}`,
              error ? `error=${error}` : '',
            ].filter(Boolean).join(' ');
            console.log(progress);
          }
        },
        (context) => closeSmokeContext(() => context.close(), smokeContextCloseTimeoutMs, () => {
          stopScheduling = true;
        }),
      );
    };
    const workerResults = await settleSmokeWorkers(Array.from({ length: Math.min(workerCount, routes.length) }, () => worker));
    workerErrors = workerResults.flatMap((result) => {
      if (result.status === 'fulfilled') return [];
      return [result.reason instanceof Error ? result.reason.message : String(result.reason)];
    });
    if (workerErrors.length) stopScheduling = true;
    if (stopScheduling) {
      const completedRoutes = new Set(results.map((result) => result.path));
      for (const { route } of routes) {
        if (completedRoutes.has(route.path)) continue;
        const error = 'Not tested because the smoke runner could not confirm the prior browser page or context had closed.';
        results.push({
          path: route.path,
          url: route.url,
          kind: 'route',
          status: 'failed',
          error,
          subApp: route.subApp,
          functional: { kind: 'route', status: 'skipped', error },
        });
      }
    }
  } catch (error) {
    discoveryError = error instanceof Error ? error.message : String(error);
    results.push({
      path: '[catalog]',
      url: baseUrl,
      kind: 'catalog',
      status: 'failed',
      error: discoveryError,
      functional: { kind: 'catalog', status: 'skipped', error: 'Catalog discovery failed.' },
    });
  }

  results.sort((a, b) => a.path.localeCompare(b.path));
  const report = {
    baseUrl,
    catalogSource,
    discoveryWarning,
    catalogTotal,
    shardIndex,
    shardCount,
    workerCount,
    startedAt,
    finishedAt: new Date().toISOString(),
    tested: results.length,
    passing: results.filter((result) => result.status === 'passed').length,
    failing: results.filter((result) => result.status === 'failed').length,
    functionalSkipped: results.filter((result) => result.functional.status === 'skipped').length,
    discoveryError,
    workerErrors,
    results,
  };
  const jsonPath = resolve(outputDir, 'tool-smoke.json');
  const markdownPath = resolve(outputDir, 'tool-smoke.md');
  writeFileSync(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(markdownPath, markdownReport(baseUrl, results, discoveryError, catalogSource, discoveryWarning));
  await testInfo.attach('tool-smoke.json', { path: jsonPath, contentType: 'application/json' });
  await testInfo.attach('tool-smoke.md', { path: markdownPath, contentType: 'text/markdown' });

  expect(workerErrors, 'Every smoke worker should finish and close its browser context').toEqual([]);
  const failures = results.filter((result) => result.status === 'failed' && !result.known);
  expect(failures.map(({ path, error }) => `${path}: ${error}`), 'Every visible catalog tool should pass its route and functional smoke checks').toEqual([]);
});
