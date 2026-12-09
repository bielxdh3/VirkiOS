// @vitest-environment jsdom
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import omniMenu from '@/external-tools/omnitools.json';
import router from '@/router';
import { tools } from '@/tools';
import { useToolStore } from '@/tools/tools.store';
import { findMissingI18n, vkToolConfigs } from '../kit/define-vk-tool';
import { useRecentTools } from '../recent.store';
import { classify } from '../taxonomy';
import { OMNI_MIGRATED, migratePath } from './migrated';

// vite.config.ts swaps `fs` for an empty module (and polyfills other node: imports) for the browser build;
// getBuiltinModule asks the running Node instead.
const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
// apps/ sits next to app/ in the repository, and at /apps in the dev container.
const omniFile = (name: string) => readFileSync(`${__dirname}/../../../../apps/omnitools/${name}`, 'utf8');

const REVERSE = '/omni/string/reverse';
const paths = () => tools.map((tool) => tool.path);

beforeEach(() => {
  localStorage.clear();
  setActivePinia(createPinia());
});

describe('migratePath', () => {
  it('maps an old omni path to the new tool', () => {
    expect(migratePath(REVERSE)).toBe('/reverse-text');
  });

  it('leaves other paths alone', () => {
    expect(migratePath('/json-prettify')).toBe('/json-prettify');
    expect(migratePath('/omni/image-generic/editor')).toBe('/omni/image-generic/editor');
    expect(migratePath('constructor')).toBe('constructor');
  });

  it('only points to a registered tool (or to /csv-to-data)', () => {
    const missing = Object.values(OMNI_MIGRATED).filter((to) => to !== '/csv-to-data' && !paths().includes(to));
    expect(missing).toEqual([]);
  });
});

describe('tool registry', () => {
  it('no longer lists the migrated sub-app entries', () => {
    expect(paths()).not.toContain(REVERSE);
    expect(Object.keys(OMNI_MIGRATED).filter((old) => paths().includes(old))).toEqual([]);
  });

  it('only migrates paths that are real OmniTools menu entries', () => {
    const menu = omniMenu.tools.map((tool) => tool.path);
    expect(Object.keys(OMNI_MIGRATED).filter((old) => !menu.includes(old))).toEqual([]);
  });

  it('keeps the image editor, which stays in /omni/', () => {
    expect(paths()).toContain('/omni/image-generic/editor');
  });
});

describe('old links', () => {
  it('inside the app, the old address lands on the new tool', async () => {
    await router.push(`${REVERSE}?a=1`);
    expect(router.currentRoute.value.fullPath).toBe('/reverse-text?a=1');
  }, 60_000); // landing on the tool lazy-loads its screen, slow on a cold Vite cache

  it('redirects.conf has one location per migrated path, with and without a trailing slash', () => {
    const lines = omniFile('redirects.conf')
      .split('\n')
      .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'));
    // `^~ /omni/` beats regex locations, so each trailing-slash form needs its own exact location.
    const expected = Object.entries(OMNI_MIGRATED).flatMap(([from, to]) => [from, `${from}/`].map((path) => `location = ${path} { return 301 ${to}; }`));
    expect(new Set(lines)).toEqual(new Set(expected));
    expect(lines).toHaveLength(expected.length);
  });

  it('nginx.conf includes redirects.conf above the /omni/ proxy', () => {
    const conf = omniFile('nginx.conf');
    const include = conf.indexOf('include /etc/nginx/apps/omnitools/redirects.conf;');
    expect(include).toBeGreaterThan(-1);
    expect(include).toBeLessThan(conf.indexOf('location ^~ /omni/'));
  });
});

describe('saved favorites', () => {
  const saved = (list: string[]) => {
    localStorage.setItem('favoriteToolsName', JSON.stringify(list));
    return useToolStore();
  };
  const reverse = () => tools.find((tool) => tool.path === '/reverse-text')!;

  it('a favorite saved as the old path shows up as the new tool', () => {
    expect(saved([REVERSE]).favoriteTools.map((tool) => tool.path)).toEqual(['/reverse-text']);
  });

  it('the new tool shows as favorited', () => {
    expect(saved([REVERSE]).isToolFavorite({ tool: reverse() })).toBe(true);
  });

  it('removing it forgets the old path too', () => {
    const store = saved([REVERSE, '/json-prettify']);
    store.removeToolFromFavorites({ tool: reverse() });
    expect(store.favoriteToolsName).toEqual(['/json-prettify']);
  });

  it('old and new path together list the tool once', () => {
    expect(saved([REVERSE, '/reverse-text']).favoriteTools.map((tool) => tool.path)).toEqual(['/reverse-text']);
  });
});

describe('saved recents', () => {
  it('a recent saved as the old path becomes the new one on load, without repeating', () => {
    localStorage.setItem('virkiRecentTools', JSON.stringify([REVERSE, '/json-prettify', '/reverse-text']));
    expect(useRecentTools().recentPaths).toEqual(['/reverse-text', '/json-prettify']);
  });
});

describe('categories', () => {
  it('audio and video tools go to the media category', () => {
    expect(classify({ path: '/audio-speed', category: 'Audio' })).toEqual({ category: 'midia', subcategory: 'Áudio' });
    expect(classify({ path: '/video-flip', category: 'Video' })).toEqual({ category: 'midia', subcategory: 'Vídeo' });
  });

  it('the two new categories have a name in pt and en', () => {
    for (const messages of [pt, en] as unknown as { tools: { categories: Record<string, unknown> } }[]) {
      expect(messages.tools.categories.audio).toBeTruthy();
      expect(messages.tools.categories.video).toBeTruthy();
    }
  });
});

describe('texts of the tools that came from OmniTools', () => {
  it('has every text in pt and en', () => {
    const configs = vkToolConfigs();
    expect(configs.map((config) => config.id)).toContain('reverse-text');
    const missing = configs.flatMap((config) => [
      ...findMissingI18n(config, pt).map((key) => `pt: ${key}`),
      ...findMissingI18n(config, en).map((key) => `en: ${key}`),
    ]);
    expect(missing).toEqual([]);
  });
});
