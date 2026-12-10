import { describe, expect, it } from 'vitest';
import { safeScale, sanitizeForRender } from './service';

describe('html-render regressions (found in review)', () => {
  it('drops every url() and image-set() that is not an embedded picture, even with CSS escapes', () => {
    const attacks = [
      '<p style="background:u\\72l(https://evil.test/p.png)">x</p>',
      '<style>p{background:image-set(\'https://evil.test/a.png\' 1x)}</style><p>x</p>',
      '<style>@\\69mport "https://evil.test/a.css";</style><p>x</p>',
      '<p style="background-image:url(//evil.test/p.png)">x</p>',
      '<style>p{background:url(https://evil.test/p.png)}</style><p>x</p>',
    ];
    for (const html of attacks) {
      expect(sanitizeForRender(html)).not.toMatch(/evil\.test/);
    }
  });

  it('keeps the plain look: colour and spacing in style attributes', () => {
    expect(sanitizeForRender('<p style="color:red;margin:4px">x</p>')).toContain('color:red');
  });
});

describe('css cleaner speed (a hostile file cannot freeze the page)', () => {
  it('handles half a million unclosed url( in linear time', () => {
    const started = performance.now();
    const out = sanitizeForRender(`<style>${'url('.repeat(500_000)}</style><p>x</p>`);
    expect(out).toContain('<p>x</p>');
    expect(performance.now() - started).toBeLessThan(3000);
  });

  it('handles many unclosed style tags and long declarations quickly', () => {
    const started = performance.now();
    sanitizeForRender('<style>'.repeat(50_000));
    sanitizeForRender(`<p style="${'a:b;'.repeat(100_000)}">x</p>`);
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe('safeScale', () => {
  it('uses 2x for ordinary pages and shrinks it for very tall ones so the canvas still fits', () => {
    expect(safeScale(1123)).toBe(2);
    const scale = safeScale(40000);
    expect(scale).toBeLessThan(2);
    expect(40000 * scale).toBeLessThanOrEqual(32000);
  });

  it('never goes below a readable minimum', () => {
    expect(safeScale(10_000_000)).toBe(0.25);
  });
});
