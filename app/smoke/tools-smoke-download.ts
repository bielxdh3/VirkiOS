import type { Download, Page } from '@playwright/test';

export const smokeContextCloseTimeoutMs = 30_000;

export function waitForDownload(page: Pick<Page, 'waitForEvent'>): Promise<Download | undefined> {
  return page.waitForEvent('download', { timeout: 10_000 }).catch(() => undefined);
}

export function firstSuccessfulDownload(downloads: readonly Promise<Download | undefined>[]): Promise<Download | undefined> {
  return Promise.any(downloads.map((download) => download.then((value) => {
    if (value) return value;
    throw new Error('No download arrived before this listener expired.');
  }))).catch(() => undefined);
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

export class SmokeContextCloseError extends Error {
  constructor(timeoutMs: number) {
    super(`Browser context failed to close within ${timeoutMs}ms.`);
    this.name = 'SmokeContextCloseError';
  }
}

export async function closeSmokeContext(
  close: () => Promise<void>,
  timeoutMs: number,
  onCloseFailure: () => void,
): Promise<void> {
  try {
    await withDeadline(Promise.resolve().then(close), timeoutMs, () => undefined);
  } catch {
    onCloseFailure();
    throw new SmokeContextCloseError(timeoutMs);
  }
}
