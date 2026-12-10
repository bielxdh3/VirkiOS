import UserOff from '~icons/tabler/user-off';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { num, pick } from '../_image-ai/options';
import { runWithFaces } from '../_image-ai/run-faces';
import { EFFECTS, hideFaces } from './service';

export const tool = defineVkTool({
  id: 'blur-faces',
  template: 'visual',
  category: 'Images',
  icon: UserOff,
  keywords: ['blur faces', 'hide faces', 'privacy', 'anonymize', 'pixelate', 'borrar rostos', 'esconder rostos', 'privacidade', 'anonimizar'],
  source: { original: 'https://github.com/snapotter-hq/SnapOtter/blob/b37f9d6af3439658c388081de5b50cf3c492272d/apps/api/src/routes/tools/blur-faces.ts', license: 'AGPL-3.0' },
  accept: { mime: ['image/*'], ext: [] },
  errors: ['unreadable', 'no-face', 'face-engine'],
  options: [
    { kind: 'segmented', key: 'effect', values: [...EFFECTS], default: 'blur' },
    { kind: 'range', key: 'strength', min: 1, max: 100, default: 70 },
    { kind: 'range', key: 'padding', min: 0, max: 100, default: 20 },
  ],
  run: (input, opts) =>
    runWithFaces(input, (px, faces) => hideFaces(px, faces, {
      effect: pick(opts.effect, EFFECTS),
      strength: num(opts.strength, 70, 1, 100),
      padding: num(opts.padding, 20, 0, 100),
    }), { suffix: '-faces-hidden' }),
});
