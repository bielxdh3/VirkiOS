import { describe, expect, it } from 'vitest';
import source from './DownloadButton.vue?raw';

describe('DownloadButton', () => {
  it('uses the page font', () => {
    const rule = source.match(/\.download-button\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/font-family:\s*inherit/);
    // `inherit` cannot be one part of the `font` shorthand: the browser drops the whole line.
    expect(rule).not.toMatch(/(^|;)\s*font:[^;]*\s+inherit/);
  });
});
