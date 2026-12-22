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
});
