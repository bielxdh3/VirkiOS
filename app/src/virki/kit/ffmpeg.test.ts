import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Runner from './ffmpeg';
import classicWorkerSource from './ffmpeg-classic-worker.js?raw';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';

const fake = vi.hoisted(() => {
  type Listener = (event: any) => void;

  const instances: FakeFFmpeg[] = [];
  /** What the next engines do; each test changes only what it needs. */
  const behaviour = {
    load: async (): Promise<unknown> => true,
    exec: async (_ffmpeg: FakeFFmpeg, _args: string[]): Promise<number> => 0,
    terminateLeavesLoadPending: false,
  };
  let workerURL = '/assets/worker.js';

  class FakeFFmpeg {
    loaded = false;
    listeners: Record<string, Set<Listener>> = { log: new Set(), progress: new Set() };
    loadConfig: unknown;
    deleted: string[] = [];
    /** Like the library: terminate() rejects every call still waiting for the worker. */
    private pending = new Set<(reason: Error) => void>();

    constructor() {
      instances.push(this);
    }

    private send<T>(work: Promise<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        this.pending.add(reject);
        work.then(resolve, reject).finally(() => this.pending.delete(reject));
      });
    }

    load = vi.fn<(config: unknown) => Promise<unknown>>((config: unknown) => {
      this.loadConfig = config;
      // Like the library: the worker is created synchronously, inside load().
      if (typeof Worker !== 'undefined') {
        // eslint-disable-next-line no-new
        new Worker((config as { classWorkerURL: string }).classWorkerURL, { type: 'module' });
      }
      return this.send(behaviour.load().then(() => (this.loaded = true)));
    });

    exec = (args: string[]) => this.send(behaviour.exec(this, args));

    terminate = vi.fn<() => void>(() => {
      this.loaded = false;
      if (!behaviour.terminateLeavesLoadPending) {
        this.pending.forEach((reject) => reject(new Error('called FFmpeg.terminate()')));
        this.pending.clear();
      }
    });

    deleteFile = vi.fn<(path: string) => Promise<boolean>>(async (path: string) => {
      this.deleted.push(path);
      return true;
    });

    on(event: string, listener: Listener) {
      this.listeners[event].add(listener);
    }

    off(event: string, listener: Listener) {
      this.listeners[event].delete(listener);
    }

    emit(event: string, data: unknown) {
      this.listeners[event].forEach((listener) => listener(data));
    }
  }

  return { FakeFFmpeg, instances, behaviour, get workerURL() { return workerURL; }, set workerURL(value: string) { workerURL = value; } };
});

vi.mock('@ffmpeg/ffmpeg', () => ({ FFmpeg: fake.FakeFFmpeg }));
vi.mock('@ffmpeg/core?url', () => ({ default: '/assets/ffmpeg-core.js' }));
vi.mock('@ffmpeg/core/wasm?url', () => ({ default: '/assets/ffmpeg-core.wasm' }));
vi.mock('../../../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.js?url', () => ({ default: 'file:///virki-standalone/assets/ffmpeg-core-umd.js' }));
vi.mock('../../../node_modules/@ffmpeg/core/dist/umd/ffmpeg-core.wasm?url', () => ({ default: 'file:///virki-standalone/assets/ffmpeg-core-umd.wasm' }));
vi.mock('./ffmpeg-classic-worker.js?worker&url', () => ({ default: 'file:///virki-standalone/assets/ffmpeg-worker-classic.js' }));

let kit: typeof Runner;

beforeEach(async () => {
  vi.resetModules();
  fake.instances.length = 0;
  fake.behaviour.load = async () => true;
  fake.behaviour.exec = async () => 0;
  fake.behaviour.terminateLeavesLoadPending = false;
  fake.workerURL = '/assets/worker.js';
  vi.doMock('@ffmpeg/ffmpeg/worker?worker&url', () => ({ default: fake.workerURL }));
  kit = await import('./ffmpeg');
});

const never = () => new Promise<never>(() => {});
const caught = (promise: Promise<unknown>) => promise.then(() => expect.unreachable('should have rejected'), (error: unknown) => error);

