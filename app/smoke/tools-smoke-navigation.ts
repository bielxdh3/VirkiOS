import type { Frame, Page, Request } from '@playwright/test';
import { OMNI_MIGRATED } from '../src/virki/omni/migrated';

export const smokeToolNavigationWaitUntil = 'domcontentloaded' as const;
export const smokeToolNavigationTimeoutMs = 15_000;
export const smokeToolLabelTimeoutMs = 6_000;

export function isMainDocumentNavigationRequest(request: Request, mainFrame: Frame): boolean {
  try {
    return request.isNavigationRequest() && request.frame() === mainFrame;
  } catch {
    return false;
  }
}

// A lazy tool sits in a Suspense with no fallback: the title shows while .tool-content is still empty.
// Runs in the browser through page.waitForFunction, so it must not use anything outside its body.
export function isSmokeToolContentReady(isSubApp: boolean): boolean {
  const content = document.querySelector('.tool-content');
  return content
    ? content.querySelector('input, textarea, select, button, canvas, [contenteditable="true"]') !== null
    : isSubApp && document.readyState === 'complete';
}

// Passive tools have no control to wait for, but any mounted tool leaves an element in .tool-content.
// Runs in the browser through page.evaluate, so it must not use anything outside its body.
export function isSmokeToolMounted(isSubApp: boolean): boolean {
  const content = document.querySelector('.tool-content');
  return content ? content.childElementCount > 0 : isSubApp && document.readyState === 'complete';
}

export async function smokeToolMountProblem(
  page: Pick<Page, 'waitForFunction' | 'evaluate'>,
  isSubApp: boolean,
  timeout = smokeToolLabelTimeoutMs,
): Promise<string | undefined> {
  const ready = await page.waitForFunction(isSmokeToolContentReady, isSubApp, { timeout }).then(() => true, () => false);
  if (ready || await page.evaluate(isSmokeToolMounted, isSubApp)) return undefined;
  return `The tool never mounted: no tool content appeared within ${timeout / 1_000} seconds.`;
}

// Most specific first: main also holds the site search. Sub-app pages have neither, and waiting for one stalls the route.
export async function smokeToolRoot(page: Pick<Page, 'locator'>) {
  for (const selector of ['.tool-content', 'main']) {
    const root = page.locator(selector);
    if (await root.count()) return root.first();
  }
  return page.locator('body');
}

export function hasSmokePageLabel(title: string, headings: readonly string[]): boolean {
  return Boolean(title.trim() || headings.some((heading) => heading.trim()));
}

export function isExpectedSmokeRouteRedirect(requestedPath: string, finalPath: string, sameOrigin: boolean): boolean {
  return sameOrigin && OMNI_MIGRATED[requestedPath] === finalPath;
}
