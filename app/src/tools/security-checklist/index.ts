import { defineTool } from '../tool';
import { translate as t } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: t('tools.security-checklist.title'),
  path: '/security-checklist',
  description: t('tools.security-checklist.description'),
  keywords: ['security', 'checklist', 'cybersecurity', 'privacy', 'passwords', 'myip'],
  component: () => import('./security-checklist.vue'),
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/ShieldCheck')),
  createdAt: new Date('2026-12-04'),
  category: 'Crypto',
});
