import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const outputDir = resolve(process.env.TOOL_SMOKE_OUTPUT_DIR || 'test-results/tools-smoke');
const shardCount = Number(process.argv[2] || 8);
const currentRunId = process.env.GITHUB_RUN_ID;
const currentRunAttempt = Number(process.env.GITHUB_RUN_ATTEMPT);
const shardReports = [];
const aggregationErrors = [];
const artifactDirectories = existsSync(outputDir)
  ? readdirSync(outputDir, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  : [];

function shardReportPath(shardIndex) {
  const attempts = artifactDirectories.flatMap((entry) => {
    const match = /^virki-tools-smoke-\d+-(\d+)-shard-(\d+)$/.exec(entry.name);
    if (!match || Number(match[2]) !== shardIndex) return [];
    if (currentRunId && !entry.name.startsWith(`virki-tools-smoke-${currentRunId}-`)) return [];

    const path = resolve(outputDir, entry.name, `shard-${shardIndex}`, 'tool-smoke.json');
    return existsSync(path) ? [{ attempt: Number(match[1]), path }] : [];
  });
  if (currentRunId && Number.isInteger(currentRunAttempt) && currentRunAttempt > 0) {
    const currentAttemptDirectory = artifactDirectories.find((entry) => {
      const match = /^virki-tools-smoke-(\d+)-(\d+)-shard-(\d+)$/.exec(entry.name);
      return match
        && match[1] === currentRunId
        && Number(match[2]) === currentRunAttempt
        && Number(match[3]) === shardIndex;
    });
    if (currentAttemptDirectory) {
      return resolve(outputDir, currentAttemptDirectory.name, `shard-${shardIndex}`, 'tool-smoke.json');
    }
  }
  attempts.sort((left, right) => right.attempt - left.attempt);
  return attempts[0]?.path ?? resolve(outputDir, `shard-${shardIndex}`, 'tool-smoke.json');
}

if (!Number.isInteger(shardCount) || shardCount < 1) {
  throw new Error(`Shard count must be a positive integer; received ${process.argv[2] || '8'}.`);
}

for (let shardIndex = 0; shardIndex < shardCount; shardIndex += 1) {
  const path = shardReportPath(shardIndex);
  if (!existsSync(path)) {
    aggregationErrors.push(`Smoke shard ${shardIndex + 1}/${shardCount} did not write a report.`);
    continue;
  }

  try {
    const report = JSON.parse(readFileSync(path, 'utf8'));
    if (report.shardIndex !== shardIndex || report.shardCount !== shardCount) {
      aggregationErrors.push(`Smoke shard ${shardIndex + 1}/${shardCount} wrote mismatched shard metadata.`);
    }
    shardReports.push(report);
  } catch (error) {
    aggregationErrors.push(`Could not read smoke shard ${shardIndex + 1}/${shardCount}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

for (const shardReport of shardReports) {
  const workerErrors = shardReport.workerErrors;
  if (!Array.isArray(workerErrors)) continue;
  for (const error of workerErrors) {
    aggregationErrors.push(`Smoke shard ${Number(shardReport.shardIndex) + 1} worker failed: ${String(error)}`);
  }
}

const shardJobResult = process.env.TOOL_SMOKE_SHARD_JOB_RESULT;
if (shardJobResult && shardJobResult !== 'success') {
  aggregationErrors.push(`Smoke shard matrix job finished with status ${shardJobResult}.`);
}

const baseUrl = shardReports[0]?.baseUrl || process.env.BASE_URL || '';
const catalogSource = shardReports[0]?.catalogSource || 'unavailable';
const catalogTotal = shardReports[0]?.catalogTotal || 0;
const discoveryWarnings = [...new Set(shardReports.map((report) => report.discoveryWarning).filter(Boolean))];
if (shardReports.some((report) => report.catalogTotal !== catalogTotal || report.catalogSource !== catalogSource)) {
  aggregationErrors.push('Smoke shards did not discover the same catalog.');
}

const routeResults = shardReports.flatMap((report) => Array.isArray(report.results) ? report.results : []);
const paths = routeResults.map((result) => result.path);
const uniquePaths = new Set(paths);
if (uniquePaths.size !== paths.length) aggregationErrors.push('Smoke shards produced duplicate route rows.');
if (catalogTotal > 0 && uniquePaths.size !== catalogTotal) {
  aggregationErrors.push(`Smoke shards covered ${uniquePaths.size} unique routes; catalog discovery found ${catalogTotal}.`);
}

const results = [...routeResults];
for (const error of aggregationErrors) {
  results.push({
    path: '[aggregation]',
    url: baseUrl,
    kind: 'catalog',
    status: 'failed',
    error,
    functional: { kind: 'catalog', status: 'failed', error },
  });
}
results.sort((a, b) => String(a.path).localeCompare(String(b.path)));

const report = {
  baseUrl,
  catalogSource,
  catalogTotal,
  discoveryWarnings,
  shardCount,
  shardReports: shardReports.length,
  startedAt: shardReports.map((item) => item.startedAt).filter(Boolean).sort()[0] || new Date().toISOString(),
  finishedAt: new Date().toISOString(),
  tested: routeResults.length,
  passing: routeResults.filter((result) => result.status === 'passed').length,
  failing: results.filter((result) => result.status === 'failed').length,
  functionalSkipped: routeResults.filter((result) => result.functional?.status === 'skipped').length,
  aggregationErrors,
  results,
};

const cell = (value) => String(value || '-').replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
const markdown = [
  '# VirkiOS tool smoke report',
  '',
  `- Base URL: ${cell(baseUrl)}`,
  `- Catalog source: ${cell(catalogSource)}`,
  `- Catalog routes: ${catalogTotal}`,
  `- Shards completed: ${shardReports.length}/${shardCount}`,
  `- Tested: ${report.tested}`,
  `- Passing: ${report.passing}`,
  `- Failing: ${report.failing}`,
  `- Functional checks skipped: ${report.functionalSkipped}`,
  `- Known failures (app/smoke/known-failures.json): ${results.filter((result) => result.known).length}`,
  ...(discoveryWarnings.length
    ? ['', '## Catalog discovery notes', '', ...discoveryWarnings.map((warning) => `- ${cell(warning)}`), '']
    : []),
  '',
  '| Tool | Kind | Status | Error | Screenshot |',
  '| --- | --- | --- | --- | --- |',
  ...results.map((result) => `| ${cell(result.path)} | ${cell(result.kind)} | ${cell(result.known ? 'failed (known)' : result.status)} | ${cell(result.error)} | ${cell(result.screenshot)} |`),
  '',
  '## Failures',
  '',
  ...(results.filter((result) => result.status === 'failed').length
    ? results.filter((result) => result.status === 'failed').map((result) => `- ${cell(result.path)} (${cell(result.kind)}): ${cell(result.error)}`)
    : ['- None']),
  '',
].join('\n');

mkdirSync(outputDir, { recursive: true });
writeFileSync(resolve(outputDir, 'tool-smoke.json'), `${JSON.stringify(report, null, 2)}\n`);
writeFileSync(resolve(outputDir, 'tool-smoke.md'), markdown);

console.log(`Aggregated ${shardReports.length}/${shardCount} smoke shard reports: ${report.tested}/${catalogTotal} routes, ${report.passing} passing, ${report.failing} failing.`);
if (results.some((result) => result.status === 'failed' && !result.known) || shardReports.length !== shardCount || report.tested !== catalogTotal) process.exitCode = 1;
