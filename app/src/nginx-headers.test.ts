import { describe, expect, it } from 'vitest';
import nginxConf from '../nginx.conf?raw';
import packageJson from '../package.json';
import { isolationFreeNginxPattern } from './virki/isolation';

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

function isolationFreeLocation(conf: string) {
  const match = /location ~ (\S*\(\?:adblock-test\S*) \{([\s\S]*?)\n[ \t]*\}/.exec(conf);
  return match ? { pattern: match[1], body: match[2] } : undefined;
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
    // The sign-in form posts to this origin, then the browser follows its redirect to the Virki issuer: form-action covers
    // redirects too, so the issuer (a placeholder rendered from OIDC_ISSUER_ORIGIN) must be allowed.
    expect(policy.get('form-action')).toEqual(["'self'", '${OIDC_ISSUER_ORIGIN}']);
  });

  it('allows what the app needs: WASM, blob workers', () => {
    expect(policy.get('script-src')).toContain("'wasm-unsafe-eval'");
    expect(policy.get('worker-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
  });

  it('allows the optional Plausible API origin in connect-src on both portal routes', () => {
    expect(policy.get('connect-src')).toContain('${PLAUSIBLE_API_HOST}');
    expect(nginxConf.match(/\$\{PLAUSIBLE_API_HOST\}/g) ?? []).toHaveLength(2);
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
    ['cyberchef/default.conf', 'credentialless'],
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

// Issue #1: the CyberChef sub-app gets its own isolation headers and CSP, and its "Show on map"
// operation loads Leaflet from the sub-app itself instead of unpkg.
describe('CyberChef sub-app', () => {
  const dir = new URL('../../apps/cyberchef/', import.meta.url);
  const read = (file: string) => {
    const path = new URL(file, dir);
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined;
  };
  const hasTree = existsSync(new URL('Dockerfile', dir));

  it('serves its own nginx config with a locked-down Content-Security-Policy', () => {
    if (!hasTree) {
      return;
    }
    const conf = read('default.conf');
    expect(conf).toBeDefined();
    const csp = header(conf ?? '', 'Content-Security-Policy');
    expect(csp).toBeTruthy();
    const policy = directives(csp ?? '');
    expect(policy.get('default-src')).toEqual(["'self'"]);
    // CyberChef draws its loading animation (the Bombe SVG) with <object data="data:image/svg+xml,...">.
    expect(policy.get('object-src')).toEqual(['data:']);
    expect(policy.get('base-uri')).toEqual(["'self'"]);
    expect(policy.get('frame-ancestors')).toEqual(["'self'"]);
    for (const source of policy.get('script-src') ?? []) {
      expect(source === 'blob:' || /^'[a-z-]+'$/.test(source)).toBe(true);
    }
    // The only third-party host is the OpenStreetMap tile server used by "Show on map".
    const hosts = [...policy.values()].flat().filter((source) => source.includes('.'));
    expect(hosts).toEqual(['https://tile.openstreetmap.org']);
    expect(policy.get('img-src')).toContain('https://tile.openstreetmap.org');
    expect(csp).not.toMatch(/unpkg|jsdelivr|cdnjs/i);
  });

  it('installs that config in the image', () => {
    if (!hasTree) {
      return;
    }
    expect(read('Dockerfile')).toMatch(/^COPY\s.*default\.conf\s+\/etc\/nginx\/conf\.d\/default\.conf$/m);
  });

  it('bundles Leaflet and rewrites the unpkg URLs, failing the build if any remain', () => {
    if (!hasTree) {
      return;
    }
    const dockerfile = read('Dockerfile') ?? '';
    expect(dockerfile).toMatch(/leaflet@1\.9\.4/);
    expect(dockerfile).toMatch(/!\s+grep\s+-rq?\s+["']?unpkg\.com/);
  });
});

describe('sub-app wiring', () => {
  const root = new URL('../../', import.meta.url);
  const compose = new URL('docker-compose.yml', root);
  const services = existsSync(compose)
    ? [...readFileSync(compose, 'utf8').matchAll(/^ {2}([a-z0-9-]+):\n(?: {4}.*\n)*? {6}context: \.\/apps\/([a-z0-9-]+)$/gm)].map(
        (match) => [match[1], match[2]] as const,
      )
    : [];

  it('finds the sub-app services in docker-compose.yml', () => {
    if (!existsSync(compose)) {
      return;
    }
    expect(services.map(([name]) => name).sort()).toEqual(['bentopdf', 'cyberchef', 'omnitools', 'whisper']);
  });

  it.each(services)('%s is proxied by the portal under its own prefix', (name, dir) => {
    const appDir = new URL(`apps/${dir}/`, root);
    const conf = activeLines(readFileSync(new URL('nginx.conf', appDir), 'utf8')).join('\n');
    const inc = activeLines(readFileSync(new URL('proxy.inc', appDir), 'utf8')).join('\n');
    expect(conf).toContain(`include /etc/nginx/apps/${dir}/proxy.inc;`);
    expect(inc).toMatch(new RegExp(`http://${name}:8080;`));
    expect(inc).toMatch(/^proxy_pass \$\w+_upstream;$/m);
    expect(inc).toMatch(new RegExp(`^add_header X-Virki-Sub-App ${dir} always;$`, 'm'));
  });
});

// Issue #56: the adblock and connectivity tests send no-cors requests, which cross-origin isolation breaks. Their two
// routes (src/virki/isolation.ts) are served without COOP/COEP; every other route keeps both.
describe('portal nginx.conf: isolation-free routes', () => {
  const loc = isolationFreeLocation(nginxConf);

  it('has a location for exactly the routes in isolation.ts', () => {
    expect(loc).toBeDefined();
    expect(loc?.pattern).toBe(isolationFreeNginxPattern('${BASE_URL_REGEX}'));
  });

  it('sends no COOP or COEP there, and still serves the app shell with the same CSP as the rest', () => {
    const body = loc?.body ?? '';
    expect(body).not.toMatch(/Cross-Origin-(Opener|Embedder)-Policy/i);
    expect(body).toContain('rewrite ^ /index.html break;');
    expect(header(body, 'Content-Security-Policy')).toBe(header(nginxConf, 'Content-Security-Policy'));
  });

  it('keeps COOP and COEP for every other route', () => {
    expect(header(nginxConf, 'Cross-Origin-Opener-Policy')).toBe('same-origin');
    expect(header(nginxConf, 'Cross-Origin-Embedder-Policy')).toBe('require-corp');
  });
});

describe('portal nginx.conf: shared API routing', () => {
  it('resolves the API only when a request arrives and returns a JSON service error if it is absent', () => {
    const lines = activeLines(nginxConf);

    expect(lines).toContain('resolver 127.0.0.11 valid=30s ipv6=off;');
    expect(lines).toContain('set $api_upstream virki-api:3000;');
    expect(lines).toContain('proxy_pass http://$api_upstream;');
    expect(lines).toContain('error_page 502 503 504 =503 @api_unavailable;');
    expect(lines).toContain('default_type application/json;');
    expect(lines).toContain(
      `return 503 '{"error":{"code":"API_UNAVAILABLE","message":"Server tools are temporarily unavailable."}}';`,
    );
  });

  it("passes the API's own JSON errors through and maps only nginx's own failures to API_UNAVAILABLE", () => {
    // With proxy_intercept_errors on, the API's 504 TIMEOUT / 502 UPSTREAM_ERROR answers were replaced by
    // "Server tools are temporarily unavailable". Without it, error_page only covers errors nginx itself
    // generates (virki-api unreachable or not resolvable), which is exactly when API_UNAVAILABLE is true.
    // The block ends at a brace on its own line; `${BASE_URL_REGEX}` inside it also contains braces.
    const apiLocation = /location ~ \S*\/api\/ \{\n([\s\S]*?)\n\s*\}\n/.exec(nginxConf)?.[1];
    expect(apiLocation).toBeDefined();
    const apiLines = activeLines(apiLocation ?? '');

    expect(apiLines.filter((line) => line.startsWith('proxy_intercept_errors'))).not.toContain('proxy_intercept_errors on;');
    expect(apiLines).toContain('error_page 502 503 504 =503 @api_unavailable;');
  });

});

// Deploy blockers: the browser-hardening headers are on, HSTS is conditional, and the routes that set their own
// add_header (nginx does not inherit then) repeat them.
describe('portal nginx.conf: security headers', () => {
  const expected: [name: string, value: string][] = [
    ['X-Frame-Options', 'SAMEORIGIN'],
    ['X-Content-Type-Options', 'nosniff'],
    ['Referrer-Policy', 'strict-origin-when-cross-origin'],
    ['X-Permitted-Cross-Domain-Policies', 'none'],
    ['Cross-Origin-Resource-Policy', 'same-site'],
  ];
  const adblock = isolationFreeLocation(nginxConf)?.body ?? '';

  it.each(expected)('sends %s: %s on every portal response', (name, value) => {
    expect(header(nginxConf, name)).toBe(value);
  });

  it.each(expected)('repeats %s in the isolation-free route', (name, value) => {
    expect(header(adblock, name)).toBe(value);
  });

  it('sends HSTS only through the trusted-proxy map, never as a fixed value', () => {
    expect(header(nginxConf, 'Strict-Transport-Security')).toBe('$hsts_header');
    expect(header(adblock, 'Strict-Transport-Security')).toBe('$hsts_header');
    expect(nginxConf).toMatch(/map "\$from_trusted_proxy:\$http_x_forwarded_proto" \$hsts_header \{[^}]*"1:https"/);
  });

  it('gives sub-app proxies the HSTS header through the shared include', () => {
    const appsDir = new URL('../../apps/', import.meta.url);
    if (!existsSync(appsDir)) {
      return;
    }
    const common = readFileSync(new URL('_common/security-headers.inc', appsDir), 'utf8');
    expect(header(common, 'Strict-Transport-Security')).toBe('$hsts_header');
    const proxyIncs = readdirSync(appsDir)
      .map((name) => new URL(`${name}/proxy.inc`, appsDir))
      .filter((inc) => existsSync(inc));
    expect(proxyIncs.length).toBeGreaterThan(0);
    for (const inc of proxyIncs) {
      expect(activeLines(readFileSync(inc, 'utf8'))).toContain('include /etc/nginx/apps/_common/security-headers.inc;');
    }
  });
});
