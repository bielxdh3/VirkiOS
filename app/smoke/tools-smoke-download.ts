import type { Download, Page } from '@playwright/test';

export function waitForDownload(page: Pick<Page, 'waitForEvent'>): Promise<Download | undefined> {
  return page.waitForEvent('download', { timeout: 10_000 }).catch(() => undefined);
}

export function withDeadline<T>(operation: Promise<T>, timeoutMs: number, onTimeout: () => void): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new Error(`Tool smoke check exceeded ${timeoutMs}ms.`));
    }, timeoutMs);
  });

  return Promise.race([operation, deadline]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}
