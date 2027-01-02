// Test double for `@ffmpeg/ffmpeg`: the real runner (kit/ffmpeg) runs on top of it, so queue, abort and error
// mapping are the shipped ones. Use with: vi.mock('@ffmpeg/ffmpeg', () => import('../_omni-utils/fake-ffmpeg'))
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import type { VkInput } from '@/virki/kit/define-vk-tool';
import { optionDefaults } from '@/virki/templates/option-defaults';

export { FakeFFmpeg as FFmpeg, engine, runTool };

type Listener = (event: any) => void;

const engine = {
  execs: [] as string[][],
  written: new Map<string, unknown>(),
  /** When set, every command fails and logs this line. */
  failLog: '',
  /** When set, only the next command fails and logs this line. */
  failNextLog: '',
  reset() {
    this.execs = [];
    this.written = new Map();
    this.failLog = '';
    this.failNextLog = '';
  },
  /** The commands run, with the random temp names replaced by #1, #2... in order of appearance. */
  commands(): string[][] {
    const seen: string[] = [];
    const stable = (text: string) => text.replace(/[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}/g, (id) => {
      if (!seen.includes(id)) {
        seen.push(id);
      }
      return `#${seen.indexOf(id) + 1}`;
    });
    return this.execs.map((args) => args.map(stable));
  },
};

class FakeFFmpeg {
  private listeners: Record<string, Set<Listener>> = { log: new Set(), progress: new Set() };
  load = async () => true;
  writeFile = async (name: string, data: unknown) => {
    engine.written.set(name, data);
    return true;
  };

  exec = async (args: string[]) => {
    engine.execs.push(args);
    const failLog = engine.failNextLog || engine.failLog;
    engine.failNextLog = '';
    if (failLog) {
      this.listeners.log.forEach((l) => l({ message: failLog }));
      return 1;
    }
    this.listeners.progress.forEach((l) => l({ progress: 0.5 }));
    return 0;
  };

  readFile = async () => new Uint8Array([1, 2, 3]);
  deleteFile = async () => true;
  terminate = () => {};
  on(event: string, listener: Listener) {
    this.listeners[event].add(listener);
  }

  off(event: string, listener: Listener) {
    this.listeners[event].delete(listener);
  }
}

/** Runs a registered tool the way a template does: its default options plus `opts`. */
async function runTool(id: string, input: Omit<VkInput, 'id'>, opts: Record<string, unknown> = {}, signal = new AbortController().signal) {
  const config = vkToolConfigs().find((c) => c.id === id)!;
  const progress: number[] = [];
  const result = await config.run({ id: 'f1', ...input }, { ...optionDefaults(config), ...opts }, { signal, progress: (f) => progress.push(f) });
  return { config, result, progress };
}
