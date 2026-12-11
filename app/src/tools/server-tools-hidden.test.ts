import { describe, expect, it } from 'vitest';
import filterRaw from '../../public/tools-filter.json?raw';
import { tools } from './index';

// Issue #1, item 26: the 22 it-tools tools that need a companion server or a third-party API
// (docs/inventario/it-tools.md, "server" and "external API") must not be visible in a default
// deployment. The shipped public/tools-filter.json hides them; the code stays in the repo.
// Issue #56: the browser-only lookups (DNS over HTTPS, ipinfo, ipify and the like) are open again and no longer listed.
const serverOrApiToolPaths = [
  // server (8)
  '/html-to-pdf',
  '/https-tester',
  '/docker-image-downloader',
  '/ping',
  '/tcp-udp-port-tester',
  '/url-redirection-checker',
  // external API (9 left; json-prettify and yaml-prettify stay visible)
  '/short-urls-expander',
  '/font-compare',
  '/api-tester',
  '/gitignore-generator',
  '/multi-link-downloader',
  '/websocket-tester',
  '/currency-converter',
  '/explainshell',
  '/online-wiktionary',
  // Issue #56: need `no-cors` requests, which the portal's COEP require-corp breaks (see _net-utils/net.ts isIsolated).
  '/adblock-test',
  '/connectivity-test',
];

const filter = JSON.parse(filterRaw) as {
  excludeToolsFilterRegex?: string;
};
const excluded = filter.excludeToolsFilterRegex ? new RegExp(filter.excludeToolsFilterRegex, 'i') : null;

describe('server and external API tools are hidden by default', () => {
  it('lists 17 distinct tools', () => {
    expect(new Set(serverOrApiToolPaths).size).toBe(17);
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

// Issue #56: open to everyone, no sign-in. These call a public API straight from the browser.
const openLookupPaths = [
  '/dns-propagation-tester', '/dns-tester', '/dns-resolver', '/dns-query', '/dns-queries', '/dnsbl-checker', '/ip-geo-location', '/my-ip',
  '/rdap-whois', '/ipapi-is-lookup', '/asn-history', '/censorship-check',
  '/globalping-ping', '/globalping-mtr', '/rule-test', '/speed-test', '/webrtc-leak-test', '/dns-leak-test',
];

describe('issue 56 lookups are open', () => {
  it.each(openLookupPaths)('%s exists and is not excluded', (path) => {
    expect(tools.some((tool) => tool.path === path)).toBe(true);
    expect(excluded?.test(path)).toBe(false);
  });

  it.each(openLookupPaths)('%s tells the visitor that a third party is called', (path) => {
    const tool = tools.find((t) => t.path === path)!;
    expect(tool.externAccessDescription).toBeTruthy();
  });
});