/** A task that runs one command, as the copied services do. */
const convert = () => kit.runFFmpegTask(async ({ ffmpeg }) => {
  await ffmpeg.exec(['-i', 'a.mp4', 'b.mp4']);
  return 'done';
});

const failWith = (code: number, ...lines: string[]) => {
  fake.behaviour.exec = async (ffmpeg) => {
    lines.forEach((message) => ffmpeg.emit('log', { type: 'stderr', message }));
    return code;
  };
};

describe('ffmpeg runner: loading', () => {
  it('loads the core once for two tasks in a row, from files of the app itself', async () => {
    await expect(convert()).resolves.toBe('done');
    await expect(convert()).resolves.toBe('done');

    expect(fake.instances).toHaveLength(1);
    expect(fake.instances[0].load).toHaveBeenCalledTimes(1);
    expect(fake.instances[0].loadConfig).toEqual({
      coreURL: '/assets/ffmpeg-core.js',
      wasmURL: '/assets/ffmpeg-core.wasm',
      classWorkerURL: '/assets/worker.js',
    });
  });

  it('runs tasks one at a time', async () => {
    const order: string[] = [];
    let release!: () => void;
    const first = kit.runFFmpegTask(async () => {
      order.push('first in');
      await new Promise<void>((resolve) => (release = resolve));
      order.push('first out');
    });
    const second = kit.runFFmpegTask(async () => {
      order.push('second in');
    });

    await vi.waitFor(() => expect(order).toEqual(['first in']));
    release();
    await Promise.all([first, second]);

    expect(order).toEqual(['first in', 'first out', 'second in']);
  });

  it('tries to load again after a load that failed', async () => {
    fake.behaviour.load = async () => {
      throw new Error('failed to import ffmpeg-core.js');
    };
    await expect(convert()).rejects.toThrow('failed to import');
    expect(fake.instances[0].terminate).toHaveBeenCalled();

    fake.behaviour.load = async () => true;
    await expect(convert()).resolves.toBe('done');
    expect(fake.instances).toHaveLength(2);
  });

  it('starts a new engine after the worker itself broke during a command', async () => {
    fake.behaviour.exec = async () => {
      throw new Error('memory access out of bounds');
    };
    await expect(convert()).rejects.toThrow('memory access out of bounds');
    expect(fake.instances[0].terminate).toHaveBeenCalled();

    fake.behaviour.exec = async () => 0;
    await expect(convert()).resolves.toBe('done');
    expect(fake.instances).toHaveLength(2);
  });
});

