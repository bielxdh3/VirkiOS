import { describe, expect, it } from 'vitest';
import { formatNginxConfig, isValidNginxConfig } from './nginx-formatter.service';

describe('nginx-formatter.service', () => {
  it('validates balanced blocks while ignoring braces in quotes and comments', () => {
    expect(isValidNginxConfig('')).toBe(true);
    expect(isValidNginxConfig('server {\nlocation / {\n}\n}')).toBe(true);
    expect(isValidNginxConfig('server {\nreturn 200 "{ok}";\n}')).toBe(true);
    expect(isValidNginxConfig("server {\nreturn 200 '{ok}';\n}")).toBe(true);
    expect(isValidNginxConfig('server {\n# } not a brace\n}')).toBe(true);
    expect(isValidNginxConfig('server {\nreturn 200 "\\"{";\n}')).toBe(true);
    expect(isValidNginxConfig('server {\nlocation /a#b {\n}\n}')).toBe(true);

    expect(isValidNginxConfig('server {\nlisten 80;')).toBe(false);
    expect(isValidNginxConfig('server {\n}\n}')).toBe(false);
    expect(isValidNginxConfig('server {\nreturn 200 "unterminated;\n}')).toBe(false);
  });

  it('formats directives with alignment and returns an empty string for invalid configs', () => {
    expect(formatNginxConfig('server {\nlisten 80;\nroot /srv;\nlocation / {\nproxy_pass http://api:8080;\n}\n}')).toBe(
      [
        'server {',
        '    listen          80;',
        '    root            /srv;',
        '    location / {',
        '        proxy_pass  http://api:8080;',
        '    }',
        '}',
      ].join('\n'),
    );
    expect(formatNginxConfig('server {\nlisten 80;')).toBe('');
    expect(formatNginxConfig('   \n')).toBe('');
  });

  it('keeps hashes inside tokens instead of treating them as comments', () => {
    const withHashInUrl = formatNginxConfig('server {\nreturn 301 https://example.com/page#section;\n}');
    expect(withHashInUrl).toContain('return 301 https://example.com/page#section;');
    expect(withHashInUrl).not.toContain(' #section');

    const withHashInLocation = formatNginxConfig('server {\nlocation /a#b {\nreturn 200 ok;\n}\n}');
    expect(withHashInLocation).toContain('location /a#b {');
    expect(withHashInLocation).toContain('return 200 ok;');
  });

  it('preserves full-line and inline comments instead of dropping or aligning them', () => {
    const config = '# edge proxy\nserver { # frontend\nlisten 80;\nroot /var/www;\nlocation / { # nested\nproxy_pass http://backend; # upstream\n}\n} # server end';
    expect(formatNginxConfig(config)).toBe(
      [
        '# edge proxy',
        'server { # frontend',
        '    listen          80;',
        '    root            /var/www;',
        '    location / { # nested',
        '        proxy_pass  http://backend; # upstream',
        '    }',
        '} # server end',
      ].join('\n'),
    );
  });
});