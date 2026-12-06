import AlignLeft from '~icons/tabler/align-left';
import FileZip from '~icons/tabler/file-zip';
import Photo from '~icons/tabler/photo';
import Files from '~icons/tabler/files';
import FileSettings from '~icons/tabler/file-settings';
import Crop from '~icons/tabler/crop';
import Table from '~icons/tabler/table';
import Eye from '~icons/tabler/eye';
import RotateClockwise2 from '~icons/tabler/rotate-clockwise-2';
import Search from '~icons/tabler/search';
import type { VkInput, VkToolConfig } from '../../kit/define-vk-tool';
import type { VkItemResult } from '../../kit/job-runner';

export { galleryConfigs };

// Demo tools for the template gallery (dev only). The logic is made up: it waits a little and answers; nothing is processed.

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new Error('abort'));
    }, { once: true });
  });

const source = { original: null, license: 'MIT' } as const;
const levels = (key: string): VkToolConfig['options'] => [{ kind: 'segmented', key, values: ['leve', 'forte'], default: 'leve', warnWhen: (v: never) => (v as string) === 'forte' }];

async function fake(input: VkInput, ctx: { signal: AbortSignal; progress: (n: number) => void }, extra: Partial<VkItemResult> = {}): Promise<VkItemResult> {
  for (let n = 1; n <= 4; n++) {
    await wait(250, ctx.signal);
    ctx.progress(n / 4);
  }
  const name = input.file?.name ?? '';
  if (name.startsWith('trancado') && input.password !== '1234') {
    return { id: input.id, status: 'locked', error: { code: input.password ? 'wrong-password' : 'locked' } };
  }
  if (name.startsWith('quebrado')) {
    return { id: input.id, status: 'error', error: { code: 'quebrado', details: 'demo: arquivo de teste quebrado' } };
  }
  if (name.startsWith('igual')) {
    return { id: input.id, status: 'same' };
  }
  const blob = input.file ?? new Blob(['demo']);
  return { id: input.id, status: 'ok', name: `novo-${name || 'resultado.txt'}`, blob, bytesBefore: input.file?.size, bytesAfter: Math.round((input.file?.size ?? 0) * 0.4), ...extra };
}

const pdf = { mime: ['application/pdf'], ext: ['.pdf'], magic: [new Uint8Array([0x25, 0x50, 0x44, 0x46])] };

const galleryConfigs: VkToolConfig[] = [
  {
    id: 'vk-galeria-texto',
    template: 'texto',
    category: 'Text',
    icon: AlignLeft,
    source,
    live: true,
    options: levels('modo'),
    errors: ['quebrado'],
    run: async (input) => ({ id: input.id, status: 'ok', text: (input.text ?? '').toUpperCase() }),
  },
  {
    id: 'vk-galeria-arquivos',
    template: 'arquivos',
    category: 'PDF',
    icon: FileZip,
    source,
    accept: pdf,
    options: levels('nivel'),
    advanced: [{ group: 'imagens', icon: Photo, options: [{ kind: 'checkbox', key: 'cinza', default: false }, { kind: 'range', key: 'qualidade', min: 10, max: 100, default: 75 }] }],
    errors: ['quebrado'],
    estimate: (input) => (input.file?.size ?? 0) * 0.4,
    run: (input, _opts, ctx) => fake(input, ctx),
  },
  {
    id: 'vk-galeria-juntar',
    template: 'juntar',
    category: 'PDF',
    icon: Files,
    source,
    accept: pdf,
    options: levels('nivel'),
    run: async (input, _opts, ctx) => fake({ ...input, file: input.files?.[0] }, ctx, { name: 'juntos.pdf' }),
  },
  {
    id: 'vk-galeria-paginas',
    template: 'paginas',
    category: 'PDF',
    icon: FileSettings,
    source,
    accept: pdf,
    options: levels('nivel'),
    run: (input, _opts, ctx) => fake(input, ctx, { name: 'paginas.pdf' }),
  },
  {
    id: 'vk-galeria-visual',
    template: 'visual',
    category: 'Images',
    icon: Crop,
    source,
    accept: { mime: ['image/*'], ext: ['.png', '.jpg', '.jpeg', '.webp'] },
    visual: { crop: true },
    options: levels('nivel'),
    run: (input, _opts, ctx) => fake(input, ctx, { name: 'recortada.png' }),
  },
  {
    id: 'vk-galeria-dados',
    template: 'dados',
    category: 'Data',
    icon: Table,
    source,
    accept: { mime: [], ext: ['.csv'] },
    options: [],
    data: {
      load: async (file) => {
        const [head, ...lines] = (await file.text()).trim().split(/\r?\n/);
        return { columns: head.split(','), rows: lines.map((l) => l.split(',')) };
      },
    },
    run: (input, _opts, ctx) => fake({ ...input, file: new File([[input.dataset?.columns.join(','), ...(input.dataset?.rows.map((r) => r.join(',')) ?? [])].join('\n')], input.file?.name ?? 'dados.csv') }, ctx, { name: 'dados-editados.csv' }),
  },
  {
    id: 'vk-galeria-visualizador',
    template: 'visualizador',
    category: 'PDF',
    icon: Eye,
    source,
    accept: pdf,
    options: [],
    viewer: {
      modes: [
        { id: 'girar', icon: RotateClockwise2, run: (s) => s.notice(`girar (${s.pageCount})`) },
        { id: 'busca', icon: Search, toggle: true, run: () => {} },
      ],
    },
    run: async (input) => ({ id: input.id, status: 'ok' }),
  },
];
