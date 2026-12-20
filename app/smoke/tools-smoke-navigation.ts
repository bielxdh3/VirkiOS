import type { Frame, Request } from '@playwright/test';

export const smokeToolNavigationWaitUntil = 'commit' as const;
export const smokeToolNavigationTimeoutMs = 10_000;
export const smokeToolReadySelector = '.tool-content, main';
export const smokeToolReadyTimeoutMs = 8_000;
export const smokeToolLabelTimeoutMs = 2_000;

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
