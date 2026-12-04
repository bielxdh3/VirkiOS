import { describe, expect, it } from 'vitest';
import lockfile from '../../../pnpm-lock.yaml?raw';

// Regression guard: potrace -> @jimp/core (0.14 / 0.16) calls file-type through a
// CJS interop default import. A pnpm override forcing file-type 21 (ESM-only,
// named exports, no default) breaks potrace.trace/posterize (black and white
// mode) at runtime without failing the build. Decoding an image under vitest is
// not viable here: the vite config aliases node builtins to browser polyfills
// that hang jimp's PNG reader, so we guard the resolved versions instead.

// Snapshot entries (the ones with a `dependencies:` list) of every @jimp/core version.
function jimpCoreSnapshots() {
  return lockfile
    .split(/\n\s*\n/)
    .filter((block) => /^\s*'?@jimp\/core@/.test(block) && block.includes('dependencies:'));
}

describe('potrace dependency tree', () => {
  it('keeps @jimp/core on a CommonJS file-type (< 21)', () => {
    const blocks = jimpCoreSnapshots();
    expect(blocks.length).toBeGreaterThan(0);

    for (const block of blocks) {
      const match = block.match(/\n {6}file-type: (\d+)\./);
      expect(match, block).not.toBeNull();
      expect(Number(match![1])).toBeLessThan(21);
    }
  });
});
