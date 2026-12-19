import { describe, expect, it, vi } from 'vitest';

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

describe('withDeadline', () => {
  it('closes a stalled tool check when its route deadline expires', async () => {
    const smokeWait = await import('./tools-smoke-download').catch(() => undefined);
    expect(smokeWait?.withDeadline, 'withDeadline should bound a stalled tool check').toBeTypeOf('function');
    if (!smokeWait) return;

    const closeContext = vi.fn();
    const stalledCheck = new Promise<never>(() => undefined);
    await expect(smokeWait.withDeadline(stalledCheck, 5, closeContext)).rejects.toThrow('Tool smoke check exceeded 5ms.');
    expect(closeContext).toHaveBeenCalledOnce();
  });
});
