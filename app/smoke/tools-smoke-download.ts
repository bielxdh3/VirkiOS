import type { Download, Page } from '@playwright/test';

export function waitForDownload(page: Pick<Page, 'waitForEvent'>): Promise<Download | undefined> {
  return page.waitForEvent('download', { timeout: 10_000 }).catch(() => undefined);
}
