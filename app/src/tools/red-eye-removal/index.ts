import EyeOff from '~icons/tabler/eye-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num } from '../_image-ai/options';
import { runWithFaces } from '../_image-ai/run-faces';
import { removeRedEye } from './service';

export const tool = defineVkTool({
  id: 'red-eye-removal',
  template: 'visual',
  category: 'Images',
  icon: EyeOff,
  keywords: ['red eye', 'flash', 'eyes', 'photo fix', 'olho vermelho', 'olhos', 'corrigir foto'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/red-eye-removal.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'no-face', 'face-engine'],
  options: [{ kind: 'range', key: 'sensitivity', min: 0, max: 100, default: 50 }],
  run: (input, opts) => runWithFaces(input, (px, faces) => removeRedEye(px, faces, num(opts.sensitivity, 50, 0, 100)), { suffix: '-redeye' }),
});
