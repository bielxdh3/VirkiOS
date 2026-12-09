import { describe, expect, it } from 'vitest';
import { dataUri, toBase64 } from '../_image-kit/base64';
import { solid } from '../_image-kit/test-helpers';
import { lqipSnippets, makeLqip } from './service';

describe('makeLqip', () => {
  it('keeps the proportions at the chosen width', () => {
    const tiny = makeLqip(solid(200, 100, [10, 20, 30, 255]), 16);
    expect([tiny.width, tiny.height]).toEqual([16, 8]);
    expect([...tiny.data.subarray(0, 4)]).toEqual([10, 20, 30, 255]);
  });

  it('never makes a picture bigger', () => {
    expect(makeLqip(solid(10, 10, [0, 0, 0, 255]), 64).width).toBe(10);
  });
});

describe('snippets', () => {
  it('base64 matches the standard encoding', () => {
    expect(toBase64(new Uint8Array([72, 105, 33]))).toBe('SGkh');
    expect(dataUri(new Uint8Array([1, 2, 3]), 'image/webp')).toBe('data:image/webp;base64,AQID');
    expect(toBase64(new Uint8Array(100000)).length).toBe(Math.ceil(100000 / 3) * 4);
  });

  it('the text holds the picture, the size and the CSS', () => {
    const text = lqipSnippets('data:image/webp;base64,AQID', 800, 600);
    expect(text).toContain('<img src="data:image/webp;base64,AQID" width="800" height="600"');
    expect(text).toContain('aspect-ratio: 800 / 600');
    expect(text).toContain('background-image: url("data:image/webp;base64,AQID")');
  });
});
