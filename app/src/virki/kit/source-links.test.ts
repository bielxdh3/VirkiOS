import { describe, expect, it } from 'vitest';
import { sourceLinks } from './source-links';

describe('sourceLinks', () => {
  it('derives both links for an inherited tool', () => {
    expect(sourceLinks({ path: '/json-prettify' })).toEqual({
      original: 'https://github.com/sharevb/it-tools/tree/main/src/tools/json-prettify',
      virki: 'https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools/json-prettify',
    });
  });

  it('uses the last path segment folder for nested paths', () => {
    expect(sourceLinks({ path: '/pdf/merge-pdf' }).virki).toBe(
      'https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools/merge-pdf',
    );
  });

  it('uses the real folder when the route path differs (json-viewer at /json-prettify)', () => {
    expect(sourceLinks({ path: '/json-prettify', folder: 'json-viewer' }).virki).toBe(
      'https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools/json-viewer',
    );
  });

  it('prefers an explicit source', () => {
    expect(
      sourceLinks({ path: '/x', source: { original: 'https://example.com/o', virki: 'https://example.com/v' } }),
    ).toEqual({ original: 'https://example.com/o', virki: 'https://example.com/v' });
  });

  it('fills the missing half of a partial source', () => {
    expect(sourceLinks({ path: '/x', source: { virki: 'https://example.com/v' } })).toEqual({
      original: 'https://github.com/sharevb/it-tools/tree/main/src/tools/x',
      virki: 'https://example.com/v',
    });
  });

  it('has no original link for tools created in Virki (source.original === null)', () => {
    expect(sourceLinks({ path: '/novo', source: { original: null } })).toEqual({
      original: null,
      virki: 'https://github.com/bielxdh3/VirkiOS/tree/main/app/src/tools/novo',
    });
  });
});
