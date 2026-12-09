import { describe, expect, it } from 'vitest';
import filterRaw from '../../public/tools-filter.json?raw';
import { tools } from './index';

// Issue #1, item 26: the 22 it-tools tools that need a companion server or a third-party API
// (docs/inventario/it-tools.md, "server" and "external API") must not be visible in a default
// deployment. The shipped public/tools-filter.json hides them; the code stays in the repo.
const serverOrApiToolPaths = [
  // server (8)
  '/html-to-pdf',
  '/dns-propagation-tester',
  '/dns-tester',
  '/https-tester',
  '/docker-image-downloader',
  '/ping',
  '/tcp-udp-port-tester',
  '/url-redirection-checker',
  // external API (14; json-prettify and yaml-prettify stay visible)
  '/short-urls-expander',
  '/font-compare',
  '/api-tester',
  '/gitignore-generator',
  '/dns-query',
  '/dns-queries',
  '/dnsbl-checker',
  '/ip-geo-location',
  '/multi-link-downloader',
  '/my-ip',
  '/websocket-tester',
  '/currency-converter',
  '/explainshell',
  '/online-wiktionary',
];

const filter = JSON.parse(filterRaw) as {
  excludeToolsFilterRegex?: string;
};
const excluded = filter.excludeToolsFilterRegex ? new RegExp(filter.excludeToolsFilterRegex, 'i') : null;

describe('server and external API tools are hidden by default', () => {
  it('lists 22 distinct tools', () => {
    expect(new Set(serverOrApiToolPaths).size).toBe(22);
  });

  it.each(serverOrApiToolPaths)('%s exists and is excluded by public/tools-filter.json', (path) => {
    expect(tools.some((tool) => tool.path === path)).toBe(true);
    expect(excluded?.test(path)).toBe(true);
  });

  it('keeps json-prettify and yaml-prettify visible (their network use is an optional schema catalog)', () => {
    expect(tools.some((tool) => tool.path === '/json-prettify')).toBe(true);
    expect(tools.some((tool) => tool.path === '/yaml-prettify')).toBe(true);
    expect(excluded?.test('/json-prettify')).toBe(false);
    expect(excluded?.test('/yaml-prettify')).toBe(false);
  });

  it('hides nothing else', () => {
    const hidden = tools.map((tool) => tool.path).filter((path) => excluded?.test(path));
    expect(hidden.sort()).toEqual([...serverOrApiToolPaths].sort());
  });
});
