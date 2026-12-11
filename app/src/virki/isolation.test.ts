import { describe, expect, it, vi } from 'vitest';
import {
  ISOLATION_FREE_ROUTES, isIsolationFreeRoute, isolationGuard, isolationFreeNavigationDenylist, isolationFreeNginxPattern, needsFullLoad, stripIsolationHeaders,
} from './isolation';

describe('isIsolationFreeRoute', () => {
  it.each(['/adblock-test', '/adblock-test/', '/connectivity-test', '/connectivity-test?x=1', '/adblock-test#a'])('%s is open', (p) => expect(isIsolationFreeRoute(p)).toBe(true));
  it.each(['/', '/video-trim', '/adblock-test-2', '/x/adblock-test', '/speed-test', ''])('%s keeps isolation', (p) => expect(isIsolationFreeRoute(p)).toBe(false));
});

describe('needsFullLoad', () => {
  it('reloads when entering an open route from an isolated one', () => {
    expect(needsFullLoad('/', '/adblock-test')).toBe(true);
    expect(needsFullLoad('/c/rede', '/connectivity-test')).toBe(true);
  });
  it('reloads when leaving an open route, so isolation comes back (ffmpeg, LibreOffice)', () => {
    expect(needsFullLoad('/adblock-test', '/video-trim')).toBe(true);
    expect(needsFullLoad('/connectivity-test/', '/')).toBe(true);
  });
  it('does not reload between the two open routes: the document is already right', () => {
    expect(needsFullLoad('/adblock-test', '/connectivity-test')).toBe(false);
  });
  it('does not reload between isolated routes or inside one route', () => {
    expect(needsFullLoad('/', '/video-trim')).toBe(false);
    expect(needsFullLoad('/adblock-test', '/adblock-test')).toBe(false);
  });
});

describe('service worker denylist', () => {
  const deny = isolationFreeNavigationDenylist();
  const blocked = (path: string) => deny.some((re) => re.test(path));
  it('sends the open routes to the network, with or without a base path', () => {
    expect(blocked('/adblock-test')).toBe(true);
    expect(blocked('/it-tools/connectivity-test/')).toBe(true);
  });
  it('leaves every other navigation to the cached shell', () => {
    expect(blocked('/')).toBe(false);
    expect(blocked('/speed-test')).toBe(false);
    expect(blocked('/adblock-test-2')).toBe(false);
  });
});

describe('nginx pattern', () => {
  const re = (base?: string) => new RegExp(isolationFreeNginxPattern(base));
  it('matches the routes at the root and under a base path, and the same without the prefix', () => {
    expect(re().test('/adblock-test')).toBe(true);
    expect(re('/it-tools/').test('/it-tools/connectivity-test/')).toBe(true);
    expect(re('/it-tools/').test('/connectivity-test')).toBe(true);
  });
  it('matches nothing else', () => {
    expect(re().test('/')).toBe(false);
    expect(re().test('/speed-test')).toBe(false);
    expect(re().test('/adblock-test/x')).toBe(false);
    expect(re().test('/assets/adblock-test')).toBe(false);
  });
  it('covers exactly the declared routes', () => expect(ISOLATION_FREE_ROUTES).toEqual(['/adblock-test', '/connectivity-test']));
});

describe('stripIsolationHeaders (dev server)', () => {
  const make = () => {
    const set = vi.fn<(name: string, value: unknown) => unknown>();
    return { res: { setHeader: (name: string, value: unknown) => set(name, value) }, set };
  };
  it('drops COOP and COEP on an open route and keeps other headers', () => {
    const { res, set } = make();
    expect(stripIsolationHeaders(res, '/adblock-test')).toBe(true);
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    res.setHeader('cross-origin-opener-policy', 'same-origin');
    res.setHeader('Content-Type', 'text/html');
    expect(set.mock.calls).toEqual([['Content-Type', 'text/html']]);
  });
  it('leaves every other route isolated', () => {
    const { res, set } = make();
    expect(stripIsolationHeaders(res, '/video-trim')).toBe(false);
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
    expect(set).toHaveBeenCalledWith('Cross-Origin-Embedder-Policy', 'require-corp');
  });
});

describe('isolationGuard', () => {
  const START = { path: '/' };
  const make = (standalone = false) => {
    const assign = vi.fn<(url: string) => void>();
    const guard = isolationGuard({ start: START, standalone: () => standalone, href: (to) => `/base${to.path}`, assign });
    return { guard, assign };
  };

  it('loads the page again when entering an open route from the menu or search', () => {
    const { guard, assign } = make();
    expect(guard({ path: '/adblock-test' }, { path: '/' })).toBe(false);
    expect(assign).toHaveBeenCalledWith('/base/adblock-test');
  });

  it('loads the page again when leaving an open route, so ffmpeg and LibreOffice get isolation back', () => {
    const { guard, assign } = make();
    expect(guard({ path: '/video-trim' }, { path: '/connectivity-test' })).toBe(false);
    expect(assign).toHaveBeenCalledWith('/base/video-trim');
  });

  it('lets the very first navigation through: it already is a document load', () => {
    const { guard, assign } = make();
    expect(guard({ path: '/adblock-test' }, START)).toBeUndefined();
    expect(assign).not.toHaveBeenCalled();
  });

  it('does nothing between isolated routes or in a downloaded page', () => {
    expect(make().guard({ path: '/video-trim' }, { path: '/' })).toBeUndefined();
    const standalone = make(true);
    expect(standalone.guard({ path: '/adblock-test' }, { path: '/' })).toBeUndefined();
    expect(standalone.assign).not.toHaveBeenCalled();
  });
});
