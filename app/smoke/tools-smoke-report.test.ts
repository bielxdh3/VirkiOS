import { describe, expect, it } from 'vitest';
import { compactSmokeProgressError, markdownReport } from './tools-smoke-report';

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
