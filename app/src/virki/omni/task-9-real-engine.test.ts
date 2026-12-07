// Leva 2, Task 9: ffmpeg often exits 0 on a result that is not what was asked, which a fake engine cannot show.
// These run the real tools, runner and `@ffmpeg/core` on real files; only the Web Worker around the core
// (which Node does not have) is replaced.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { vkToolConfigs } from '../kit/define-vk-tool';
import { optionDefaults } from '../templates/option-defaults';
import '@/tools/gif-speed';
import '@/tools/images-to-gif';
import '@/tools/merge-video';
import '@/tools/video-trim';

const engine = vi.hoisted(() => ({ core: undefined as any, listeners: new Set<(event: { message: string }) => void>() }));

vi.mock('@ffmpeg/ffmpeg', () => ({
  FFmpeg: class {
    on = (event: string, listener: (event: { message: string }) => void) => event === 'log' && engine.listeners.add(listener);
    off = (_event: string, listener: (event: { message: string }) => void) => engine.listeners.delete(listener);
    load = async () => true;
    writeFile = async (name: string, data: Uint8Array | string) => engine.core.FS.writeFile(name, data);
    readFile = async (name: string) => engine.core.FS.readFile(name);
    deleteFile = async (name: string) => engine.core.FS.unlink(name);
    terminate = () => {};
    exec = async (args: string[]) => {
      engine.core.exec(...args);
      const code = engine.core.ret;
      engine.core.reset();
      return code;
    };
  },
}));

const files: Record<string, Uint8Array> = {};

/** A file written by the engine itself, so no binary fixtures are committed. */
function make(name: string, args: string[]) {
  engine.core.exec(...args, name);
  engine.core.reset();
  files[name] = engine.core.FS.readFile(name).slice();
  engine.core.FS.unlink(name);
}

/** The right first bytes, then noise (the same noise on every run). */
function garbage(header: number[]) {
  let seed = 7;
  const noise = Array.from({ length: 20000 }, () => (seed = (seed * 48271) % 2147483647) & 0xFF);
  return new Uint8Array([...header, ...noise]);
}

/** A download that stopped halfway. */
const half = (data: Uint8Array) => data.slice(0, Math.floor(data.length * 0.6));

