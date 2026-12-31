import { describe, expect, it } from 'vitest';
import {
  HTACCESS_DURATION_MULTIPLIERS,
  formatHtaccessExtensions,
  generateHtaccess,
  getHtaccessValidationErrors,
  type HtaccessFormData,
} from './htaccess-generator.service';

function formData(overrides: Partial<HtaccessFormData> = {}): HtaccessFormData {
  return {
    domainName: '',
    redirects: [],
    cacheExtensions: '',
    cacheDuration: 60,
    cacheDurationMultiple: HTACCESS_DURATION_MULTIPLIERS.minutes,
    cacheType: 'public',
    mustRevalidate: false,
    protectedFile: '',
    htpasswdPath: '',
    referrer: '',
    hotlinkExtensions: '',
    nohotlinkImageHref: '',
    errorPages: [],
    ipRules: [],
    blockBots: false,
    defaultPage: '',
    preventDirectoryListing: false,
    preventViewingHtaccess: true,
    ...overrides,
  };
}

describe('htaccess generator', () => {
  it('starts with the .htaccess protection block and can omit it', () => {
    expect(generateHtaccess(formData())).toBe(
      ['<Files .htaccess>', 'order allow,deny', 'deny from all', '</Files>', '', ''].join('\n'),
    );
    expect(generateHtaccess(formData({ preventViewingHtaccess: false }))).toBe('');
  });

  it('generates every configured section with normalized extensions and a single RewriteEngine', () => {
    const output = generateHtaccess(formData({
      domainName: '  example.test  ',
      redirects: [
        { key: '/old', value: '/new' },
        { key: '/incomplete', value: '' },
      ],
      cacheExtensions: ' .css, js , , .png ',
      cacheDuration: 2,
      cacheDurationMultiple: HTACCESS_DURATION_MULTIPLIERS.weeks,
      cacheType: 'private',
      mustRevalidate: true,
      protectedFile: 'private.txt',
      htpasswdPath: '/home/example/.htpasswd',
      referrer: 'bad.example',
      hotlinkExtensions: '.jpg, png , jpeg',
      nohotlinkImageHref: '/no-hotlink.png',
      errorPages: [
        { key: '404', value: '/404.html' },
        { key: '500', value: '/500.html' },
      ],
      ipRules: [
        { key: 'Allow', value: '192.0.2.10' },
        { key: 'Block', value: '198.51.100.7' },
        { key: 'Block', value: '' },
      ],
      blockBots: true,
      defaultPage: 'index.html',
      preventDirectoryListing: true,
    }));

    const lines = output.split('\n');
    const botStart = lines.indexOf('# Block bad bots');
    const botRule = lines.indexOf('RewriteRule ^.* - [F,L]', botStart);
    expect(botStart).toBeGreaterThan(0);
    expect(botRule).toBeGreaterThan(botStart);
    expect(lines.slice(botStart, botRule + 1)).toHaveLength(78);
    expect(lines[botStart + 1]).toBe('RewriteCond %{HTTP_USER_AGENT} ^BlackWidow [OR]');
    expect(lines[botRule - 1]).toBe('RewriteCond %{HTTP_USER_AGENT} ^Zeus');
    expect(lines.filter(line => line === 'RewriteEngine On')).toEqual(['RewriteEngine On']);
    expect(output).not.toContain('//Block bad bots');

    expect(lines.slice(0, botStart).join('\n')).toBe(
      [
        'Options +FollowSymLinks',
        'RewriteEngine On',
        'RewriteCond %{HTTP_HOST} ^example.test[nc]',
        'RewriteRule ^(.*)$ https://www.example.test/$1 [R=301,nc]',
        '',
        'Redirect 301 /old /new',
        '<FilesMatch "\\.(css|js|png)$">',
        'Header set Cache-Control "private, proxy-revalidate, max-age=1209600"',
        '</FilesMatch>',
        '',
        '<Files "private.txt">',
        'AuthType Basic',
        'AuthName "Restricted"',
        'AuthUserFile /home/example/.htpasswd',
        'Require valid-user',
        '</Files>',
        '',
        'RewriteCond %{HTTP_REFERER} !^$',
        'RewriteCond %{HTTP_REFERER} !^https?://(www\\.)?bad.example/.*$ [NC]',
        'RewriteRule \\.(jpg|png|jpeg)$ /no-hotlink.png [R=302,L]',
        '',
        'ErrorDocument 404 /404.html',
        'ErrorDocument 500 /500.html',
        'Allow from 192.0.2.10',
        'Deny from 198.51.100.7',
      ].join('\n'),
    );

    expect(lines.slice(botRule + 1).join('\n')).toBe(
      [
        '',
        'DirectoryIndex index.html',
        '',
        'Options All -Indexes',
        '',
        '<Files .htaccess>',
        'order allow,deny',
        'deny from all',
        '</Files>',
        '',
        '',
      ].join('\n'),
    );
  });

  it('uses the right multiplier for every cache duration unit and cache type', () => {
    const expectedMaxAges: Record<keyof typeof HTACCESS_DURATION_MULTIPLIERS, string> = {
      seconds: '1',
      minutes: '60',
      hours: '3600',
      days: '86400',
      weeks: '604800',
      months: '2678400',
    };

    for (const [unit, multiple] of Object.entries(HTACCESS_DURATION_MULTIPLIERS)) {
      const output = generateHtaccess(formData({
        cacheExtensions: '.css',
        cacheDuration: 1,
        cacheDurationMultiple: multiple,
        preventViewingHtaccess: false,
      }));
      expect(output).toContain(`Header set Cache-Control "public, max-age=${expectedMaxAges[unit as keyof typeof HTACCESS_DURATION_MULTIPLIERS]}"`);
    }

    expect(generateHtaccess(formData({
      cacheExtensions: '.css',
      cacheDuration: 3,
      cacheType: 'private',
      mustRevalidate: true,
      preventViewingHtaccess: false,
    }))).toContain('Header set Cache-Control "private, proxy-revalidate, max-age=10800"');
  });

  it('omits the hotlink rule until all three inputs are complete and enables rewriting for it', () => {
    const complete = formData({
      referrer: 'bad.example',
      hotlinkExtensions: '.png',
      nohotlinkImageHref: '/image.png',
      preventViewingHtaccess: false,
    });
    const output = generateHtaccess(complete);
    expect(output).toBe(
      [
        'RewriteEngine On',
        'RewriteCond %{HTTP_REFERER} !^$',
        'RewriteCond %{HTTP_REFERER} !^https?://(www\\.)?bad.example/.*$ [NC]',
        'RewriteRule \\.(png)$ /image.png [R=302,L]',
        '',
        '',
      ].join('\n'),
    );

    for (const missing of ['referrer', 'hotlinkExtensions', 'nohotlinkImageHref'] as const) {
      const incomplete = { ...complete, [missing]: '' };
      expect(generateHtaccess(incomplete)).toBe('');
    }
  });

  it('normalizes extension lists and ignores empty entries', () => {
    expect(formatHtaccessExtensions(' .CSS, js , , .png ')).toBe('CSS|js|png');
    expect(formatHtaccessExtensions(' , . , , ')).toBe('');
  });

  it('validates domain names and positive cache durations only when they affect output', () => {
    expect(getHtaccessValidationErrors(formData())).toEqual([]);
    expect(getHtaccessValidationErrors(formData({ domainName: ' example.test ' }))).toEqual([]);
    expect(getHtaccessValidationErrors(formData({ domainName: 'sub.example.test' }))).toEqual([]);
    expect(getHtaccessValidationErrors(formData({ domainName: 'localhost' }))).toEqual([]);

    for (const domainName of ['https://example.test', 'www.example.test', 'example.test/path', 'bad domain']) {
      expect(getHtaccessValidationErrors(formData({ domainName }))).toEqual(['invalid-domain-name']);
    }

    expect(getHtaccessValidationErrors(formData({ cacheDuration: null }))).toEqual([]);
    expect(getHtaccessValidationErrors(formData({ cacheExtensions: '.css', cacheDuration: null }))).toEqual([
      'invalid-cache-duration',
    ]);
    expect(getHtaccessValidationErrors(formData({ cacheExtensions: '.css', cacheDuration: 0 }))).toEqual([
      'invalid-cache-duration',
    ]);
    expect(getHtaccessValidationErrors(formData({ cacheExtensions: '.css', cacheDuration: -5 }))).toEqual([
      'invalid-cache-duration',
    ]);
    expect(getHtaccessValidationErrors(formData({ cacheExtensions: '.css', cacheDuration: 1 }))).toEqual([]);
    expect(getHtaccessValidationErrors(formData({
      domainName: 'https://example.test',
      cacheExtensions: ',,',
      cacheDuration: 0,
    }))).toEqual(['invalid-domain-name']);
  });
});