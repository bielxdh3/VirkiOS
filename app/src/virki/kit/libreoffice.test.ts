import { describe, expect, it, vi } from 'vitest';
import { LibreOfficeError, createLibreOfficeClient, engineFolder, gunzipIfNeeded } from './libreoffice';
import type { Converter } from './libreoffice';

const job = (name = 'a.docx') => ({ data: new Uint8Array([1]), name, from: 'docx', to: 'pdf' });

function fakeConverter(convert?: Converter['convert']): Converter & { destroy: ReturnType<typeof vi.fn<() => Promise<void>>> } {
  return {
    initialize: async () => {},
    convert: convert ?? (async () => ({ data: new Uint8Array([9]) })),
    destroy: vi.fn<() => Promise<void>>(async () => {}),
  };
}

describe('engineFolder', () => {
  it('is the folder of the engine address, with its trailing slash', () => {
    expect(engineFolder('/pdf/libreoffice-wasm/soffice.wasm.gz')).toBe('/pdf/libreoffice-wasm/');
    expect(engineFolder('/x/y.wasm?v=2#a')).toBe('/x/');
  });
});

describe('gunzipIfNeeded', () => {
  it('unpacks gzip bytes and leaves other bytes alone', async () => {
    const packed = new Uint8Array(await new Response(new Blob(['hello wasm']).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    expect(new TextDecoder().decode(await gunzipIfNeeded(packed))).toBe('hello wasm');
    const plain = new Uint8Array([0, 0x61, 0x73, 0x6D]);
    expect(await gunzipIfNeeded(plain)).toBe(plain);
  });
});

describe('LibreOffice client', () => {
  it('starts the engine once and reuses it', async () => {
    const converter = fakeConverter();
    const start = vi.fn<() => Promise<Converter>>(async () => converter);
    const client = createLibreOfficeClient({ start });
    expect([...(await client.convert(job()))]).toEqual([9]);
    await client.convert(job());
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('gives the conversions to the engine one at a time', async () => {
    const events: string[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const converter = fakeConverter(async (_input, _options, name) => {
      events.push(`start ${name}`);
      if (name === 'first.docx') {
        await gate;
      }
      events.push(`end ${name}`);
      return { data: new Uint8Array([1]) };
    });
    const client = createLibreOfficeClient({ start: async () => converter });
    const first = client.convert(job('first.docx'));
    const second = client.convert(job('second.docx'));
    await vi.waitFor(() => expect(events).toEqual(['start first.docx']));
    release();
    await Promise.all([first, second]);
    expect(events).toEqual(['start first.docx', 'end first.docx', 'start second.docx', 'end second.docx']);
  });

  it('says "engine" when it cannot start, and tries again on the next file', async () => {
    const start = vi.fn<() => Promise<Converter>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(fakeConverter());
    const client = createLibreOfficeClient({ start });
    await expect(client.convert(job())).rejects.toMatchObject({ kind: 'engine', message: 'offline' });
    expect([...(await client.convert(job()))]).toEqual([9]);
    expect(start).toHaveBeenCalledTimes(2);
  });

  it('tells a protected document from a damaged one, and sends the password along', async () => {
    const seen: unknown[] = [];
    const converter = fakeConverter(async (_input, options) => {
      seen.push(options);
      throw Object.assign(new Error('needs password'), { code: 'PASSWORD_REQUIRED' });
    });
    const client = createLibreOfficeClient({ start: async () => converter });
    await expect(client.convert({ ...job(), password: 'pw' })).rejects.toMatchObject({ kind: 'password' });
    expect(seen[0]).toMatchObject({ outputFormat: 'pdf', inputFormat: 'docx', password: 'pw' });

    const broken = createLibreOfficeClient({ start: async () => fakeConverter(async () => { throw new Error('corrupt'); }) });
    const error = await broken.convert(job()).catch((e) => e);
    expect(error).toBeInstanceOf(LibreOfficeError);
    expect(error.kind).toBe('convert');
  });

  it('ends the engine when a running conversion is cancelled, and starts a fresh one after', async () => {
    const first = fakeConverter(() => new Promise(() => {}));
    const second = fakeConverter();
    const start = vi.fn<() => Promise<Converter>>().mockResolvedValueOnce(first).mockResolvedValueOnce(second);
    const client = createLibreOfficeClient({ start });
    const ctrl = new AbortController();
    const running = client.convert(job(), ctrl.signal);
    await vi.waitFor(() => expect(start).toHaveBeenCalled());
    await Promise.resolve();
    ctrl.abort();
    // The stuck conversion never answers; the abort is what ends the wait.
    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    await vi.waitFor(() => expect(first.destroy).toHaveBeenCalled());
    expect([...(await client.convert(job()))]).toEqual([9]);
    expect(start).toHaveBeenCalledTimes(2);
  });
});
