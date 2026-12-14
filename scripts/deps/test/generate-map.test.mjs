import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatOutcome,
  parseComposeImages,
  parseDockerfile,
  parseImageReference,
  parseNpmLock,
  parsePackageManifest,
  parsePnpmLock,
  parseUpstreamMetadata,
  parseWorkflowUses,
  queryNpmLatest,
  normalizeRepository,
} from '../generate-map.mjs';

test('Dockerfile ARG defaults resolve into FROM images without losing digests', () => {
  const result = parseDockerfile([
    'ARG NODE_IMAGE=node:24-alpine@sha256:abc123',
    'FROM --platform=$BUILDPLATFORM ${NODE_IMAGE} AS build',
    'FROM nginx:alpine@sha256:def456 AS runtime',
  ].join('\n'));

  assert.deepEqual(result.froms.map(({ image, stage }) => ({ image, stage })), [
    { image: 'node:24-alpine@sha256:abc123', stage: 'build' },
    { image: 'nginx:alpine@sha256:def456', stage: 'runtime' },
  ]);
});

test('workflow parser extracts remote uses refs and ignores local actions', () => {
  assert.deepEqual(parseWorkflowUses([
    'steps:',
    '  - uses: actions/checkout@v4',
    '  - uses: ./.github/actions/local',
    '  - uses: owner/tool@0123456789abcdef0123456789abcdef01234567',
  ].join('\n')), [
    { name: 'actions/checkout', ref: 'v4' },
    { name: 'owner/tool', ref: '0123456789abcdef0123456789abcdef01234567' },
  ]);
});

test('compose parser extracts image references and ignores comments', () => {
  assert.deepEqual(parseComposeImages([
    'services:',
    '  db:',
    '    image: postgres:17-alpine@sha256:abc123 # pinned',
    '  app:',
    '    image: ${APP_IMAGE}',
  ].join('\n')), [
    { image: 'postgres:17-alpine@sha256:abc123', line: 3 },
    { image: '${APP_IMAGE}', line: 5 },
  ]);
});

test('container image parser separates Docker Hub shorthand and external registry refs', () => {
  assert.deepEqual(parseImageReference('node:24-alpine@sha256:abc123'), {
    registry: 'registry-1.docker.io', name: 'library/node', tag: '24-alpine', digest: 'sha256:abc123',
  });
  assert.deepEqual(parseImageReference('ghcr.io/example/tool:1.2@sha256:def456'), {
    registry: 'ghcr.io', name: 'example/tool', tag: '1.2', digest: 'sha256:def456',
  });
  assert.equal(parseImageReference('${IMAGE_REF}'), null);
});

test('package manifest parser includes dependency sections with their requested versions', () => {
  assert.deepEqual(parsePackageManifest({
    name: 'sample',
    dependencies: { alpha: '^1.2.0' },
    devDependencies: { beta: '2.0.0' },
    optionalDependencies: { gamma: '~3.1.0' },
    peerDependencies: { delta: '>=4' },
  }), [
    { name: 'alpha', requested: '^1.2.0', section: 'dependencies' },
    { name: 'beta', requested: '2.0.0', section: 'devDependencies' },
    { name: 'delta', requested: '>=4', section: 'peerDependencies' },
    { name: 'gamma', requested: '~3.1.0', section: 'optionalDependencies' },
  ]);
});

test('pnpm lock parser reads scoped package versions from the packages section', () => {
  assert.deepEqual(parsePnpmLock([
    "lockfileVersion: '9.0'",
    'packages:',
    "  '@scope/alpha@1.2.3':",
    '    resolution: {integrity: sha512-example}',
    '  beta@2.3.4(peer@1.0.0):',
    '    resolution: {integrity: sha512-example}',
    'snapshots:',
    "  '@scope/alpha@1.2.3': {}",
  ].join('\n')), [
    { name: '@scope/alpha', version: '1.2.3' },
    { name: 'beta', version: '2.3.4' },
  ]);
});

test('npm lock parser skips the root package and records resolved package versions', () => {
  assert.deepEqual(parseNpmLock({
    packages: {
      '': { name: 'sample', version: '1.0.0' },
      'node_modules/alpha': { version: '1.2.3' },
      'node_modules/@scope/beta': { version: '2.3.4' },
    },
  }), [
    { name: '@scope/beta', version: '2.3.4' },
    { name: 'alpha', version: '1.2.3' },
  ]);
});

test('npm registry network errors remain inconclusive instead of being called up to date', async () => {
  const result = await queryNpmLatest('alpha', {
    fetchImpl: async () => { throw new Error('network offline'); },
  });

  assert.deepEqual(result, { status: 'inconclusive', reason: 'network offline' });
  assert.equal(formatOutcome(result), 'INCONCLUSIVE (network offline)');
  assert.doesNotMatch(formatOutcome(result), /up.to.date/i);
});

test('npm registry URL encodes every package-name path separator', async () => {
  let requestedUrl = '';
  const result = await queryNpmLatest('@scope/pkg/child', {
    fetchImpl: async (url) => {
      requestedUrl = url;
      return { ok: true, json: async () => ({ version: '1.2.3' }) };
    },
  });

  assert.equal(requestedUrl, 'https://registry.npmjs.org/@scope%2Fpkg%2Fchild/latest');
  assert.equal(result.value, '1.2.3');
});

test('npm latest lookup retries one rate-limit response before using the latest result', async () => {
  let calls = 0;
  const waits = [];
  const result = await queryNpmLatest('alpha', {
    wait: async (milliseconds) => waits.push(milliseconds),
    fetchImpl: async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 429, headers: { get: () => '2' } };
      return { ok: true, json: async () => ({ version: '1.2.3' }) };
    },
  });

  assert.equal(result.status, 'available');
  assert.equal(result.value, '1.2.3');
  assert.equal(calls, 2);
  assert.deepEqual(waits, [2000]);
});

test('repeated npm registry rate limits stay inconclusive after one retry', async () => {
  let calls = 0;
  const result = await queryNpmLatest('alpha', {
    wait: async () => {},
    fetchImpl: async () => {
      calls++;
      return { ok: false, status: 429, headers: { get: () => null } };
    },
  });

  assert.equal(calls, 2);
  assert.equal(result.status, 'inconclusive');
  assert.match(formatOutcome(result), /INCONCLUSIVE \(npm registry HTTP 429 after one retry\)/);
});

test('npm repository links remove URL credentials and query parameters', () => {
  assert.equal(
    normalizeRepository({ url: 'git+https://user:password@example.test/org/pkg.git?token=secret#readme' }),
    'https://example.test/org/pkg',
  );
  assert.equal(normalizeRepository('git@github.com:org/pkg.git'), 'https://github.com/org/pkg');
});

test('upstream parser reads a pinned SHA after the localized Commit fixado label', () => {
  const sha = 'f1d685bcf607c904f0c6fb385e8048974a2bc8b0';
  const source = [
    '- Repositorio: https://github.com/alam00000/bentopdf',
    `- Commit fixado: \`${sha}\` (ARG \`BENTOPDF_SHA\` do Dockerfile)`,
  ].join('\n');

  const result = parseUpstreamMetadata(source, 'repo/apps/bentopdf/UPSTREAM.md', 'repo');
  assert.ok(result, 'the repository URL should be parsed');
  assert.equal(result.repo, 'alam00000/bentopdf');
  assert.equal(result.commit, sha);
});
