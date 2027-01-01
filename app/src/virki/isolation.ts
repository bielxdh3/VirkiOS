/**
 * Cross-origin isolation (COOP/COEP) and the routes that must not have it.
 *
 * The portal is isolated everywhere (WASM threads for ffmpeg and LibreOffice need it). Isolation makes the browser drop the
 * answer of any `no-cors` request to a site that sends no Cross-Origin-Resource-Policy header, so tests that only ask
 * "does this site answer?" (adblock test, site connectivity test) would see every site as blocked. Those routes are served
 * without COOP/COEP (nginx.conf, Vite dev and preview servers) and the service worker lets them through to the network.
 *
 * Headers belong to a full document load, so moving between an open route and any other route has to reload the page.
 *
 * No imports: vite.config.ts and the tests load this file too.
 */
export { ISOLATION_FREE_ROUTES, isIsolationFreeRoute, needsFullLoad, isolationFreeNavigationDenylist, isolationFreeNginxPattern, stripIsolationHeaders, isolationGuard };

/** Router paths (no base path) that are served without COOP/COEP. */
const ISOLATION_FREE_ROUTES = ['/adblock-test', '/connectivity-test'];

/** A router or URL path, with or without a trailing slash. A deployment base path in front is not part of the route. */
function isIsolationFreeRoute(path: string): boolean {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '');
  return ISOLATION_FREE_ROUTES.includes(clean);
}

/** True when going from one route to the other changes the headers the page needs, so the document must be loaded again. */
function needsFullLoad(fromPath: string, toPath: string): boolean {
  return isIsolationFreeRoute(fromPath) !== isIsolationFreeRoute(toPath);
}

/** Service worker: navigations to these routes must reach the network, because a cached index.html carries COEP. */
function isolationFreeNavigationDenylist(): RegExp[] {
  const names = ISOLATION_FREE_ROUTES.map((r) => r.slice(1)).join('|');
  return [new RegExp(`(?:^|/)(?:${names})/?$`)];
}

/**
 * nginx location regex for the same routes. `base` is the deployment prefix as nginx.conf renders it (`/` by default); a
 * reverse proxy may also strip the prefix, so a bare `/` is accepted too.
 */
function isolationFreeNginxPattern(base = '/'): string {
  const names = ISOLATION_FREE_ROUTES.map((r) => r.slice(1)).join('|');
  return `^(?:${base}|/)(?:${names})/?$`;
}

interface HeaderSetter {
  setHeader: (name: string, value: unknown) => unknown;
}

/** Dev server: makes `res` ignore the COOP/COEP headers the server config adds. Returns whether it did. */
function stripIsolationHeaders(res: HeaderSetter, path: string): boolean {
  if (!isIsolationFreeRoute(path)) {
    return false;
  }
  const original = res.setHeader.bind(res);
  res.setHeader = (name, value) => (/^cross-origin-(?:embedder|opener)-policy$/i.test(name) ? res : original(name, value));
  return true;
}

interface GuardRoute {
  path: string;
}

/**
 * vue-router guard: a move that changes the headers the page needs becomes a real page load. `start` is vue-router's
 * START_LOCATION (the first navigation is already a document load); `href` turns the target into a URL with the base path.
 * Returns false (cancel the in-app navigation) when it started the load.
 */
function isolationGuard(opts: { start: unknown; standalone: () => boolean; href: (to: GuardRoute) => string; assign: (url: string) => void }) {
  return (to: GuardRoute, from: GuardRoute): boolean | undefined => {
    // A downloaded page (file://) has no server headers at all.
    if (from === opts.start || opts.standalone() || !needsFullLoad(from.path, to.path)) {
      return undefined;
    }
    opts.assign(opts.href(to));
    return false;
  };
}
