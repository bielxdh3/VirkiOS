import { describe, expect, it, vi } from 'vitest';
import { fetchMostUsedToolPaths, reportToolOpen, type PrivacySignals } from './tool-stats';
import { tools as catalogTools } from '@/tools';

const officePaths = [
  '/pdf/merge-pdf',
  '/pdf/compress-pdf',
  '/percentage-calculator',
  '/pdf/pdf-to-markdown',
  '/date-duration-calculator',
  '/currency-converter',
  '/lorem-ipsum-generator',
  '/image-compress',
  '/image-resizer',
  '/passphrase-generator',
  '/pdf/split-pdf',
  '/pdf-to-epub',
  '/pdf-extract',
  '/audio-converter',
  '/video-to-gif',
];
const developerPaths = [
  '/json-prettify',
  '/uuid-generator',
  '/hash-text',
  '/base64-string-converter',
  '/regex-tester',
  '/jwt-decoder',
];
const visibleTools = [...officePaths, ...developerPaths].map(path => ({ path }));

const response = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;

describe('anonymous tool stats transport', () => {
  it('loads the ranked top tools from the stats endpoint', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({
      tools: [
        { toolId: 'image-compress', opens: 18 },
        { toolId: '/json-prettify', opens: 9 },
      ],
    }));

    await expect(fetchMostUsedToolPaths(visibleTools, fetcher, {})).resolves.toEqual([
      '/image-compress',
      '/json-prettify',
      '/pdf/merge-pdf',
      '/pdf/compress-pdf',
      '/percentage-calculator',
      '/pdf/pdf-to-markdown',
      '/date-duration-calculator',
      '/currency-converter',
    ]);
    expect(fetcher).toHaveBeenCalledWith('/api/v1/stats/top?limit=8', expect.objectContaining({
      method: 'GET',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }));
  });

  it('uses eight everyday office tools when the stats response is empty', async () => {
    const empty = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }));

    await expect(fetchMostUsedToolPaths(visibleTools, empty, {})).resolves.toEqual([
      '/pdf/merge-pdf',
      '/pdf/compress-pdf',
      '/percentage-calculator',
      '/pdf/pdf-to-markdown',
      '/date-duration-calculator',
      '/currency-converter',
      '/lorem-ipsum-generator',
      '/image-compress',
    ]);
  });

  it('uses the office fallback when the stats endpoint returns 503', async () => {
    const unavailable = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }, false));

    await expect(fetchMostUsedToolPaths(visibleTools, unavailable, {})).resolves.toEqual([
      '/pdf/merge-pdf',
      '/pdf/compress-pdf',
      '/percentage-calculator',
      '/pdf/pdf-to-markdown',
      '/date-duration-calculator',
      '/currency-converter',
      '/lorem-ipsum-generator',
      '/image-compress',
    ]);
  });

  it('keeps real results first and fills a partial stats response without duplicates', async () => {
    const partial = vi.fn<typeof fetch>().mockResolvedValue(response({
      tools: [
        { toolId: '/uuid-generator', opens: 20 },
        { toolId: '/pdf/merge-pdf', opens: 10 },
        { toolId: '/uuid-generator', opens: 5 },
      ],
    }));

    await expect(fetchMostUsedToolPaths(visibleTools, partial, {})).resolves.toEqual([
      '/uuid-generator',
      '/pdf/merge-pdf',
      '/pdf/compress-pdf',
      '/percentage-calculator',
      '/pdf/pdf-to-markdown',
      '/date-duration-calculator',
      '/currency-converter',
      '/lorem-ipsum-generator',
    ]);
  });

  it('skips fallback paths missing from the catalog and fills from the next available office tools', async () => {
    const empty = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }));
    const catalogWithoutFirstFallback = visibleTools.filter(({ path }) => path !== '/pdf/merge-pdf');

    await expect(fetchMostUsedToolPaths(catalogWithoutFirstFallback, empty, {})).resolves.toEqual([
      '/pdf/compress-pdf',
      '/percentage-calculator',
      '/pdf/pdf-to-markdown',
      '/date-duration-calculator',
      '/currency-converter',
      '/lorem-ipsum-generator',
      '/image-compress',
      '/image-resizer',
    ]);
  });

  it('resolves every curated fallback path from the real tool catalog', async () => {
    const empty = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }));

    await expect(fetchMostUsedToolPaths(catalogTools, empty, {}, officePaths.length)).resolves.toEqual(officePaths);
  });

  it('never includes developer utilities in the empty-stats fallback', async () => {
    const unavailable = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'));
    const empty = vi.fn<typeof fetch>().mockResolvedValue(response({ tools: [] }));

    for (const fetcher of [unavailable, empty]) {
      const paths = await fetchMostUsedToolPaths(visibleTools, fetcher, {});
      expect(paths).toHaveLength(8);
      expect(paths.some(path => developerPaths.includes(path))).toBe(false);
    }

    await expect(fetchMostUsedToolPaths(developerPaths.map(path => ({ path })), empty, {})).resolves.toEqual([]);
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
