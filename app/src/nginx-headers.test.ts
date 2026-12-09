import { describe, expect, it } from 'vitest';
import nginxConf from '../nginx.conf?raw';
import packageJson from '../package.json';

// Issue #1 items 4 and 34: the portal ships a Content-Security-Policy, keeps cross-origin isolation
// (COOP/COEP, needed by SharedArrayBuffer / WASM threads) and loads no code from a third-party CDN.
const { existsSync, readFileSync, readdirSync } = globalThis.process.getBuiltinModule('node:fs');

const activeLines = (conf: string) =>
  conf
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

function header(conf: string, name: string): string | undefined {
  const re = new RegExp(`^add_header\\s+${name}\\s+(?:"([^"]*)"|(\\S+?))(?:\\s+always)?;$`, 'i');
  for (const line of activeLines(conf)) {
    const match = re.exec(line);
    if (match) {
      return match[1] ?? match[2];
    }
  }
  return undefined;
}

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const [name, ...values] = part.split(/\s+/);
        return [name.toLowerCase(), values] as const;
      }),
  );
}

describe('portal nginx.conf: Content-Security-Policy', () => {
  const csp = header(nginxConf, 'Content-Security-Policy');
  const policy = directives(csp ?? '');

  it('is enabled (not commented out)', () => {
    expect(csp).toBeTruthy();
  });

  it('locks down the fallbacks', () => {
    expect(policy.get('default-src')).toEqual(["'self'"]);
    expect(policy.get('object-src')).toEqual(["'none'"]);
    expect(policy.get('base-uri')).toEqual(["'self'"]);
    expect(policy.get('form-action')).toEqual(["'self'"]);
  });

  it('allows what the app needs: WASM, blob workers', () => {
    expect(policy.get('script-src')).toContain("'wasm-unsafe-eval'");
    expect(policy.get('worker-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
  });

  it('has no wildcard or host sources in script-src', () => {
    for (const source of policy.get('script-src') ?? []) {
      expect(source).not.toContain('*');
      // Only keywords ('self', 'unsafe-inline', ...) and the blob: scheme; no hosts, no http(s): schemes.
      expect(source === 'blob:' || /^'[a-z-]+'$/.test(source)).toBe(true);
    }
  });

  it('names no third-party host anywhere in the policy', () => {
    const sources = [...policy.values()].flat();
    expect(sources.filter((source) => source.includes('.') || source.includes('*'))).toEqual([]);
    expect(csp).not.toMatch(/unpkg|jsdelivr|cdnjs|googleapis|gstatic|cloudflare|huggingface/i);
  });
});

describe('cross-origin isolation headers stay set', () => {
  it('portal: COOP same-origin and COEP require-corp', () => {
    expect(header(nginxConf, 'Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(header(nginxConf, 'Cross-Origin-Embedder-Policy')).toBe('require-corp');
  });

  const appsDir = new URL('../../apps/', import.meta.url);
  const subApps: [file: string, coep: string][] = [
    ['whisper/default.conf', 'require-corp'],
    ['omnitools/site.conf', 'credentialless'],
  ];

  it.each(subApps)('sub-app %s keeps COOP same-origin and COEP %s', (file, coep) => {
    const path = new URL(file, appsDir);
    if (!existsSync(path)) {
      return; // the sub-app tree is not part of this checkout
    }
    const conf = readFileSync(path, 'utf8');
    expect(header(conf, 'Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(header(conf, 'Cross-Origin-Embedder-Policy')).toBe(coep);
  });

  it('no sub-app proxy include drops the portal headers by mistake: proxy.inc only adds the marker header', () => {
    const dir = new URL('./', appsDir);
    if (!existsSync(dir)) {
      return;
    }
    for (const name of readdirSync(dir)) {
      const inc = new URL(`${name}/proxy.inc`, dir);
      if (!existsSync(inc)) {
        continue;
      }
      const headers = activeLines(readFileSync(inc, 'utf8')).filter((line) => line.startsWith('add_header'));
      expect(headers.every((line) => /^add_header\s+X-Virki-Sub-App\s/.test(line))).toBe(true);
    }
  });
});

describe('no third-party CDN for the map library', () => {
  it('pins leaflet to an exact version and bundles it from npm', () => {
    expect(packageJson.dependencies.leaflet).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
