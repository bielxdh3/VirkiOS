import FileSymlink from '~icons/tabler/file-symlink';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { zipBlobs } from '@/virki/templates/download';
import { num, text } from '../_image-kit/options';
import { renameAll } from './service';

export const tool = defineVkTool({
  id: 'bulk-rename',
  template: 'juntar',
  category: 'Images',
  icon: FileSymlink,
  keywords: ['rename', 'bulk', 'batch', 'files', 'pattern', 'zip', 'renomear', 'em lote', 'arquivos', 'padrão', 'numerar'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/bulk-rename.ts', license: 'AGPL-3.0' },
  options: [
    { kind: 'text', key: 'pattern', default: 'photo-{n}' },
    { kind: 'number', key: 'start', min: 0, max: 100000, default: 1 },
    { kind: 'number', key: 'digits', min: 1, max: 8, default: 3 },
  ],
  run: async (input, opts) => {
    const files = input.files ?? [];
    const date = new Date().toISOString().slice(0, 10);
    const names = renameAll(files.map((f) => f.name), text(opts.pattern, 'photo-{n}') || 'photo-{n}', num(opts.start, 1, 0, 100000), num(opts.digits, 3, 1, 8), date);
    const blob = await zipBlobs(files.map((file, i) => ({ name: names[i], blob: file })));
    const list = files.map((f, i) => `${f.name}  ->  ${names[i]}`).join('\n');
    return { id: input.id, status: 'ok', blob, name: 'renamed.zip', bytesAfter: blob.size, text: list };
  },
});
