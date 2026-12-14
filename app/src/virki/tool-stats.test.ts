import { describe, expect, it, vi } from 'vitest';
import { fetchMostUsedToolPaths, reportToolOpen, type PrivacySignals } from './tool-stats';

const visibleTools = [
  { path: '/json-prettify', name: 'JSON prettify' },
  { path: '/image-compress', name: 'Image compression' },
  { path: '/uuid-generator', name: 'UUID generator' },
];

const response = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe('anonymous tool stats transport', () => {
  it('loads the ranked top tools from the stats endpoint', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({
      tools: [
        { toolId: 'image-compress', opens: 18 },
        { toolId: '/json-prettify', opens: 9 },
      ],
    }));

    await expect(fetchMostUsedToolPaths(visibleTools, fetcher, {})).resolves.toEqual(['/image-compress', '/json-prettify']);
    expect(fetcher).toHaveBeenCalledWith('/api/v1/stats/top?limit=8', expect.objectContaining({
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }));
  });

  it('uses the curated visible-tool fallback when the API is unavailable or empty', async () => {
    const unavailable = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    const empty = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }));
    const expected = ['/json-prettify', '/uuid-generator'];

    await expect(fetchMostUsedToolPaths(visibleTools, unavailable, {})).resolves.toEqual(expected);
    await expect(fetchMostUsedToolPaths(visibleTools, empty, {})).resolves.toEqual(expected);
  });

  it('posts only the tool id and omits cookies and referrer data', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ ok: true }));
    await reportToolOpen('/image-compress', fetcher, {});

    expect(fetcher).toHaveBeenCalledWith('/api/v1/stats/tool-open', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ toolId: '/image-compress' }),
    });
  });

  it.each<PrivacySignals>([
    { navigatorDoNotTrack: '1' },
    { windowDoNotTrack: 'yes' },
    { globalPrivacyControl: true },
  ])('sends no stats request when a privacy signal opts out: %o', async (signals) => {
    const fetcher = vi.fn<typeof fetch>();
    await fetchMostUsedToolPaths(visibleTools, fetcher, signals);
    await reportToolOpen('/json-prettify', fetcher, signals);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
