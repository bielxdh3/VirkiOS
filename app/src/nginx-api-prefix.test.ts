import { describe, expect, it } from 'vitest';
import nginxConf from '../nginx.conf?raw';

const activeLines = (conf: string) =>
  conf
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));

describe('portal nginx.conf: prefixed shared API routing', () => {
  it('proxies both the root API path and the path under the runtime app prefix', () => {
    const lines = activeLines(nginxConf);

    expect(lines).toContain('location ~ ^(?:${BASE_URL_NO_SLASH_REGEX})?/api/ {');
    expect(lines).toContain('rewrite ^${BASE_URL_REGEX}api/(.*)$ /api/$1 break;');
    expect(lines).toContain('proxy_pass http://$api_upstream;');
  });
});
