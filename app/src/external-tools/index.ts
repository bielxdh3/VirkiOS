import { loadSubAppTools, type SubAppMenu } from './load';

// Todo `src/external-tools/<sub-app>.json` entra no menu; adicionar um sub-app nao exige mexer em codigo.
const menus = Object.values(import.meta.glob<SubAppMenu>('./*.json', { eager: true, import: 'default' }));

export const { tools: subAppTools, replacedPaths, showcase: showcaseApps } = loadSubAppTools(menus, {
  icon: defineAsyncComponent(() => import('@vicons/tabler/es/ExternalLink')),
  component: () => import('@/components/ExternalToolContent.vue'),
});
