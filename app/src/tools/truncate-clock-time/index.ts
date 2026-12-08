import ClockMinus from '~icons/tabler/clock-minus';
import { truncateClockTime } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'truncate-clock-time',
  template: 'texto',
  category: 'Datetime',
  icon: ClockMinus,
  keywords: ['time', 'truncate', 'clock', 'seconds', 'hora', 'horário', 'cortar', 'segundos', 'minutos'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/time/truncate-clock-time',
    license: 'MIT',
  },
  options: [
    // The original's two radio buttons (its `onlySecond` flag).
    { kind: 'segmented', key: 'truncate', default: 'seconds', values: ['seconds', 'minutes'] },
    { kind: 'toggle', key: 'zeroPrint', default: false },
    { kind: 'toggle', key: 'zeroPadding', default: true },
  ],
  errors: ['invalid-time'],
  run: async (input, opts) => {
    const text = input.text ?? '';
    // A box with only spaces is empty, not a wrong time.
    if (!text.trim()) {
      return { id: input.id, status: 'ok', text: '' };
    }
    try {
      return {
        id: input.id,
        status: 'ok',
        text: truncateClockTime(text, opts.truncate === 'seconds', Boolean(opts.zeroPrint), Boolean(opts.zeroPadding)),
      };
    }
    catch (error) {
      return { id: input.id, status: 'error', error: { code: 'invalid-time', details: (error as Error).message } };
    }
  },
});
