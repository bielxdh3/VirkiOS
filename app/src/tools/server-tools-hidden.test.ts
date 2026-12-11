import { describe, expect, it } from 'vitest';
import filterRaw from '../../public/tools-filter.json?raw';
import { tools } from './index';

// Keep tools outside issue #56 and ExplainShell hidden until they are available.
const hiddenToolPaths = [
  // left out of issue #56
  '/html-to-pdf',
  '/docker-image-downloader',
  // ExplainShell returned HTTP 403 and remains hidden pending browser QA.
  '/explainshell',
];

const filter = JSON.parse(filterRaw) as {
  excludeToolsFilterRegex?: string;
};
const excluded = filter.excludeToolsFilterRegex ? new RegExp(filter.excludeToolsFilterRegex, 'i') : null;

describe('server and unavailable external tools are hidden by default', () => {
  it('lists 3 distinct tools', () => {
    expect(new Set(hiddenToolPaths).size).toBe(3);
  });

  it.each(hiddenToolPaths)('%s exists and is excluded by public/tools-filter.json', (path) => {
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
    expect(hidden.sort()).toEqual([...hiddenToolPaths].sort());
  });
});

const issue56ServerToolPaths = [
  '/ping',
  '/https-tester',
  '/tcp-udp-port-tester',
  '/url-redirection-checker',
  '/short-urls-expander',
  '/multi-link-downloader',
];

describe('issue 56 server tools are visible', () => {
  it.each(issue56ServerToolPaths)('%s exists and is not excluded', (path) => {
    expect(tools.some((tool) => tool.path === path)).toBe(true);
    expect(excluded?.test(path)).toBe(false);
  });
});

// Issue #56: remove browser-only public lookups from the exclusion regex. ExplainShell stays
// hidden until its 403 response and behavior in a COEP browser can be checked by browser QA.
const issue56ToolPaths = [
  '/font-compare',
  '/api-tester',
  '/gitignore-generator',
  '/websocket-tester',
  '/currency-converter',
  '/explainshell',
  '/online-wiktionary',
];
const issue56VisibleToolPaths = issue56ToolPaths.filter((path) => path !== '/explainshell');

describe('issue 56 miscellaneous tools have the intended portal visibility', () => {
  it.each(issue56VisibleToolPaths)('%s exists and is visible', (path) => {
    expect(tools.some((tool) => tool.path === path)).toBe(true);
    expect(excluded?.test(path)).toBe(false);
  });

  it('/explainshell exists and remains hidden pending COEP browser validation', () => {
    expect(tools.some((tool) => tool.path === '/explainshell')).toBe(true);
    expect(excluded?.test('/explainshell')).toBe(true);
  });
});

// Issue #56: open to everyone, no sign-in. These call a public API straight from the browser.
const openLookupPaths = [
  '/dns-propagation-tester', '/dns-tester', '/dns-resolver', '/dns-query', '/dns-queries', '/dnsbl-checker', '/ip-geo-location', '/my-ip',
  '/rdap-whois', '/ipapi-is-lookup', '/asn-history', '/censorship-check',
  '/globalping-ping', '/globalping-mtr', '/rule-test', '/adblock-test', '/speed-test', '/webrtc-leak-test', '/dns-leak-test', '/connectivity-test',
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
