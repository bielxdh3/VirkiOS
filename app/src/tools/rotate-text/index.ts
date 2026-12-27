import RotateClockwise from '~icons/tabler/rotate-clockwise';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { textRun } from '../_omni-utils/text-run';
import { rotateString } from './service';

export const tool = defineVkTool({
  id: 'rotate-text',
  template: 'texto',
  category: 'Text',
  icon: RotateClockwise,
  keywords: ['rotate', 'shift', 'characters', 'girar', 'rotacionar', 'deslocar', 'letras'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/string/rotate',
    license: 'MIT',
  },
  options: [
    { kind: 'number', key: 'step', default: 1 },
    { kind: 'segmented', key: 'direction', values: ['right', 'left'], default: 'right' },
    { kind: 'toggle', key: 'multiLine', default: true },
  ],
  run: textRun((value, opts) => rotateString(
    value,
    // A typed 0 means no rotation; only an empty field falls back to 1.
    Number.isNaN(Number.parseInt(String(opts.step), 10)) ? 1 : Number.parseInt(String(opts.step), 10),
    opts.direction === 'right',
    Boolean(opts.multiLine),
  )),
});
