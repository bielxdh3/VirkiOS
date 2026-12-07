import BrandDiscord from '~icons/tabler/brand-discord';
import { DiscordTimestampGenerator } from './service';
import type { DiscordTimestampFormat } from './service';
import { defineVkTool } from '@/virki/kit/define-vk-tool';

export const tool = defineVkTool({
  id: 'discord-timestamp',
  template: 'texto',
  category: 'Datetime',
  icon: BrandDiscord,
  keywords: ['discord', 'timestamp', 'time', 'datetime', 'data', 'hora', 'horário'],
  source: {
    original: 'https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4/src/pages/tools/time/discord-timestamp',
    license: 'MIT',
  },
  options: [
    { kind: 'toggle', key: 'enforceUTC', default: true },
    { kind: 'select', key: 'format', default: 'F', values: ['t', 'T', 'd', 'D', 'f', 'F', 'R'] },
  ],
  run: async (input, opts) => ({
    id: input.id,
    status: 'ok',
    text: DiscordTimestampGenerator(input.text ?? '', {
      format: opts.format as DiscordTimestampFormat,
      enforceUTC: Boolean(opts.enforceUTC),
    }),
  }),
});
