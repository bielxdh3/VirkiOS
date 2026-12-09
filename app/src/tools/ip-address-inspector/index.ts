import { defineTool } from '../tool';
import { translate as t } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: t('tools.ip-address-inspector.title'),
  path: '/ip-address-inspector',
  description: t('tools.ip-address-inspector.description'),
  keywords: ['ip', 'ipv4', 'ipv6', 'cidr', 'private', 'rfc1918', 'cgnat', 'loopback', 'ptr', 'teredo', 'eui-64', 'myip'],
  component: () => import('./ip-address-inspector.vue'),
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/ListSearch')),
  createdAt: new Date('2026-12-09'),
  category: 'Network',
});
