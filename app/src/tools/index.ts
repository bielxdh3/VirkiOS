import type { ExternalTool, ToolCategory, ToolWithCategory, ToolsFilter } from './tools.types';
import { translate as t } from '@/plugins/i18n.plugin';
import { appBaseUrl as base } from '@/utils/base-url';
import { replacedPaths, subAppTools } from '@/external-tools';
import { isStandalone } from '@/virki/download/standalone';
import { withoutMigrated } from '@/virki/omni/migrated';

const modules = import.meta.glob<true, string, ToolWithCategory>('./*/index.ts', { eager: true, import: 'tool' });

// Both config files are optional; fetch them in parallel so app boot waits on at
// most one network round-trip instead of two sequential ones. tools-settings.json is
// imported dynamically for the same reason: a static import would evaluate (and fetch)
// it before this module's own fetches start.
// Optional JSON config next to the app. Standalone (downloaded) pages have no server, so they skip the fetch.
async function fetchOptionalJson<T>(file: string, fallback: T): Promise<T> {
  if (isStandalone()) {
    return fallback;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(`${base}${file}`, { signal: controller.signal });
    return response.ok ? ((await response.json()) as T) : fallback;
  } catch {
    return fallback;
  } finally {
    clearTimeout(timeout);
  }
}

const [filterConfig, externalTools, { toolsSettings, isOfflineMode }] = await Promise.all([
  fetchOptionalJson<ToolsFilter>('tools-filter.json', {}),
  fetchOptionalJson<ExternalTool[]>('external-tools.json', []),
  import('@/tools-settings'),
]);

// The route path does not always match the folder (json-viewer lives at /json-prettify), so remember the folder.
const folderModules = Object.entries(modules).map(([file, tool]) => ({ ...tool, folder: file.split('/')[1] }));

const allModules: ToolWithCategory[] = [...folderModules, ...(withoutMigrated(subAppTools) as unknown as ToolWithCategory[])];

// markdown-it (and its dependency tree) is only needed when a deployment actually
// configures external tools, so it stays out of the startup bundle.
if (externalTools.length > 0) {
  const { default: markdownit } = await import('markdown-it');
  allModules.push(
    ...externalTools.map((externalTool) => {
      const html = markdownit().render(
        externalTool.markdownContent ||
          (externalTool.href ? `${t('tools.external-link-goto')} [${externalTool.href}](${externalTool.href})` : ''),
      );
      return {
        icon: defineAsyncComponent(() => import('@vicons/tabler/es/ExternalLink')),
        ...externalTool,
        component: () => import('@/components/ExternalToolContent.vue'),
        externalHTMLContent: html,
      } as ToolWithCategory;
    }),
  );
}

const makeRegExp = (regex: string | undefined) => (regex ? new RegExp(regex, 'i') : null);
const filters = {
  excludeCategoryFilterRegex: makeRegExp(filterConfig.excludeCategoryFilterRegex),
  includeCategoryFilterRegex: makeRegExp(filterConfig.includeCategoryFilterRegex),
  excludeToolsFilterRegex: makeRegExp(filterConfig.excludeToolsFilterRegex),
  includeToolsFilterRegex: makeRegExp(filterConfig.includeToolsFilterRegex),
};

const requiresInternet = ({ requiresInternet }: ToolWithCategory) =>
  typeof requiresInternet === 'function' ? requiresInternet(toolsSettings) : Boolean(requiresInternet);

const filteredModules = allModules.filter((tool) => {
  // Native tool superseded by a sub-app tool (see src/external-tools/*.json `replaces`): hidden, code kept.
  if (replacedPaths.has(tool.path)) {
    return false;
  }
  if (isOfflineMode && requiresInternet(tool)) {
    return false;
  }
  const category = tool.category || 'Development';
  if (filters.includeToolsFilterRegex?.test(tool.path)) {
    return true;
  }
  if (filters.includeCategoryFilterRegex?.test(category)) {
    return true;
  }
  if (filters.excludeToolsFilterRegex?.test(tool.path)) {
    return false;
  }
  if (filters.excludeCategoryFilterRegex?.test(category)) {
    return false;
  }
  return true;
});

export const toolsByCategory = filteredModules.reduce((la, moduleDef) => {
  let found = la.find((l) => l.name === moduleDef.category);
  if (!found) {
    found = {
      name: moduleDef.category,
      components: [],
    };
    la.push(found);
  }
  found.components.push(moduleDef);
  return la;
}, [] as ToolCategory[]);

export const tools = toolsByCategory.flatMap(({ components }) => components);
