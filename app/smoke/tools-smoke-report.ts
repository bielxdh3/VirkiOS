export type SmokeCatalogSource = 'live' | 'repository' | 'unavailable';

export type SmokeFunctionalResult = {
  kind: string;
  status: 'passed' | 'failed' | 'skipped';
  error?: string;
};

export type SmokeToolResult = {
  path: string;
  url: string;
  kind: string;
  status: 'passed' | 'failed';
  error?: string;
  /** The separate problems behind `error`, so each one is classified on its own. */
  problems?: string[];
  screenshot?: string;
  subApp?: string;
  known?: string;
  functional: SmokeFunctionalResult;
};

export type SmokeKnownFailureGroup = { reason: string; match: string; paths: string[] };

/** A listed route is excused only while every problem is a listed one; it is still reported as failed. */
export function knownSmokeFailure(result: SmokeToolResult, groups: readonly SmokeKnownFailureGroup[]): string | undefined {
  if (result.status !== 'failed') return undefined;
  const listed = groups.filter((group) => group.paths.includes(result.path));
  const matches = (result.problems ?? [result.error ?? '']).map((problem) => listed.find((group) => problem.includes(group.match)));
  if (!matches.length || matches.some((group) => !group)) return undefined;
  return [...new Set(matches.map((group) => group!.reason))].join(' ');
}

export function smokeFunctionalProblem(result: SmokeFunctionalResult): string | undefined {
  if (result.status === 'failed') {
    return `Functional ${result.kind} check: ${result.error ?? 'unknown error'}`;
  }
  if (result.status === 'skipped' && result.kind !== 'interactive') {
    return `Functional ${result.kind} check was skipped: ${result.error ?? 'no safe interaction was detected.'}`;
  }
  return undefined;
}

export function compactSmokeProgressError(error?: string): string {
  return error ? error.replace(/\s+/g, ' ').trim().slice(0, 240) : '';
}

function tableCell(value?: string): string {
  if (!value) return '-';
  return value.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function codeCell(value?: string): string {
  return value ? `\`${tableCell(value)}\`` : '-';
}

export function markdownReport(
  baseUrl: string,
  results: SmokeToolResult[],
  discoveryError?: string,
  catalogSource: SmokeCatalogSource = 'live',
  discoveryWarning?: string,
): string {
  const passed = results.filter((result) => result.status === 'passed').length;
  const failed = results.filter((result) => result.status === 'failed').length;
  const skipped = results.filter((result) => result.functional.status === 'skipped').length;
  const lines = [
    '# VirkiOS tool smoke report',
    '',
    `- Base URL: ${baseUrl}`,
    `- Catalog source: ${catalogSource}`,
    `- Tested: ${results.length}`,
    `- Passing: ${passed}`,
    `- Failing: ${failed}`,
    `- Functional checks skipped: ${skipped}`,
    '',
  ];
  if (discoveryError) lines.push('## Catalog discovery failure', '', discoveryError, '');
  if (discoveryWarning) lines.push('## Catalog discovery note', '', discoveryWarning, '');

  lines.push(
    '## Tools',
    '',
    '| Tool | Kind | Status | Error | Screenshot |',
    '| --- | --- | --- | --- | --- |',
  );
  for (const result of results) {
    lines.push(
      `| ${codeCell(result.path)} | ${tableCell(result.kind)} | ${tableCell(result.known ? 'failed (known)' : result.status)} | ${tableCell(result.error)} | ${codeCell(result.screenshot)} |`,
    );
  }
  lines.push('');

  const failures = results.filter((result) => result.status === 'failed');
  lines.push('## Failures', '');
  if (failures.length === 0) {
    lines.push('- None', '');
  } else {
    for (const result of failures) {
      lines.push(`- ${codeCell(result.path)} (${tableCell(result.kind)}): ${tableCell(result.error ?? 'unknown error')}${result.screenshot ? ` - screenshot: ${codeCell(result.screenshot)}` : ''}`);
    }
    lines.push('');
  }

  const skippedResults = results.filter((result) => result.functional.status === 'skipped');
  if (skippedResults.length) {
    lines.push('## Functional checks skipped', '');
    for (const result of skippedResults) {
      lines.push(`- ${codeCell(result.path)} (${tableCell(result.functional.kind)}): ${tableCell(result.functional.error ?? 'not available')}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