describe('ffmpeg runner: the engine does not load', () => {
  const workers: FakeWorker[] = [];
  class FakeWorker extends EventTarget {
    constructor(readonly url: string | URL, readonly options?: WorkerOptions) {
      super();
      workers.push(this);
    }
  }

  beforeEach(() => {
    workers.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says it was the engine, not the file', async () => {
    fake.behaviour.load = async () => {
      // The worker rejects with plain strings.
      throw 'TypeError: Failed to fetch';
    };

    const error = await caught(convert());

    expect(kit.mediaError(error)).toEqual({ code: 'media-engine', details: 'TypeError: Failed to fetch' });
  });

  it('ends in that error when the worker script itself does not load, and tries again next time', async () => {
    // The library never settles load() in this case: it only listens to the worker's messages.
    fake.behaviour.load = never;
    const run = caught(convert());
    await vi.waitFor(() => expect(workers).toHaveLength(1));

    workers[0].dispatchEvent(new Event('error'));

    expect(kit.mediaError(await run)).toEqual({ code: 'media-engine', details: expect.stringContaining('/assets/worker.js') });
    expect(fake.instances[0].terminate).toHaveBeenCalled();

    fake.behaviour.load = async () => true;
    await expect(convert()).resolves.toBe('done');
    expect(fake.instances).toHaveLength(2);
  });

  it('ends in that error when the browser refuses to create the worker', async () => {
    vi.stubGlobal('Worker', class {
      constructor() {
        throw new Error('SecurityError: worker blocked');
      }
    });

    expect(kit.mediaError(await caught(convert()))).toEqual({ code: 'media-engine', details: 'SecurityError: worker blocked' });
    expect(globalThis.Worker).not.toBe(FakeWorker);

    vi.stubGlobal('Worker', FakeWorker);
    await expect(convert()).resolves.toBe('done');
  });

  it('puts the browser Worker back right after starting the load', async () => {
    await convert();

    expect(globalThis.Worker).toBe(FakeWorker);
    expect(workers[0]).toBeInstanceOf(FakeWorker);
  });

  it('starts a standalone FFmpeg worker as classic and keeps WASM bytes for worker-side instantiation', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    let nextURL = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        blobs.push(blob);
        nextURL += 1;
        return `blob:ffmpeg-standalone-${nextURL}`;
      },
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: (url: string) => revoked.push(url),
    });
    try {
      vi.stubGlobal('window', {
        __VIRKI_STANDALONE__: '/audio-converter',
        __VIRKI_ASSETS__: {
          'file:///virki-standalone/assets/ffmpeg-core-umd.js': 'data:text/javascript;base64,dW1kLWNvcmU=',
          'file:///virki-standalone/assets/ffmpeg-core-umd.wasm': 'data:application/wasm;base64,dW1kLXdhc20=',
          'file:///virki-standalone/assets/ffmpeg-worker-classic.js': 'data:text/javascript;base64,d29ya2Vy',
        },
      });
      fake.workerURL = 'file:///virki-standalone/assets/ffmpeg-worker-classic.js';
      vi.resetModules();
      vi.doMock('@ffmpeg/ffmpeg/worker?worker&url', () => ({ default: fake.workerURL }));
      kit = await import('./ffmpeg');
      await expect(convert()).resolves.toBe('done');

      expect(workers[0].options).toEqual({ type: 'classic' });
      expect(fake.instances[0].loadConfig).toEqual({
        coreURL: 'blob:ffmpeg-standalone-1',
        wasmURL: 'data:application/wasm;base64,dW1kLXdhc20=',
        classWorkerURL: 'blob:ffmpeg-standalone-3',
      });
      expect(blobs.map(({ type }) => type)).toEqual(['text/javascript', 'text/javascript', 'text/javascript']);
      expect(await blobs[0].text()).toBe('umd-core');
      expect(await blobs[1].text()).toBe('worker');
      expect(await blobs[2].text()).toBe('umd-core\nworker');
      expect(classicWorkerSource).toContain('importScripts(resolvedCoreURL)');
      expect(classicWorkerSource).toContain('wasmURL: resolvedWasmURL');
      expect(classicWorkerSource).toContain("url.protocol !== 'blob:' || url.origin !== self.location.origin");
      expect(classicWorkerSource).toContain("typeof self.createFFmpegCore !== 'function'");
      expect(classicWorkerSource).not.toMatch(/\bimport\s*\(/);
      expect(revoked).toEqual(['blob:ffmpeg-standalone-1', 'blob:ffmpeg-standalone-2', 'blob:ffmpeg-standalone-3']);
    }
    finally {
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate);
      }
      else {
        Reflect.deleteProperty(URL, 'createObjectURL');
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      }
      else {
        Reflect.deleteProperty(URL, 'revokeObjectURL');
      }
    }
  });

  it.each([['pt', pt], ['en', en]])('has the engine texts in %s', (_, messages: any) => {
    expect(messages.vkParts.media.engine?.what).toBeTruthy();
    expect(messages.vkParts.media.engine?.todo).toBeTruthy();
  });
});

