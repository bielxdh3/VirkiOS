import { translate as t } from '@/plugins/i18n.plugin';
import { defineTool } from '../tool';

export const tool = defineTool({
  name: t('tools.video-frame-extractor.title'),
  path: '/video-frame-extractor',
  description: t('tools.video-frame-extractor.description'),
  keywords: ['video', 'frame', 'screenshot', 'capture', 'extract', 'thumbnail', 'youtube', 'quadro'],
  component: () => import('./video-frame-extractor.vue'),
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/Movie')),
  createdAt: new Date('2026-12-04'),
  category: 'YouTube',
});
