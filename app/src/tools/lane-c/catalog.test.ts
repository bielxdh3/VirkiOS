import catalogJson from '../../../smoke/lane-c/catalog.json';
import { describe, expect, it } from 'vitest';

const laneSpecs = new Set(
  Object.keys(
    import.meta.glob([
      './*.e2e.spec.ts',
      '../color-converter/*.e2e.spec.ts',
    ]),
  ).map((path) => {
    const relativePath = path.startsWith('../') ? path.slice(3) : path.slice(2);
    return `app/src/tools/${relativePath}`;
  }),
);
const catalog = catalogJson as {
  tools: Array<{
    path: string;
    status: string;
    expectedOutputCases?: unknown[];
    spec?: string | null;
  }>;
};

describe('Lane C coverage catalog', () => {
  it('recognizes the color-converter browser spec executed by the Lane C CI job', () => {
    expect(
      laneSpecs.has(
        'app/src/tools/color-converter/color-converter.e2e.spec.ts',
      ),
    ).toBe(true);
  });

  it('requires every tested route to list expected output cases and an existing browser spec', () => {
    const routesWithoutEvidence = catalog.tools
      .filter((tool) => tool.status === 'tested')
      .filter(
        (tool) =>
          !tool.expectedOutputCases?.length ||
          !tool.spec ||
          !laneSpecs.has(tool.spec),
      )
      .map((tool) => tool.path);

    expect(routesWithoutEvidence).toEqual([]);
  });
});
