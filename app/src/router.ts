import { START_LOCATION, createRouter, createWebHashHistory, createWebHistory } from 'vue-router';
import { type ActiveLoader, useLoading } from 'vue-loading-overlay';
import { layouts } from './layouts/index';
import HomePage from './pages/Home.page.vue';
import NotFound from './pages/404.page.vue';
import { tools } from './tools';
import { config } from './config';
import { useAppTheme } from './ui/theme/themes';
import { useRecentTools } from './virki/recent.store';
import { reportToolOpen } from './virki/tool-stats';
import { OMNI_MIGRATED } from './virki/omni/migrated';
import { isStandalone, standaloneToolPath } from './virki/download/standalone';
import { isolationGuard } from './virki/isolation';

// Conditional dynamic import: import.meta.env.DEV is statically false in production
// builds, so the demo gallery (and everything it imports: c-markdown, markdown-it, …)
// is dead-code-eliminated from the bundle instead of shipping in the entry graph.
const demoRoutes =
  import.meta.env.DEV && config.app.env === 'development' ? (await import('./ui/demo/demo.routes')).routes : [];

const $loading = useLoading();
const toolsRoutes = tools.map(({ path, name, component, ...config }) => ({
  path,
  name,
  component,
  // Sub-app tools (src/external-tools): full page load, the route belongs to another app (nginx proxy).
  beforeEnter: config.externalUrl
    ? () => {
        useRecentTools().recordVisit(path);
        void reportToolOpen(path);
        window.location.assign(config.externalUrl as string);
        return false;
      }
    : undefined,
  meta: { isTool: true, layout: layouts.toolLayout, name, ...config },
}));
const toolsRedirectRoutes = tools
  .filter(({ redirectFrom }) => redirectFrom && redirectFrom.length > 0)
  .flatMap(
    ({ path, redirectFrom }) => redirectFrom?.map((redirectSource) => ({ path: redirectSource, redirect: path })) ?? [],
  );

if (isStandalone()) {
  // Always open on the tool the page carries: a stale or foreign hash is replaced before the first navigation.
  const toolPath = standaloneToolPath() ?? '/';
  if (!window.location.hash.startsWith(`#${toolPath}`)) {
    window.location.hash = `#${toolPath}`;
  }
}

const router = createRouter({
  // Standalone (downloaded) pages run from file://, where only hash routing works.
  history: isStandalone() ? createWebHashHistory() : createWebHistory(config.app.baseUrl),
  // The document is the app's scroller (see MenuLayout.vue)
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) {
      return savedPosition;
    }
    if (to.path !== from.path) {
      return { top: 0 };
    }
  },
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomePage,
    },
    {
      path: '/about',
      name: 'about',
      component: () => import('./pages/About.vue'),
    },
    {
      path: '/c/:category/:sub?',
      name: 'category',
      component: () => import('./virki/CategoryPage.vue'),
    },
    ...toolsRoutes,
    ...toolsRedirectRoutes,
    // Old OmniTools addresses (links, bookmarks) land on the native tool.
    ...Object.entries(OMNI_MIGRATED).map(([path, redirect]) => ({ path, redirect })),
    ...demoRoutes,
    {
      path: '/:pathMatch(.*)*',
      name: 'NotFound',
      component: NotFound,
    },
  ],
});

// Adblock and connectivity tests run without cross-origin isolation, everything else with it: moving between the two kinds
// is a full page load, because the headers belong to the document (src/virki/isolation.ts).
router.beforeEach(
  isolationGuard({
    start: START_LOCATION,
    standalone: isStandalone,
    href: (to) => router.resolve(to.path).href,
    assign: (url) => window.location.assign(url),
  }),
);

let loader: ActiveLoader | null = null;
let loaderTimeoutId: NodeJS.Timeout | null = null;

router.beforeEach((to, from) => {
  // Only show loading for actual route changes, not just query param changes
  if (to.path !== from.path) {
    const theme = useAppTheme();
    loaderTimeoutId = setTimeout(() => {
      // Scope the overlay to the routed page so the nav bar and menu stay
      // visible; on the very first navigation the layout isn't mounted yet
      // and the overlay falls back to fullscreen.
      const pageContainer = document.querySelector<HTMLElement>('.page-content');
      loader = $loading?.show({
        color: theme.value.primary.color,
        ...(pageContainer ? { container: pageContainer } : {}),
      });
    }, 350);
  }
});

router.afterEach((to) => {
  if (to.meta.isTool && !to.meta.externalUrl) {
    useRecentTools().recordVisit(to.path);
    void reportToolOpen(to.path);
  }
  if (loaderTimeoutId) {
    clearTimeout(loaderTimeoutId);
    loaderTimeoutId = null;
  }
  if (loader) {
    loader.hide();
    loader = null;
  }
});

export default router;
