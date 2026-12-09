import FilePencil from '~icons/tabler/file-pencil';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { text } from '../_image-kit/options';
import { BadDateError, editJpegMetadata, NotJpegError } from './service';

export const tool = defineVkTool({
  id: 'edit-image-metadata',
  template: 'arquivos',
  category: 'Images',
  icon: FilePencil,
  keywords: ['exif', 'metadata', 'author', 'date', 'description', 'copyright', 'gps', 'jpeg', 'metadados', 'autor', 'data', 'descrição', 'direitos'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/edit-metadata.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/jpeg'], ext: ['.jpg', '.jpeg'] },
  options: [
    { kind: 'text', key: 'author', default: '' },
    { kind: 'text', key: 'description', default: '' },
    { kind: 'text', key: 'copyright', default: '' },
    { kind: 'text', key: 'date', default: '' },
    { kind: 'checkbox', key: 'clearGps', default: false },
  ],
  errors: ['not-jpeg', 'bad-date'],
  run: async ({ id, file }, opts) => {
    try {
      const bytes = editJpegMetadata(new Uint8Array(await file!.arrayBuffer()), {
        author: text(opts.author),
        description: text(opts.description),
        copyright: text(opts.copyright),
        date: text(opts.date),
        clearGps: Boolean(opts.clearGps),
      });
      const out = new File([bytes as BlobPart], file!.name, { type: 'image/jpeg' });
      return { id, status: 'ok', blob: out, name: out.name, bytesBefore: file!.size, bytesAfter: out.size };
    }
    catch (error) {
      if (error instanceof NotJpegError) {
        return { id, status: 'error', error: { code: 'not-jpeg' } };
      }
      if (error instanceof BadDateError) {
        return { id, status: 'error', error: { code: 'bad-date' } };
      }
      throw error;
    }
  },
});
