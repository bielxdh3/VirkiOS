import { describe, expect, it } from 'vitest';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs') as typeof import('node:fs');
const { dirname, resolve } = globalThis.process.getBuiltinModule('node:path') as typeof import('node:path');
const { fileURLToPath } = globalThis.process.getBuiltinModule('node:url') as typeof import('node:url');
const workflow = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../.github/workflows/ci.yml'), 'utf8');

describe('motion evidence capture', () => {
  it('builds each side from the exact SHA it is labelled with, not from the merge checkout', () => {
    for (const side of ['before', 'after']) {
      expect(workflow).toContain(`export_tree "$MOTION_${side.toUpperCase()}_SHA" "$${side}_root"`);
      expect(workflow).toContain(`build --outDir "$${side}_dist"`);
      expect(workflow).toContain(`preview --outDir "$${side}_dist"`);
    }
  });

  it('fails explicitly on a lockfile mismatch before emitting the exported source SHA', () => {
    const exportTree = workflow.match(/export_tree\(\) \{([\s\S]*?)^\s*\}/m)?.[1] ?? '';
    const compareIndex = exportTree.indexOf('if ! cmp -s pnpm-lock.yaml');
    const emitShaIndex = exportTree.indexOf('printf');

    expect(compareIndex).toBeGreaterThan(-1);
    expect(emitShaIndex).toBeGreaterThan(compareIndex);
    const mismatchGuard = exportTree.slice(compareIndex, emitShaIndex);
    expect(mismatchGuard).toContain('cmp -s pnpm-lock.yaml');
    expect(mismatchGuard).toContain('::error::Motion source lockfiles differ; refusing to print source SHA.');
    expect(mismatchGuard).toContain('return 1');
  });
});
