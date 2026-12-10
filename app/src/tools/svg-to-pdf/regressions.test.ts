// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { cleanSvg } from './service';

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="10" height="10">${inner}</svg>`;
const html = (inner: string) => cleanSvg(svg(inner)).outerHTML;

describe('svg-to-pdf cannot be made to load anything from the internet (found in the security review)', () => {
  it('drops <style>, so @import cannot be fetched and no rule can restyle the portal', () => {
    const out = html('<style>@import url(https://evil.test/x.css); body{display:none}</style><rect width="5" height="5"/>');
    expect(out).not.toMatch(/evil\.test|<style|display:none/);
    expect(out).toContain('<rect');
  });

  it('drops feImage and every remote href', () => {
    const out = html('<filter id="f"><feImage href="https://evil.test/i.png"/></filter><a xlink:href="https://evil.test/a"><rect width="1" height="1"/></a><image href="//evil.test/p.png"/><use xlink:href="http://evil.test/s.svg#x"/>');
    expect(out).not.toMatch(/evil\.test|feImage/i);
  });

  it('drops url() that points outside the file, in attributes and in style attributes', () => {
    const out = html('<rect width="5" height="5" fill="url(https://evil.test/p.svg#x)" style="fill:url(http://evil.test/p.svg#x);stroke:red"/><rect width="1" height="1" filter="url( &quot;//evil.test/f.svg#f&quot; )"/>');
    expect(out).not.toMatch(/evil\.test/);
    // The harmless part of a style attribute stays.
    expect(out).toContain('stroke:red');
  });

  it('keeps what is inside the file: local references and embedded pictures', () => {
    const out = html('<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs><rect width="5" height="5" fill="url(#g)"/><use href="#g"/><image href="data:image/png;base64,AAAA"/>');
    expect(out).toContain('fill="url(#g)"');
    expect(out).toContain('href="#g"');
    expect(out).toContain('data:image/png;base64,AAAA');
  });
});
