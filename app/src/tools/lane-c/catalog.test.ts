import catalogJson from '../../../smoke/lane-c/catalog.json';
import { describe, expect, it } from 'vitest';

const laneSpecs = new Set(
  Object.keys(
    import.meta.glob([
      './*.e2e.spec.ts',
      '../color-converter/*.e2e.spec.ts',
    ]),
  ).map((path) => {
    return path.startsWith('../')
      ? `app/src/tools/${path.slice(3)}`
      : `app/src/tools/lane-c/${path.slice(2)}`;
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
  it('recognizes browser specs from both directories executed by the Lane C CI job', () => {
    expect(
      laneSpecs.has(
        'app/src/tools/color-converter/color-converter.e2e.spec.ts',
      ),
    ).toBe(true);
    expect(
      laneSpecs.has('app/src/tools/lane-c/code-highlighter.e2e.spec.ts'),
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
