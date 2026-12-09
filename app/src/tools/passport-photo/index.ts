import IdBadge from '~icons/tabler/id-badge-2';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick, text } from '../_image-ai/options';
import { runWithFaces } from '../_image-ai/run-faces';
import { makePassport, SIZES } from './service';
import type { SizeId } from './service';

const SIZE_IDS = Object.keys(SIZES) as SizeId[];

export const tool = defineVkTool({
  id: 'passport-photo',
  template: 'visual',
  category: 'Images',
  icon: IdBadge,
  keywords: ['passport', 'id photo', 'visa', 'document photo', 'foto 3x4', 'passaporte', 'foto de documento', 'visto', 'rg', 'cnh'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/passport-photo.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'no-face', 'face-engine'],
  options: [
    { kind: 'select', key: 'size', values: SIZE_IDS, default: '35x45' },
    { kind: 'segmented', key: 'dpi', values: ['300', '600'], default: '300' },
    { kind: 'color', key: 'background', default: '#ffffff' },
  ],
  advanced: [
    {
      group: 'head',
      icon: IdBadge,
      options: [{ kind: 'range', key: 'headPercent', min: 50, max: 90, default: 75 }],
    },
  ],
  run: (input, opts) =>
    runWithFaces(input, (px, faces) => makePassport(px, faces[0], {
      size: pick(opts.size, SIZE_IDS),
      dpi: opts.dpi === '600' ? 600 : 300,
      headPercent: num(opts.headPercent, 75, 50, 90),
      background: text(opts.background, '#ffffff'),
    }), { suffix: '-passport' }),
});
