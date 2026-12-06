// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import { tools } from '@/tools';
import { classify } from '../taxonomy';
import { OMNI_MIGRATED, migratePath } from './migrated';

// vite.config.ts swaps `fs` for an empty module (and polyfills other node: imports) for the browser build;
// getBuiltinModule asks the running Node instead.
const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
// apps/ sits next to app/ in the repository, and at /apps in the dev container.
const omniFile = (name: string) => readFileSync(`${__dirname}/../../../../apps/omnitools/${name}`, 'utf8');

const paths = () => tools.map((tool) => tool.path);

describe('migratePath', () => {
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
    expect(Object.keys(OMNI_MIGRATED).filter((old) => paths().includes(old))).toEqual([]);
  });

  it('keeps the image editor, which stays in /omni/', () => {
    expect(paths()).toContain('/omni/image-generic/editor');
  });
});

describe('old links', () => {
  it('redirects.conf has exactly one location per migrated path', () => {
    const lines = omniFile('redirects.conf').split('\n').filter((line) => line.startsWith('location ='));
    const expected = Object.entries(OMNI_MIGRATED).map(([from, to]) => `location = ${from} { return 301 ${to}; }`);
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
