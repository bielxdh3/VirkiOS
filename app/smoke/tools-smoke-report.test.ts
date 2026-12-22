import { describe, expect, it } from 'vitest';
import { compactSmokeProgressError, markdownReport, smokeFunctionalProblem, knownSmokeFailure } from './tools-smoke-report';

describe('tool smoke Markdown report', () => {
  it('keeps per-route failure details compact and on one runner log line', () => {
    expect(compactSmokeProgressError('page.goto failed\nwaiting for document')).toBe('page.goto failed waiting for document');
    expect(compactSmokeProgressError('x'.repeat(300))).toHaveLength(240);
    expect(compactSmokeProgressError()).toBe('');
  });

  it('includes a detailed row for every tool', () => {
    const markdown = markdownReport(
      'https://example.test/',
      [
        {
          path: '/tools/text',
          url: 'https://example.test/tools/text',
          kind: 'text',
          status: 'passed',
          functional: { kind: 'text', status: 'passed' },
        },
        {
          path: '/tools/image',
          url: 'https://example.test/tools/image',
          kind: 'image',
          status: 'failed',
          error: 'Processing failed | invalid input',
          screenshot: 'test-results/tools-smoke/screenshots/image.png',
          functional: { kind: 'image', status: 'failed', error: 'Invalid input.' },
        },
      ],
      undefined,
      'repository',
    );

    const tableRows = markdown.split('\n').filter((line) => line.startsWith('| '));
    expect(tableRows).toHaveLength(4);
    expect(markdown).toContain('| `/tools/text` | text | passed | - | - |');
    expect(markdown).toContain('| `/tools/image` | image | failed | Processing failed \\| invalid input | `test-results/tools-smoke/screenshots/image.png` |');
  });

  it('escapes backslashes before rendering report cells', () => {
    const markdown = markdownReport(
      'https://example.test/',
      [{
        path: '/tools/text',
        url: 'https://example.test/tools/text',
        kind: 'text',
        status: 'failed',
        error: 'C:\\temp\\bad | input',
        functional: { kind: 'text', status: 'failed' },
      }],
    );

    expect(markdown).toContain('C:\\\\temp\\\\bad \\| input');
  });
});

describe('tool smoke functional skip handling', () => {
  it('keeps unexposed interactive actions as skips while failing skipped fixtures and functional errors', () => {
    const interactiveSkip = smokeFunctionalProblem({
      kind: 'interactive',
      status: 'skipped',
      error: 'No safe action was exposed.',
    });
    const missingFileFixture = smokeFunctionalProblem({
      kind: 'file',
      status: 'skipped',
      error: 'No safe fixture matched the file input.',
    });
    const invalidText = smokeFunctionalProblem({ kind: 'text', status: 'failed', error: 'No output.' });

    expect(interactiveSkip).toBeUndefined();
    expect(missingFileFixture)
      .toBe('Functional file check was skipped: No safe fixture matched the file input.');
    expect(invalidText).toBe('Functional text check: No output.');
  });
});

describe('knownSmokeFailure', () => {
  const groups = [{ reason: 'no camera', match: 'device not found', paths: ['/camera'] }];
  const failed = (path: string, error: string) => ({
    path, error, url: path, kind: 'route', status: 'failed' as const, functional: { kind: 'route', status: 'failed' as const },
  });

  it('excuses only the listed route failing the listed way', () => {
    expect(knownSmokeFailure(failed('/camera', 'Requested device not found'), groups)).toBe('no camera');
    expect(knownSmokeFailure(failed('/camera', 'something else broke'), groups)).toBeUndefined();
    expect(knownSmokeFailure(failed('/other', 'Requested device not found'), groups)).toBeUndefined();
  });

  it('does not excuse a listed route that also has an unlisted problem', () => {
    const problems = ['Requested device not found', 'Uncaught JavaScript errors: boom'];
    const mixed = { ...failed('/camera', problems.join(' ')), problems };

    expect(knownSmokeFailure(mixed, groups)).toBeUndefined();
    expect(knownSmokeFailure(mixed, [...groups, { reason: 'listed crash', match: 'boom', paths: ['/camera'] }]))
      .toBe('no camera listed crash');
  });
});
