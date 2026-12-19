import type { Frame, Request } from '@playwright/test';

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
