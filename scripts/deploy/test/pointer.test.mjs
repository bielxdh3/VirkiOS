import assert from 'node:assert/strict';
import test from 'node:test';
import { SERVICES, buildPointer, envFileFor, validatePointer } from '../lib/pointer.mjs';

const sha = 'a'.repeat(40);
const digest = (n) => `sha256:${String(n).repeat(64).slice(0, 64)}`;
const images = Object.fromEntries(SERVICES.map((service, index) => [service, digest(index)]));
const good = () => ({ version: 1, sha, run_id: 42, approved_at: '2026-12-13T10:00:00.000Z', images: { ...images } });

test('lists the seven published services', () => {
  assert.deepEqual([...SERVICES].sort(), ['api', 'auth', 'bentopdf', 'cyberchef', 'omnitools', 'portal', 'whisper']);
});

test('accepts a well-formed pointer', () => {
  assert.deepEqual(validatePointer(good()), good());
});

test('rejects anything that is not exactly the expected shape', () => {
  const bad = [
    ['null', null],
    ['wrong version', { ...good(), version: 2 }],
    ['short sha', { ...good(), sha: 'abc123' }],
    ['uppercase sha', { ...good(), sha: 'A'.repeat(40) }],
    ['run id not an integer', { ...good(), run_id: '42' }],
    ['missing service', { ...good(), images: { ...images, whisper: undefined } }],
    ['unknown service', { ...good(), images: { ...images, extra: digest(9) } }],
    ['tag instead of digest', { ...good(), images: { ...images, api: 'latest' } }],
    ['digest with a registry path', { ...good(), images: { ...images, api: `ghcr.io/x/y@${digest(1)}` } }],
    ['short digest', { ...good(), images: { ...images, api: 'sha256:abc' } }],
    ['extra top-level key', { ...good(), command: 'rm -rf /' }],
  ];
  for (const [name, value] of bad) {
    assert.throws(() => validatePointer(value), /pointer/i, name);
  }
});

test('builds a pointer from the digests the publish run produced', () => {
  const pointer = buildPointer({ sha, runId: 42, digests: images, now: () => Date.parse('2026-12-13T10:00:00Z') });
  assert.deepEqual(pointer, good());
});

test('refuses to build a pointer from incomplete digests', () => {
  const { api, ...rest } = images;
  assert.throws(() => buildPointer({ sha, runId: 1, digests: rest }), /pointer/i);
});

test('renders the compose env file with one digest variable per service and nothing else', () => {
  const text = envFileFor(good());
  const lines = text.trim().split('\n');
  assert.equal(lines.length, SERVICES.length + 1);
  assert.ok(lines.includes(`VIRKI_RELEASE_SHA=${sha}`));
  for (const service of SERVICES) {
    assert.ok(lines.includes(`VIRKI_${service.toUpperCase()}_DIGEST=${images[service]}`), service);
  }
});
