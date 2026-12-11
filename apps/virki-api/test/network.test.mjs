import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import test from 'node:test';

const network = await import('../src/network.mjs').catch(() => ({}));

test('rechecks DNS and refuses a redirect to a private address', async () => {
  assert.equal(typeof network.followRedirectChain, 'function', 'redirect checker is not implemented yet');
  const requests = [];
  const lookup = async (hostname) =>
    hostname === 'public.example'
      ? [{ address: '93.184.216.34', family: 4 }]
      : [{ address: '127.0.0.1', family: 4 }];
  const request = async (url, options) => {
    requests.push({ url: url.href, address: options.addresses[0].address });
    return {
      statusCode: 302,
      headers: { location: 'http://private.example/admin' },
      body: Readable.from([]),
      durationMs: 1,
    };
  };

  await assert.rejects(
    network.followRedirectChain('https://public.example/', {}, { lookup, request }),
    (error) => error.code === 'SSRF_BLOCKED',
  );
  assert.deepEqual(requests, [{ url: 'https://public.example/', address: '93.184.216.34' }]);
});

test('uses the address checked by DNS for the outbound request', async () => {
  assert.equal(typeof network.followRedirectChain, 'function', 'redirect checker is not implemented yet');
  let requestedAddress;
  const response = await network.followRedirectChain(
    'https://public.example/',
    {},
    {
      lookup: async () => [{ address: '93.184.216.34', family: 4 }],
      request: async (_url, options) => {
        requestedAddress = options.addresses[0].address;
        return {
          statusCode: 200,
          headers: { 'content-type': 'text/plain' },
          body: Readable.from(['ok']),
          durationMs: 1,
        };
      },
    },
  );

  assert.equal(requestedAddress, '93.184.216.34');
  assert.equal(response.final_url, 'https://public.example/');
  assert.equal(response.chain[0].status_code, 200);
});

test('limits TCP checks to the documented public service ports', () => {
  assert.equal(network.validateTcpPort(443), 443);
  assert.throws(() => network.validateTcpPort(3306), (error) => error.code === 'INVALID_INPUT');
});

test('streams a standards-compliant ZIP with files and a central directory', async () => {
  const zip = await import('../src/zip.mjs').catch(() => ({}));
  assert.equal(typeof zip.writeZip, 'function', 'streaming ZIP writer is not implemented yet');

  const output = new (await import('node:stream')).PassThrough();
  const chunks = [];
  output.on('data', (chunk) => chunks.push(chunk));
  await zip.writeZip([{ name: 'hello.txt', body: Readable.from(['hello']) }], output, { maxBytes: 16 });

  const archive = Buffer.concat(chunks);
  assert.equal(archive.readUInt32LE(0), 0x04034b50);
  assert.equal(archive.readUInt32LE(archive.length - 22), 0x06054b50);
  assert.equal(archive.readUInt16LE(archive.length - 12), 1);
  assert.notEqual(archive.indexOf(Buffer.from('hello.txt')), -1);
  assert.notEqual(archive.indexOf(Buffer.from('hello')), -1);
});

test('stops the ZIP stream when the total downloaded size exceeds the cap', async () => {
  const zip = await import('../src/zip.mjs').catch(() => ({}));
  assert.equal(typeof zip.writeZip, 'function', 'streaming ZIP writer is not implemented yet');
  const output = new (await import('node:stream')).PassThrough();

  await assert.rejects(
    zip.writeZip([{ name: 'large.txt', body: Readable.from(['12345']) }], output, { maxBytes: 4 }),
    (error) => error.code === 'DOWNLOAD_LIMIT',
  );
  output.destroy();
});