describe('ffmpeg runner: cancel', () => {
  it('rejects with AbortError, terminates the engine, and the next task loads again and works', async () => {
    fake.behaviour.exec = never;
    const controller = new AbortController();
    const running = kit.runFFmpegTask(({ ffmpeg }) => ffmpeg.exec(['-i', 'long.mp4', 'b.mp4']), { signal: controller.signal });
    await vi.waitFor(() => expect(fake.instances[0]?.loaded).toBe(true));

    controller.abort();

    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    expect(fake.instances[0].terminate).toHaveBeenCalled();

    fake.behaviour.exec = async () => 0;
    await expect(convert()).resolves.toBe('done');
    expect(fake.instances).toHaveLength(2);
    expect(fake.instances[1].load).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a task that ignores the cancel', async () => {
    const controller = new AbortController();
    const task = vi.fn<() => Promise<never>>(never);
    const running = kit.runFFmpegTask(task, { signal: controller.signal });
    await vi.waitFor(() => expect(task).toHaveBeenCalled());

    controller.abort();

    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    await expect(convert()).resolves.toBe('done');
  });

  it('stops while the engine is still loading', async () => {
    fake.behaviour.load = never;
    const controller = new AbortController();
    const task = vi.fn<() => Promise<void>>(async () => {});
    const running = kit.runFFmpegTask(task, { signal: controller.signal });
    await vi.waitFor(() => expect(fake.instances).toHaveLength(1));

    controller.abort();

    await expect(running).rejects.toMatchObject({ name: 'AbortError' });
    expect(fake.instances[0].terminate).toHaveBeenCalled();
    expect(task).not.toHaveBeenCalled();

    fake.behaviour.load = async () => true;
    await expect(convert()).resolves.toBe('done');
  });

  it('releases standalone worker URLs when abort leaves FFmpeg.load pending', async () => {
    const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    const revoked: string[] = [];
    let nextURL = 0;
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: () => {
        nextURL += 1;
        return `blob:ffmpeg-abort-${nextURL}`;
      },
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: (url: string) => revoked.push(url),
    });
    try {
      vi.stubGlobal('window', {
        __VIRKI_STANDALONE__: '/audio-converter',
        __VIRKI_ASSETS__: {
          'file:///virki-standalone/assets/ffmpeg-core-umd.js': 'data:text/javascript;base64,dW1kLWNvcmU=',
          'file:///virki-standalone/assets/ffmpeg-core-umd.wasm': 'data:application/wasm;base64,dW1kLXdhc20=',
          'file:///virki-standalone/assets/ffmpeg-worker-classic.js': 'data:text/javascript;base64,d29ya2Vy',
        },
      });
      vi.stubGlobal('Worker', class extends EventTarget {});
      fake.workerURL = 'file:///virki-standalone/assets/ffmpeg-worker-classic.js';
      fake.behaviour.load = never;
      fake.behaviour.terminateLeavesLoadPending = true;
      vi.resetModules();
      vi.doMock('@ffmpeg/ffmpeg/worker?worker&url', () => ({ default: fake.workerURL }));
      kit = await import('./ffmpeg');

      const controller = new AbortController();
      const running = caught(kit.runFFmpegTask(async () => {}, { signal: controller.signal }));
      await vi.waitFor(() => expect(fake.instances).toHaveLength(1));

      controller.abort();

      expect(await running).toMatchObject({ name: 'AbortError' });
      expect(fake.instances[0].terminate).toHaveBeenCalled();
      expect(revoked).toEqual(['blob:ffmpeg-abort-1', 'blob:ffmpeg-abort-2', 'blob:ffmpeg-abort-3']);
    }
    finally {
      vi.unstubAllGlobals();
      fake.behaviour.terminateLeavesLoadPending = false;
      if (originalCreate) {
        Object.defineProperty(URL, 'createObjectURL', originalCreate);
      }
      else {
        Reflect.deleteProperty(URL, 'createObjectURL');
      }
      if (originalRevoke) {
        Object.defineProperty(URL, 'revokeObjectURL', originalRevoke);
      }
      else {
        Reflect.deleteProperty(URL, 'revokeObjectURL');
      }
    }
  });

  it('cancels a task still waiting for its turn at once, without touching the one running', async () => {
    let release!: () => void;
    const first = kit.runFFmpegTask(() => new Promise<void>((resolve) => (release = resolve)));
    const controller = new AbortController();
    const task = vi.fn<() => Promise<void>>(async () => {});
    const second = kit.runFFmpegTask(task, { signal: controller.signal });
    const third = vi.fn<() => Promise<void>>(async () => {});
    const last = kit.runFFmpegTask(third);
    await vi.waitFor(() => expect(release).toBeDefined());

    controller.abort();

    await expect(second).rejects.toMatchObject({ name: 'AbortError' });
    expect(fake.instances[0].terminate).not.toHaveBeenCalled();
    expect(third).not.toHaveBeenCalled();

    release();
    await Promise.all([first, last]);
    expect(task).not.toHaveBeenCalled();
    expect(third).toHaveBeenCalled();
  });

  it('never starts with a signal already aborted', async () => {
    const task = vi.fn<() => Promise<void>>(async () => {});

    await expect(kit.runFFmpegTask(task, { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });

    expect(task).not.toHaveBeenCalled();
    expect(fake.instances).toHaveLength(0);
  });

  it('leaves the engine alone when the signal aborts after the task finished', async () => {
    const controller = new AbortController();
    await kit.runFFmpegTask(async () => {}, { signal: controller.signal });

    controller.abort();

    expect(fake.instances[0].terminate).not.toHaveBeenCalled();
  });
});

