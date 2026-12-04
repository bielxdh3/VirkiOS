import { translate as t } from '@/plugins/i18n.plugin';
import { defineTool } from '../tool';

export const tool = defineTool({
  name: t('tools.youtube-thumbnail.title'),
  path: '/youtube-thumbnail',
  description: t('tools.youtube-thumbnail.description'),
  keywords: ['youtube', 'thumbnail', 'miniatura', 'capa', 'video', 'ytimg'],
  component: () => import('./youtube-thumbnail.vue'),
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/BrandYoutube')),
  createdAt: new Date('2026-12-04'),
  category: 'YouTube',
  requiresInternet: true,
});
