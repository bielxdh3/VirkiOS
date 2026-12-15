import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const workflowPath = process.env.VIRKI_CI_WORKFLOW_PATH
  ?? new URL('../../../.github/workflows/ci.yml', import.meta.url);
const workflowSource = readFileSync(workflowPath, 'utf8');
const jobsBlock = workflowSource.split(/^jobs:\r?\n/m)[1] ?? '';
const jobHeaders = [...jobsBlock.matchAll(/^  ([A-Za-z0-9_-]+):\s*$/gm)];
const checkJobHeader = jobHeaders.find((header) => header[1] === 'check');
const checkJobStart = checkJobHeader ? checkJobHeader.index + checkJobHeader[0].length : -1;
const nextJobHeader = jobHeaders.find((header) => header.index > checkJobStart);
const checkJob = checkJobStart < 0
  ? ''
  : jobsBlock.slice(checkJobStart, nextJobHeader?.index ?? jobsBlock.length);

test('required CI check runs the API test suite from apps/virki-api', () => {
  assert.match(
    checkJob,
    /^      - name: API tests\r?\n        run: npm ci --ignore-scripts && npm test\r?\n        working-directory: apps\/virki-api\s*$/m,
  );
});
