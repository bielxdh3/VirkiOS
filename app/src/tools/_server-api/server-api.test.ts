import { afterEach, describe, expect, it, vi } from 'vitest';
import { postServerApi, postServerApiBlob } from './server-api';

afterEach(() => vi.unstubAllGlobals());

describe('server API client', () => {
  it('posts tool input to the same-origin API as JSON', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(postServerApi<{ ok: boolean }>('ping', { target: 'example.com' })).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/ping', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ target: 'example.com' }),
      cache: 'no-store',
      credentials: 'omit',
    });
  });

  it('keeps API requests inside the runtime deployment prefix', async () => {
    vi.stubGlobal('document', {
      querySelector: () => ({ getAttribute: () => '/it-tools/' }),
      URL: 'https://portal.example/it-tools/',
    });
    vi.resetModules();
    const { postServerApi: postUnderBaseUrl } = await import('./server-api');
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"ok":true}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(postUnderBaseUrl<{ ok: boolean }>('ping', { target: 'example.com' })).resolves.toEqual({ ok: true });

    expect(fetchMock.mock.calls[0][0]).toBe('/it-tools/api/v1/ping');
  });

  it('preserves a structured service error code', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{"error":{"code":"SSRF_BLOCKED","message":"blocked"}}', { status: 403 }),
      ),
    );

    await expect(postServerApi('ping', { target: '127.0.0.1' })).rejects.toMatchObject({ code: 'SSRF_BLOCKED' });
  });

  it('sanitizes the attachment filename returned by the server', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(
        new Response('file', {
          headers: { 'content-disposition': 'attachment; filename="..\\secret.txt"' },
        }),
      ),
    );

    await expect(postServerApiBlob('downloads', { urls: ['https://example.com/secret.txt'] })).resolves.toMatchObject({
      fileName: '_secret.txt',
    });
  });
});
