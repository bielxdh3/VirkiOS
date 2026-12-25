import PhotoSearch from '~icons/tabler/photo-search';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { translate as t } from '@/plugins/i18n.plugin';
import { num } from '../_image-kit/options';
import { readPixels } from '../_image-kit/raster';
import { dHash, duplicatesReport, groupDuplicates } from './service';
import type { HashedImage } from './service';

export const tool = defineVkTool({
  id: 'find-duplicate-images',
  template: 'juntar',
  category: 'Images',
  icon: PhotoSearch,
  keywords: ['duplicates', 'similar', 'perceptual hash', 'dhash', 'duplicadas', 'parecidas', 'repetidas', 'fotos'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/find-duplicates.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  options: [{ kind: 'range', key: 'threshold', min: 0, max: 20, default: 8 }],
  run: async (input, opts) => {
    const hashed: HashedImage[] = [];
    const skipped: string[] = [];
    for (const file of input.files ?? []) {
      try {
        hashed.push({ name: file.name, hash: dHash(await readPixels(file)) });
      }
      catch {
        skipped.push(file.name);
      }
    }
    const report = duplicatesReport(groupDuplicates(hashed, num(opts.threshold, 8, 0, 20)), (input.files ?? []).length, skipped, {
      group: (n) => t('tools.find-duplicate-images.report.group', { n }),
      none: t('tools.find-duplicate-images.report.none'),
      skipped: t('tools.find-duplicate-images.report.skipped'),
      checked: (n) => t('tools.find-duplicate-images.report.checked', { n }, n),
    });
    return { id: input.id, status: 'ok', blob: new Blob([report], { type: 'text/plain;charset=utf-8' }), name: 'duplicates.txt', text: report };
  },
});
