import { translate as t } from '@/plugins/i18n.plugin';
import { defineTool } from '../tool';

// The only tool that needs a Virki sign-in (owner's choice sheet, issue #56). The converter itself (Calibre on a server)
// is not built yet: signed-in visitors see a "coming soon" note. The server side lives under /api/v1/private/.
export const tool = defineTool({
  name: t('tools.ebook-converter.title'),
  path: '/ebook-converter',
  description: t('tools.ebook-converter.description'),
  keywords: ['ebook', 'calibre', 'epub', 'mobi', 'azw3', 'kindle'],
  component: () => import('./ebook-converter.vue'),
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/Book')),
  createdAt: new Date('2026-12-14'),
  category: 'Converters',
  requiresLogin: true,
  requiresInternet: true,
  externAccessDescription: t('tools.ebook-converter.externalAccess'),
});
