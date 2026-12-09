// Test double for the SnapOtter-port media tools: records what a service asks ffmpeg to do, and answers ffprobe with
// the streams the test sets. Use with: vi.mock('@/virki/kit/ffmpeg', async (o) => ({ ...(await o<object>()), runFFmpegTask: (await import('../_media-b/fake')).fakeRunFFmpegTask }))
import type { FFmpegTaskContext } from '@/virki/kit/ffmpeg';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import type { VkInput } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';

export { fake, fakeRunFFmpegTask, runTool, media, probeOf };

interface ProbeSpec {
  duration?: number | null;
  audio?: { sampleRate?: number; channels?: number; bits?: number; codec?: string } | false;
  video?: { width?: number; height?: number; fps?: string } | false;
  subtitles?: number;
  tags?: Record<string, string>;
}

/** The JSON `ffprobe -of json` prints for a file with these streams. */
function probeOf({ duration = 100, audio = {}, video = false, subtitles = 0, tags }: ProbeSpec = {}) {
  const streams: Record<string, unknown>[] = [];
  if (video) {
    streams.push({ codec_type: 'video', codec_name: 'h264', width: video.width ?? 1280, height: video.height ?? 720, avg_frame_rate: video.fps ?? '30/1' });
  }
  if (audio) {
    streams.push({ codec_type: 'audio', codec_name: audio.codec ?? 'mp3', sample_rate: String(audio.sampleRate ?? 44100), channels: audio.channels ?? 2, bits_per_sample: audio.bits ?? 0 });
  }
  for (let i = 0; i < subtitles; i++) {
    streams.push({ codec_type: 'subtitle', codec_name: 'subrip', tags: { language: 'eng' } });
  }
  return { streams, format: { ...(duration === null ? {} : { duration: String(duration) }), tags } };
}

const fake = {
  exec: [] as string[][],
  probes: [] as string[][],
  dirs: [] as string[],
  written: new Map<string, unknown>(),
  /** What ffprobe answers (set per test). */
  probe: probeOf() as unknown,
  /** What `readFile` returns for a name (anything else gets three bytes). */
  files: new Map<string, Uint8Array | string>(),
  /** A command that must fail, by a word it contains. */
  failOn: '' as string,
  opts: undefined as unknown,
  reset() {
    fake.exec = [];
    fake.probes = [];
    fake.dirs = [];
    fake.written = new Map();
    fake.files = new Map();
    fake.probe = probeOf();
    fake.failOn = '';
    fake.opts = undefined;
  },
};

/** Same shape as `runFFmpegTask`; temp files are t1, t2, ... in the order the service asks for them. */
function fakeRunFFmpegTask<T>(task: (context: FFmpegTaskContext) => Promise<T>, opts?: unknown): Promise<T> {
  fake.opts = opts;
  let n = 0;
  const store = new Map<string, Uint8Array | string>();
  const ffmpeg = {
    on: () => {},
    off: () => {},
    writeFile: async (name: string, data: unknown) => {
      fake.written.set(name, data);
      store.set(name, data as Uint8Array | string);
    },
    exec: async (args: string[]) => {
      fake.exec.push(args);
      if (fake.failOn && args.includes(fake.failOn)) {
        throw new Error(`ffmpeg exit code 1 (${fake.failOn})`);
      }
      return 0;
    },
    ffprobe: async (args: string[]) => {
      fake.probes.push(args);
      if (fake.probe !== null) {
        store.set(args[args.indexOf('-o') + 1], JSON.stringify(fake.probe));
      }
      // Like the real core, which answers -1 whether it worked or not.
      return -1;
    },
    readFile: async (name: string, encoding?: string) => {
      if (name.endsWith('.json') && !store.has(name)) {
        throw new Error('no such file');
      }
      const data = fake.files.get(name) ?? store.get(name) ?? new Uint8Array([1, 2, 3]);
      return encoding === 'utf8' && typeof data !== 'string' ? new TextDecoder().decode(data) : data;
    },
    deleteFile: async () => true,
    createDir: async (name: string) => {
      fake.dirs.push(name);
    },
    deleteDir: async () => true,
  };
  return task({ ffmpeg: ffmpeg as never, tempFile: (ext) => `t${++n}${ext}` });
}

const media = (name: string, type = 'video/mp4') => new File([new Uint8Array(4)], name, { type });

/** Runs a registered tool the way a template does: its default options plus what the test changes. */
function runTool(id: string, input: Omit<VkInput, 'id'>, opts: Record<string, unknown> = {}) {
  const config = vkToolConfigs().find((c) => c.id === id)!;
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  return { ctx, result: config.run({ id: 'x', ...input }, { ...optionDefaults(config), ...opts }, ctx) };
}
