import RotateClockwise from '~icons/tabler/rotate-clockwise';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { processImage } from './service';

export const tool = defineVkTool({
  id: 'image-rotate',
  template: 'arquivos',
  category: 'Images',
  icon: RotateClockwise,
  keywords: ['rotate', 'image', 'angle', 'jpg', 'png', 'girar', 'rotacionar', 'imagem', 'foto'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/image/generic/rotate',
    license: 'MIT',
  },
  accept: { mime: ['image/*'], ext: [] },
  options: [
    { kind: 'segmented', key: 'rotateMethod', default: 'Preset', values: ['Preset', 'Custom'] },
    { kind: 'select', key: 'presetAngle', default: '90', values: ['90', '180', '270'] },
    { kind: 'number', key: 'customAngle', default: 90, min: -360, max: 360 },
  ],
  errors: ['no-angle', 'rotate-failed'],
  preview: 'image',
  run: async ({ id, file }, opts) => {
    try {
      const chosen = opts.rotateMethod === 'Custom' ? opts.customAngle : opts.presetAngle;
      // An emptied number field gives null, which Number() reads as 0: an "ok" picture that was never turned.
      if (chosen === null || chosen === undefined || chosen === '') {
        return { id, status: 'error', error: { code: 'no-angle' } };
      }
      const angle = Number(chosen);
      const out = await processImage(file!, angle);
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      return { id, status: 'error', error: { code: 'rotate-failed', details: String(error) } };
    }
  },
});
