// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { isStandalone, standaloneAssetURL, standaloneToolPath } from './standalone';

afterEach(() => {
  delete window.__VIRKI_STANDALONE__;
  delete window.__VIRKI_ASSETS__;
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

  it('resolves a standalone file URL to its embedded Blob URL', () => {
    window.__VIRKI_STANDALONE__ = '/audio-converter';
    window.__VIRKI_ASSETS__ = { 'file:///virki-standalone/assets/ffmpeg-worker.js': 'blob:null/worker' };

    expect(standaloneAssetURL('file:///virki-standalone/assets/ffmpeg-worker.js')).toBe('blob:null/worker');
  });
});
