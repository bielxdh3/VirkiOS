import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('../../../../', import.meta.url));
const catalog = JSON.parse(readFileSync(resolve(repositoryRoot, 'app/smoke/lane-c/catalog.json'), 'utf8')) as {
  tools: Array<{
    path: string;
    status: string;
    expectedOutputCases?: unknown[];
    spec?: string;
  }>;
};

describe('Lane C coverage catalog', () => {
  it('requires every tested route to list expected output cases and an existing browser spec', () => {
    const routesWithoutEvidence = catalog.tools
      .filter((tool) => tool.status === 'tested')
      .filter(
        (tool) =>
          !tool.expectedOutputCases?.length ||
          !tool.spec ||
          !existsSync(resolve(repositoryRoot, tool.spec)),
      )
      .map((tool) => tool.path);

    expect(routesWithoutEvidence).toEqual([]);
  });
});
