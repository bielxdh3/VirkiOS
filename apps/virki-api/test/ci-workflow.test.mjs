import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflowPath = process.env.VIRKI_CI_WORKFLOW_PATH
  ?? new URL('../../../.github/workflows/ci.yml', import.meta.url);
const workflowSource = readFileSync(workflowPath, 'utf8');
const jobsBlock = workflowSource.split(/^jobs:\r?\n/m)[1] ?? '';
const jobHeaders = [...jobsBlock.matchAll(/^  ([A-Za-z0-9_-]+):\s*$/gm)];
const getJobBlock = (jobId) => {
  const header = jobHeaders.find((candidate) => candidate[1] === jobId);
  const start = header ? header.index + header[0].length : -1;
  const next = jobHeaders.find((candidate) => candidate.index > start);
  return start < 0 ? '' : jobsBlock.slice(start, next?.index ?? jobsBlock.length);
};
const coreJob = getJobBlock('core');
const checkJob = getJobBlock('check');
const browserAcceptanceJob = getJobBlock('browser_acceptance');

test('required CI core job runs the API test suite from apps/virki-api', () => {
  assert.match(
    coreJob,
    /^      - name: API tests\r?\n        run: npm ci --ignore-scripts && npm test\r?\n        working-directory: apps\/virki-api\s*$/m,
  );
});

test('branch-protected CI check requires the core and every browser job', () => {
  assert.match(checkJob, /^    name: Typecheck, lint, test and build\s*$/m);
  assert.match(checkJob, /^    needs: \[core, browser_cache, browser_acceptance, lane_c\]\s*$/m);
});

test('browser acceptance outcome conditions reference declared step IDs', () => {
  const declaredStepIds = new Set(
    [...browserAcceptanceJob.matchAll(/^\s+id:\s*([A-Za-z0-9_-]+)\s*$/gm)].map(([, id]) => id),
  );
  const referencedStepIds = new Set(
    [...browserAcceptanceJob.matchAll(/\bsteps\.([A-Za-z0-9_-]+)\.outcome\b/g)].map(([, id]) => id),
  );

  for (const stepId of referencedStepIds) {
    assert.ok(declaredStepIds.has(stepId), `steps.${stepId}.outcome must reference a step with id: ${stepId}`);
  }
});
