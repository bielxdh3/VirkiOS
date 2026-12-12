import assert from 'node:assert/strict';
import test from 'node:test';

const security = await import('../src/security.mjs').catch(() => ({}));

test('blocks loopback, private, link-local, metadata, and reserved addresses', () => {
  assert.equal(typeof security.isPublicAddress, 'function', 'public-address guard is not implemented yet');

  for (const address of [
    '127.0.0.1',
    '10.0.0.1',
    '169.254.169.254',
    '172.20.0.1',
    '192.168.1.1',
    '::1',
    'fc00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '2001:db8::1',
  ]) {
    assert.equal(security.isPublicAddress(address), false, `${address} must be blocked`);
  }
});

test('allows public IPv4 and IPv6 addresses', () => {
  assert.equal(typeof security.isPublicAddress, 'function', 'public-address guard is not implemented yet');
  assert.equal(security.isPublicAddress('93.184.216.34'), true);
  assert.equal(security.isPublicAddress('2606:4700:4700::1111'), true);
});

test('rejects a hostname when any DNS answer is private', async () => {
  assert.equal(typeof security.resolvePublicAddresses, 'function', 'DNS guard is not implemented yet');

  await assert.rejects(
    security.resolvePublicAddresses('public-name.example', async () => [
      { address: '93.184.216.34', family: 4 },
      { address: '10.0.0.1', family: 4 },
    ]),
    (error) => error.code === 'SSRF_BLOCKED',
  );
});

test('rejects non-http URLs and URLs containing credentials', () => {
  assert.equal(typeof security.parseExternalUrl, 'function', 'URL validator is not implemented yet');

  assert.throws(() => security.parseExternalUrl('file:///etc/passwd'), (error) => error.code === 'INVALID_URL');
  assert.throws(() => security.parseExternalUrl('https://user:pass@example.com/'), (error) => error.code === 'INVALID_URL');
});
