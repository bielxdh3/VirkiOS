import { describe, expect, it } from 'vitest';

describe('waitForDownload', () => {
  it('handles the Playwright rejection when a page closes before a download', async () => {
    const smokeDownload = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeDownload?.waitForDownload, 'waitForDownload should handle a closed page').toBeTypeOf('function');
    if (!smokeDownload) return;

    const page = {
      waitForEvent: async () => {
        throw new Error('Target page, context or browser has been closed');
      },
    };

    await expect(smokeDownload.waitForDownload(page)).resolves.toBeUndefined();
  });
});
