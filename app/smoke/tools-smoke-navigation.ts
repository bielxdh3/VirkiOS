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

export function hasSmokePageLabel(title: string, headings: readonly string[]): boolean {
  return Boolean(title.trim() || headings.some((heading) => heading.trim()));
}

export function isExpectedSmokeRouteRedirect(requestedPath: string, finalPath: string, sameOrigin: boolean): boolean {
  return sameOrigin && OMNI_MIGRATED[requestedPath] === finalPath;
}
