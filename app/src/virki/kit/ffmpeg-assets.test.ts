import { describe, expect, it } from 'vitest';
import classicWorkerSource from './ffmpeg-classic-worker.js?raw';
import { classicWorkerWithCore, workerAssetURL } from './ffmpeg-assets';

const { runInNewContext } = globalThis.process.getBuiltinModule('node:vm') as typeof import('node:vm');

describe('FFmpeg worker asset URLs', () => {
  it('combines the embedded core with the classic worker and keeps WASM as a Blob URL', async () => {
    const nativeURL = globalThis.URL;
    const originalCreate = Object.getOwnPropertyDescriptor(nativeURL, 'createObjectURL');
    const originalRevoke = Object.getOwnPropertyDescriptor(nativeURL, 'revokeObjectURL');
    const blobs: Blob[] = [];
    const revoked: string[] = [];
    let nextURL = 0;
    Object.defineProperty(nativeURL, 'createObjectURL', {
      configurable: true,
      value: (blob: Blob) => {
        blobs.push(blob);
        nextURL += 1;
        return `blob:ffmpeg-test-${nextURL}`;
      },
    });
    Object.defineProperty(nativeURL, 'revokeObjectURL', {
      configurable: true,
      value: (url: string) => revoked.push(url),
    });

    const core = workerAssetURL('data:text/javascript;base64,Y29yZQ==');
    const wasm = workerAssetURL('data:application/wasm;base64,AAECAwQ=');
    const classWorker = workerAssetURL('data:text/javascript;base64,d29ya2Vy');
    const combinedWorker = classicWorkerWithCore(core, classWorker);
    try {
      expect(core.url).toBe('blob:ffmpeg-test-1');
      expect(wasm.url).toBe('blob:ffmpeg-test-2');
      expect(classWorker.url).toBe('blob:ffmpeg-test-3');
      expect(combinedWorker.url).toBe('blob:ffmpeg-test-4');
      expect(blobs.map(({ type }) => type)).toEqual(['text/javascript', 'application/wasm', 'text/javascript', 'text/javascript']);
      expect(await blobs[0].text()).toBe('core');
      expect([...new Uint8Array(await blobs[1].arrayBuffer())]).toEqual([0, 1, 2, 3, 4]);
      expect(await blobs[2].text()).toBe('worker');
      expect(await blobs[3].text()).toBe('core\nworker');
    }
    finally {
      core.release();
      wasm.release();
      combinedWorker.release();
      if (originalCreate) {
        Object.defineProperty(nativeURL, 'createObjectURL', originalCreate);
      }
      else {
        Reflect.deleteProperty(nativeURL, 'createObjectURL');
      }
      if (originalRevoke) {
        Object.defineProperty(nativeURL, 'revokeObjectURL', originalRevoke);
      }
      else {
        Reflect.deleteProperty(nativeURL, 'revokeObjectURL');
      }
    }

    expect(revoked).toEqual(['blob:ffmpeg-test-1', 'blob:ffmpeg-test-2', 'blob:ffmpeg-test-3', 'blob:ffmpeg-test-4']);
  });

  it('passes embedded WASM bytes to the classic worker core instead of fetching a page Blob URL', async () => {
    const wasmBytes = [0, 97, 115, 109, 1, 0, 0, 0];
    const wasmDataUrl = `data:application/wasm;base64,${btoa(String.fromCharCode(...wasmBytes))}`;
    const wasmBlobs: Blob[] = [];
    const revoked: string[] = [];
    const coreCalls: Record<string, unknown>[] = [];
    const messages: unknown[] = [];
    type Core = { setLogger: () => void; setProgress: () => void };
    let resolveCore!: (core: Core) => void;
    const coreReady = new Promise<Core>((resolve) => (resolveCore = resolve));
    class WorkerURL extends URL {
      static createObjectURL(blob: Blob) {
        wasmBlobs.push(blob);
        return `blob:null/worker-wasm-${wasmBlobs.length}`;
      }

      static revokeObjectURL(url: string) {
        revoked.push(url);
      }
    }
    const self = {
      location: { origin: 'null' },
      createFFmpegCore: (options: Record<string, unknown>) => {
        coreCalls.push(options);
        return coreReady;
      },
      postMessage: (message: unknown) => messages.push(message),
    } as unknown as {
      location: { origin: string };
      onmessage?: (event: { data: { id: string; type: string; data: { coreURL: string; wasmURL: string; workerURL: string } } }) => Promise<void>;
      createFFmpegCore: (options: Record<string, unknown>) => Promise<{ setLogger: () => void; setProgress: () => void }>;
      postMessage: (message: unknown) => void;
    };

    runInNewContext(classicWorkerSource, { self, URL: WorkerURL, Blob, Uint8Array, atob, btoa });
    const firstLoad = self.onmessage?.({
      data: {
        id: 'load',
        type: 'LOAD',
        data: { coreURL: 'blob:null/core.js', wasmURL: wasmDataUrl, workerURL: 'blob:null/worker.js' },
      },
    });

    expect(coreCalls).toHaveLength(1);
    expect(revoked).toEqual([]);
    resolveCore({ setLogger: () => {}, setProgress: () => {} });
    await firstLoad;

    expect(Array.from(coreCalls[0].wasmBinary as Uint8Array)).toEqual(wasmBytes);
    expect(wasmBlobs).toHaveLength(1);
    expect(wasmBlobs[0].type).toBe('application/wasm');
    expect([...new Uint8Array(await wasmBlobs[0].arrayBuffer())]).toEqual(wasmBytes);
    expect(revoked).toEqual(['blob:null/worker-wasm-1']);
    const metadata = new URL(String(coreCalls[0].mainScriptUrlOrBlob)).hash.slice(1);
    expect(JSON.parse(atob(metadata))).toMatchObject({ wasmURL: 'blob:null/worker-wasm-1', workerURL: 'blob:null/worker.js' });
    expect(messages).toEqual([{ id: 'load', type: 'LOAD', data: true }]);

    await self.onmessage?.({
      data: {
        id: 'load-again',
        type: 'LOAD',
        data: { coreURL: 'blob:null/core.js', wasmURL: wasmDataUrl, workerURL: 'blob:null/worker.js' },
      },
    });

    expect(coreCalls).toHaveLength(1);
    expect(wasmBlobs).toHaveLength(1);
    expect(revoked).toEqual(['blob:null/worker-wasm-1']);
    expect(messages).toEqual([
      { id: 'load', type: 'LOAD', data: true },
      { id: 'load-again', type: 'LOAD', data: false },
    ]);
  });

  it('revokes the worker-local WASM URL when core initialization fails', async () => {
    const revoked: string[] = [];
    class WorkerURL extends URL {
      static createObjectURL() {
        return 'blob:null/worker-wasm';
      }

      static revokeObjectURL(url: string) {
        revoked.push(url);
      }
    }
    const messages: unknown[] = [];
    const self = {
      location: { origin: 'null' },
      createFFmpegCore: async () => {
        throw new Error('core initialization failed');
      },
      postMessage: (message: unknown) => messages.push(message),
    } as unknown as {
      location: { origin: string };
      onmessage?: (event: { data: { id: string; type: string; data: { coreURL: string; wasmURL: string; workerURL: string } } }) => Promise<void>;
      createFFmpegCore: () => Promise<never>;
      postMessage: (message: unknown) => void;
    };

    runInNewContext(classicWorkerSource, { self, URL: WorkerURL, Blob, Uint8Array, atob, btoa });
    await self.onmessage?.({
      data: {
        id: 'failed-load',
        type: 'LOAD',
        data: { coreURL: 'blob:null/core.js', wasmURL: 'data:application/wasm;base64,AAE=', workerURL: 'blob:null/worker.js' },
      },
    });

    expect(revoked).toEqual(['blob:null/worker-wasm']);
    expect(messages).toEqual([{ id: 'failed-load', type: 'ERROR', data: 'Error: core initialization failed' }]);
  });
});
