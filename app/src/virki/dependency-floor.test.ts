import { describe, expect, it } from 'vitest';
import lockfile from '../../pnpm-lock.yaml?raw';

// Regression guard for Dependabot alerts: transitive packages that parents pin
// to vulnerable releases are lifted by `overrides` in pnpm-workspace.yaml. If an
// override is dropped or a lockfile regeneration resolves an old version again,
// this fails.
const FLOORS: Record<string, [number, number, number]> = {
  // GHSA: css-what < 8.1.0 (alerts 268, 269, 270)
  'css-what': [8, 1, 0],
  // GHSA: protobufjs <= 7.6.5 (alerts 266, 267)
  protobufjs: [7, 6, 6],
};

function resolvedVersions(name: string): string[] {
  const versions = new Set<string>();
  const entry = new RegExp(`^ {2}'?${name.replace('/', '\\/')}@(\\d+\\.\\d+\\.\\d+[^':\\s]*)'?:`, 'gm');
  for (const match of lockfile.matchAll(entry)) {
    versions.add(match[1]!);
  }
  return [...versions];
}

function atLeast(version: string, floor: [number, number, number]) {
  const [a, b, c] = version.split(/[.-]/).map(Number) as [number, number, number];
  const [x, y, z] = floor;
  return a !== x ? a > x : b !== y ? b > y : c >= z;
}

describe('patched dependency floors', () => {
  for (const [name, floor] of Object.entries(FLOORS)) {
    it(`${name} resolves only to >= ${floor.join('.')}`, () => {
      const versions = resolvedVersions(name);
      expect(versions.length).toBeGreaterThan(0);
      for (const version of versions) {
        expect(atLeast(version, floor), `${name}@${version}`).toBe(true);
      }
    });
  }
});
