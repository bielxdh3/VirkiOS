// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { isStandalone, standaloneToolPath } from './standalone';

afterEach(() => {
  delete window.__VIRKI_STANDALONE__;
});

describe('standalone', () => {
  it('is off without the global', () => {
    expect(isStandalone()).toBe(false);
    expect(standaloneToolPath()).toBeUndefined();
  });

  it('is on with the global and exposes the tool path', () => {
    window.__VIRKI_STANDALONE__ = '/json-prettify';
    expect(isStandalone()).toBe(true);
    expect(standaloneToolPath()).toBe('/json-prettify');
  });
});