beforeAll(async () => {
  // The app polyfills Node built-ins for the browser, so ask Node itself for the real ones.
  const require = globalThis.process.getBuiltinModule('node:module').createRequire(import.meta.url);
  const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
  // The core is built for a Web Worker and reads its own address.
  vi.stubGlobal('self', { location: { href: 'file:///ffmpeg-core.js' } });
  engine.core = await require('@ffmpeg/core')({ wasmBinary: readFileSync(require.resolve('@ffmpeg/core/wasm')) });
  engine.core.setLogger((event: { message: string }) => engine.listeners.forEach((listener) => listener(event)));

  const picture = ['-f', 'lavfi', '-i', 'testsrc=size=160x120', '-frames:v', '1'];
  make('a.png', picture);
  make('a.jpg', picture);
  make('a.webp', picture);
  make('a.gif', ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=2']);
  const clip = 'testsrc=size=160x120:rate=24:duration=2';
  make('a.mp4', ['-f', 'lavfi', '-i', clip, '-f', 'lavfi', '-i', 'sine=duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', '-shortest']);

  // Whole files that differ from the first ones in size, sound or format.
  make('big.png', ['-f', 'lavfi', '-i', 'testsrc2=size=320x200', '-frames:v', '1']);
  make('wide.mp4', ['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=30:duration=1', '-f', 'lavfi', '-i', 'sine=sample_rate=48000:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest']);
  make('mute.mp4', ['-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=24:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p']);

  files['noise.gif'] = garbage([...new TextEncoder().encode('GIF89a')]);
  files['noise.png'] = garbage([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  files['noise.mp4'] = garbage([]);
  for (const name of ['a.png', 'a.jpg', 'a.webp', 'a.gif', 'a.mp4']) {
    files[name.replace('a.', 'half.')] = half(files[name]);
  }
}, 120_000);

const fileOf = (name: string) => new File([files[name] as BlobPart], name);

function run(id: string, names: string[], options: Record<string, unknown> = {}) {
  const config = vkToolConfigs().find((c) => c.id === id)!;
  const input = config.template === 'juntar' ? { files: names.map(fileOf) } : { file: fileOf(names[0]) };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  return config.run({ id: 'x', ...input }, { ...optionDefaults(config), ...options }, ctx);
}

/** The pictures a file really holds. */
async function frames(blob: Blob, extension = 'gif') {
  const name = `n.${extension}`;
  engine.core.FS.writeFile(name, new Uint8Array(await blob.arrayBuffer()));
  let last = 0;
  const count = ({ message }: { message: string }) => {
    last = Number(/frame=\s*(\d+)/.exec(message)?.[1] ?? last);
  };
  engine.listeners.add(count);
  engine.core.exec('-i', name, '-map', '0:v', '-f', 'null', '-');
  engine.core.reset();
  engine.listeners.delete(count);
  engine.core.FS.unlink(name);
  return last;
}

describe('a broken input never becomes a download', () => {
  it.each([
    ['gif-speed', ['noise.gif']],
    ['gif-speed', ['half.gif']],
    ['images-to-gif', ['a.png', 'noise.png']],
    ['images-to-gif', ['noise.png', 'a.png']],
    ['images-to-gif', ['a.png', 'half.png']],
    ['images-to-gif', ['a.png', 'half.jpg']],
    ['images-to-gif', ['half.jpg', 'a.png']],
    ['images-to-gif', ['a.png', 'half.webp']],
    ['merge-video', ['a.mp4', 'noise.mp4']],
    ['merge-video', ['noise.mp4', 'a.mp4']],
    ['merge-video', ['a.mp4', 'half.mp4']],
  ])('%s %j', async (id, names) => {
    const result = await run(id, names);
    expect(result).toMatchObject({ status: 'error', error: { code: 'media-unreadable' } });
    expect(result.blob).toBeUndefined();
  }, 60_000);

  it.each([
    ['gif-speed', ['a.gif']],
    ['images-to-gif', ['a.png', 'big.png']],
    ['images-to-gif', ['a.jpg', 'a.jpg']],
    ['images-to-gif', ['a.png', 'a.jpg', 'a.webp']],
    ['merge-video', ['a.mp4', 'a.mp4']],
    ['merge-video', ['a.mp4', 'wide.mp4']],
    ['merge-video', ['a.mp4', 'mute.mp4']],
    ['merge-video', ['mute.mp4', 'a.mp4']],
  ])('%s still works with whole files %j', async (id, names) => {
    const result = await run(id, names);
    expect(result.error?.details).toBeUndefined();
    expect(result.status).toBe('ok');
    expect(result.blob!.size).toBeGreaterThan(1000);
  }, 60_000);

  it('keeps every picture of a set that mixes formats', async () => {
    const same = await run('images-to-gif', ['a.png', 'a.png', 'a.png']);
    const mixed = await run('images-to-gif', ['a.png', 'a.jpg', 'a.webp']);
    const all = await frames(same.blob!);
    // Three pictures (the encoder may hold or repeat the last one).
    expect(all).toBeGreaterThanOrEqual(3);
    expect(await frames(mixed.blob!)).toBe(all);
  }, 60_000);
});

// The test clip is like most real ones: H.264 with B-frames and a single keyframe at the start.
describe('video-trim keeps the picture', () => {
  it.each([
    ['0 -', 48],
    ['0 - 1', 24],
    ['1 -', 24],
    ['0.5 - 1.5', 24],
  ])('"%s" gives about %d pictures', async (range, expected) => {
    const result = await run('video-trim', ['a.mp4'], { range });
    expect(result.status).toBe('ok');
    const pictures = await frames(result.blob!, 'mp4');
    expect(pictures).toBeGreaterThanOrEqual(expected - 3);
    expect(pictures).toBeLessThanOrEqual(expected + 3);
  }, 60_000);
});
