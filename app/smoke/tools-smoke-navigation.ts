import type { Frame, Request } from '@playwright/test';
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
export function isSmokeToolContentReady(): boolean {
  const content = document.querySelector('.tool-content');
  return content ? content.childElementCount > 0 : document.readyState === 'complete';
}

export function hasSmokePageLabel(title: string, headings: readonly string[]): boolean {
  return Boolean(title.trim() || headings.some((heading) => heading.trim()));
}

export function isExpectedSmokeRouteRedirect(requestedPath: string, finalPath: string, sameOrigin: boolean): boolean {
  return sameOrigin && OMNI_MIGRATED[requestedPath] === finalPath;
}
