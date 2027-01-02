// Test double for the Task 9 tools: records what a copied service asks ffmpeg to do.
import type { FFmpegTaskContext } from '@/virki/kit/ffmpeg';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import type { VkInput } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';

export { fake, fakeRunFFmpegTask, runTool, media };

const fake = {
  exec: [] as string[][],
  written: new Map<string, unknown>(),
  deleted: [] as string[],
  opts: undefined as unknown,
  failNextExec: false,
  reset() {
    fake.exec = [];
    fake.written = new Map();
    fake.deleted = [];
    fake.opts = undefined;
    fake.failNextExec = false;
  },
};

/** Same shape as `runFFmpegTask`; temp files are t1, t2, ... in the order the service asks for them. */
function fakeRunFFmpegTask<T>(task: (context: FFmpegTaskContext) => Promise<T>, opts?: unknown): Promise<T> {
  fake.opts = opts;
  let n = 0;
  const ffmpeg = {
    on: () => {},
    off: () => {},
    writeFile: async (name: string, data: unknown) => {
      fake.written.set(name, data);
    },
    exec: async (args: string[]) => {
      fake.exec.push(args);
      if (fake.failNextExec) {
        fake.failNextExec = false;
        throw new Error('ffmpeg exit code 1');
      }
      return 0;
    },
    readFile: async () => new Uint8Array([1, 2, 3]),
    deleteFile: async (name: string) => { fake.deleted.push(name); },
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
