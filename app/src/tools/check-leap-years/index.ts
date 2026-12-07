import CalendarEvent from '~icons/tabler/calendar-event';
import { checkLeapYear } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'check-leap-years',
  template: 'texto',
  category: 'Datetime',
  icon: CalendarEvent,
  keywords: ['leap', 'year', 'calendar', 'date', 'ano', 'bissexto', 'calendário', 'fevereiro'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/time/check-leap-years',
    license: 'MIT',
  },
  options: [],
  run: async input => ({ id: input.id, status: 'ok', text: checkLeapYear(input.text ?? '') }),
});