describe('ffmpeg runner: progress', () => {
  it('passes the progress of ffmpeg on, kept between 0 and 1', async () => {
    fake.behaviour.exec = async (ffmpeg) => {
      [-3, 0.25, 7, Number.NaN].forEach((progress) => ffmpeg.emit('progress', { progress, time: 0 }));
      return 0;
    };
    const progress = vi.fn<(fraction: number) => void>();

    await kit.runFFmpegTask(({ ffmpeg }) => ffmpeg.exec([]), { progress });

    expect(progress.mock.calls).toEqual([[0], [0.25], [1]]);
    expect(fake.instances[0].listeners.progress.size).toBe(0);
  });
});

describe('ffmpeg runner: failures', () => {
  it('turns "Invalid data found" into MediaUnreadableError', async () => {
    failWith(1, '[mov] moov atom not found', 'a.mp4: Invalid data found when processing input');

    const error = await caught(convert());

    expect(error).toBeInstanceOf(kit.MediaUnreadableError);
    expect(kit.mediaError(error)).toEqual({ code: 'media-unreadable', details: expect.stringContaining('moov atom not found') });
  });

  it('turns any other exit code into media-failed, with the end of the log as details', async () => {
    failWith(1, ...Array.from({ length: 60 }, (_, i) => `line ${i}`), 'Conversion failed!');

    const error = await caught(convert());

    expect(error).not.toBeInstanceOf(kit.MediaUnreadableError);
    expect(error).toMatchObject({ code: 'media-failed' });
    const { code, details } = kit.mediaError(error);
    expect(code).toBe('media-failed');
    expect(details).toContain('Conversion failed!');
    expect(details).toContain('line 59');
    expect(details).not.toContain('line 0\n');
  });

  it('judges each command by its own log', async () => {
    failWith(0, 'a.mp4: Invalid data found when processing input');
    await convert();

    failWith(1, 'Unknown encoder');
    const error = await caught(convert());

    expect(error).not.toBeInstanceOf(kit.MediaUnreadableError);
    expect(kit.mediaError(error).details).not.toContain('Invalid data');
  });

  it('keeps the engine after a command that only returned an error code', async () => {
    failWith(1, 'Unknown encoder');
    await caught(convert());

    expect(fake.instances[0].terminate).not.toHaveBeenCalled();
  });

  it('reads the failures the worker sends as plain text', () => {
    expect(kit.mediaError('ErrnoError: FS error')).toEqual({ code: 'media-failed', details: 'ErrnoError: FS error' });
  });
});

describe('ffmpeg runner: temporary files', () => {
  const useTwo = (outcome: () => void) => {
    const names: string[] = [];
    const run = kit.runFFmpegTask(async ({ tempFile }) => {
      names.push(tempFile('.mp4'), tempFile('.mp4'));
      outcome();
    });
    return { names, run };
  };

  it('gives unique names and deletes them at the end', async () => {
    const { names, run } = useTwo(() => {});
    await run;

    expect(new Set(names).size).toBe(2);
    expect(names.every((name) => name.endsWith('.mp4'))).toBe(true);
    expect(fake.instances[0].deleted).toEqual(names);
  });

  it('deletes them when the task fails too', async () => {
    const { names, run } = useTwo(() => {
      throw new Error('boom');
    });

    await expect(run).rejects.toThrow('boom');
    expect(fake.instances[0].deleted).toEqual(names);
  });
});

describe('fetchFile', () => {
  it('reads a blob into bytes, a fresh copy each time (writeFile takes the buffer away)', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])]);

    const [first, second] = [await kit.fetchFile(blob), await kit.fetchFile(blob)];

    expect(first).toEqual(new Uint8Array([1, 2, 3]));
    expect(first.buffer).not.toBe(second.buffer);
  });
});
