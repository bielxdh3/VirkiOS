import { readFileSync } from 'node:fs';
import { type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';
const en = parse(readFileSync('locales/en.yml', 'utf8'));
const dnsRecordTypes = JSON.parse(
  readFileSync('src/tools/dns-queries/dns.records.types.json', 'utf8'),
) as Array<{ value: string; label: string }>;
const tool = en.tools['dns-queries'];
const texts = tool.texts as Record<string, string>;

const CORS = {
  'access-control-allow-origin': '*',
  'cross-origin-resource-policy': 'cross-origin',
};

const RESOLVERS = {
  resolvers: [
    {
      name: 'Fixture DoH',
      cors: true,
      endpoint: { protocol: 'https:', host: 'doh.test' },
    },
  ],
};

function normalizeText(value: string) {
  return value.replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();
}

function labeledInput(page: Page, label: string) {
  return page
    .locator('.c-input-text')
    .filter({ has: page.locator('.label').getByText(label, { exact: true }) })
    .locator('input');
}

async function chooseType(page: Page, label: string) {
  const select = page.locator('.c-select');
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await select.locator('.c-select-input').click();
  const search = page.getByPlaceholder('Search...', { exact: true });
  await expect(search).toBeVisible();
  await search.fill(label);
  const entry = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(select.locator('.c-select-input')).toContainText(label);
}

function u16(value: number) {
  const bytes = Buffer.alloc(2);
  bytes.writeUInt16BE(value);
  return bytes;
}

function u32(value: number) {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(value);
  return bytes;
}

function encodeName(name: string) {
  return Buffer.concat([
    ...name.split('.').map((label) => Buffer.concat([Buffer.from([label.length]), Buffer.from(label, 'ascii')])),
    Buffer.from([0]),
  ]);
}

function txtChunks(chunks: string[]) {
  return Buffer.concat(
    chunks.map((chunk) => Buffer.concat([Buffer.from([chunk.length]), Buffer.from(chunk, 'utf8')])),
  );
}

interface WireAnswer {
  type: number;
  ttl: number;
  rdata: Buffer;
}

interface FormattedRecord {
  type: number;
  rdata: Buffer;
  data: string;
}

const FORMATTED: Record<string, FormattedRecord> = {
  A: { type: 1, rdata: Buffer.from([203, 0, 113, 42]), data: '203.0.113.42' },
  AAAA: { type: 28, rdata: Buffer.from('20010db8000000000000000000000042', 'hex'), data: '2001:db8::42' },
  CNAME: { type: 5, rdata: encodeName('alias.example.com'), data: 'alias.example.com' },
  MX: { type: 15, rdata: Buffer.concat([u16(10), encodeName('mail.example.com')]), data: '[object Object]' },
  NS: { type: 2, rdata: encodeName('ns1.example.com'), data: 'ns1.example.com' },
  TXT: { type: 16, rdata: txtChunks(['v=spf1 ', '-all']), data: 'v=spf1 -all' },
  SOA: {
    type: 6,
    rdata: Buffer.concat([
      encodeName('ns1.example.com'),
      encodeName('hostmaster.example.com'),
      u32(1),
      u32(3600),
      u32(600),
      u32(604800),
      u32(300),
    ]),
    data: '[object Object]',
  },
  PTR: { type: 12, rdata: encodeName('host.example.com'), data: 'host.example.com' },
  CAA: {
    type: 257,
    rdata: Buffer.concat([Buffer.from([0, 5]), Buffer.from('issue', 'ascii'), Buffer.from('letsencrypt.org', 'ascii')]),
    data: '[object Object]',
  },
  SRV: {
    type: 33,
    rdata: Buffer.concat([u16(10), u16(5), u16(443), encodeName('svc.example.com')]),
    data: '[object Object]',
  },
  DS: { type: 43, rdata: Buffer.concat([u16(12345), Buffer.from([13, 2]), Buffer.from('abcdef', 'hex')]), data: '[object Object]' },
  DNSKEY: { type: 48, rdata: Buffer.concat([u16(257), Buffer.from([3, 13]), Buffer.from('AwEAAQ==', 'base64')]), data: '[object Object]' },
};

const WIRE_TYPES: Record<string, number> = {
  A: 1,
  AAAA: 28,
  AFSDB: 18,
  APL: 42,
  CAA: 257,
  CDNSKEY: 60,
  CDS: 59,
  CERT: 37,
  CNAME: 5,
  CSYNC: 0,
  DHCID: 49,
  DLV: 32769,
  DNAME: 39,
  DNSKEY: 48,
  DS: 43,
  EUI48: 0,
  EUI64: 0,
  HINFO: 13,
  HIP: 55,
  HTTPS: 0,
  IPSECKEY: 45,
  KEY: 25,
  KX: 36,
  LOC: 29,
  MX: 15,
  NAPTR: 35,
  NS: 2,
  NSEC: 47,
  NSEC3: 50,
  NSEC3PARAM: 51,
  OPENPGPKEY: 0,
  PTR: 12,
  RP: 17,
  RRSIG: 46,
  SIG: 24,
  SMIMEA: 0,
  SOA: 6,
  SRV: 33,
  SSHFP: 44,
  SVCB: 0,
  TA: 32768,
  TKEY: 249,
  TLSA: 52,
  TSIG: 250,
  TXT: 16,
  URI: 0,
  ZONEMD: 0,
};

interface DnsQuestion {
  name: string;
  type: number;
  class: number;
}

function decodeQuestion(packet: Buffer): DnsQuestion {
  let offset = 12;
  const labels: string[] = [];
  while (packet[offset] !== 0) {
    const length = packet[offset];
    labels.push(packet.subarray(offset + 1, offset + 1 + length).toString('ascii'));
    offset += length + 1;
  }
  offset += 1;
  return {
    name: labels.join('.'),
    type: packet.readUInt16BE(offset),
    class: packet.readUInt16BE(offset + 2),
  };
}

function buildResponse(query: Buffer, answers: WireAnswer[]) {
  const header = Buffer.alloc(12);
  query.copy(header, 0, 0, 2);
  header.writeUInt16BE(0x8180, 2);
  header.writeUInt16BE(1, 4);
  header.writeUInt16BE(answers.length, 6);
  const records = answers.map((answer) =>
    Buffer.concat([
      Buffer.from([0xc0, 0x0c]),
      u16(answer.type),
      u16(1),
      u32(answer.ttl),
      u16(answer.rdata.length),
      answer.rdata,
    ]),
  );
  return Buffer.concat([header, query.subarray(12), ...records]);
}

interface RecordedQuery extends DnsQuestion {
  url: string;
  accept: string | undefined;
}

async function routeDoh(page: Page, respond: (question: DnsQuestion) => WireAnswer[] | null) {
  await page.route('**/resolvers.json', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: CORS,
      body: JSON.stringify(RESOLVERS),
    }),
  );
  const requests: RecordedQuery[] = [];
  await page.route(/^https:\/\/doh\.test\/dns-query/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          ...CORS,
          'access-control-allow-headers': 'accept, content-type',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
        },
      });
      return;
    }
    const url = request.url();
    const encoded = new URL(url).searchParams.get('dns') ?? '';
    const query = Buffer.from(encoded, 'base64url');
    const question = decodeQuestion(query);
    requests.push({ ...question, url, accept: request.headers().accept });
    const answers = respond(question);
    if (answers === null) {
      await route.fulfill({ status: 500, contentType: 'text/plain', headers: CORS, body: 'upstream error' });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/dns-message',
      headers: CORS,
      body: buildResponse(query, answers),
    });
  });
  return requests;
}

async function outputLines(page: Page) {
  return (await page.getByTestId('area-content').allInnerTexts()).map(normalizeText);
}

test.describe('dns-queries', () => {
  test('queries the defaults, follows field changes in the URL, shows multiple TXT answers and copies one', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    let current: WireAnswer[] = [{ type: 1, ttl: 300, rdata: FORMATTED.A.rdata }];
    const requests = await routeDoh(page, () => current);
    await page.goto('/dns-queries');
    const nameInput = labeledInput(page, texts['label-name']);
    const send = page.getByRole('button', { name: texts['tag-send-dns-query'], exact: true });
    await expect(nameInput).toHaveValue('google.com');
    await expect(page.locator('.c-select-input')).toContainText('A: Address record');
    await expect(page.getByText(texts['title-query-results'], { exact: true })).toBeVisible();
    await expect(page.getByTestId('area-content')).toHaveCount(0);

    await send.click();
    await expect.poll(() => outputLines(page)).toEqual(['google.com A 203.0.113.42 (TTL=300)']);
    expect(requests).toEqual([
      expect.objectContaining({
        name: 'google.com',
        type: 1,
        class: 1,
        accept: 'application/dns-message',
      }),
    ]);

    current = [
      { type: 16, ttl: 120, rdata: txtChunks(['v=spf1 ', '-all']) },
      { type: 16, ttl: 240, rdata: txtChunks(['google-site-verification=abc']) },
    ];
    await nameInput.fill('www.example.org');
    await chooseType(page, 'TXT: Text record');
    await expect.poll(() => new URL(page.url()).searchParams.get('domain')).toBe('www.example.org');
    await expect.poll(() => new URL(page.url()).searchParams.get('type')).toBe('TXT');
    await send.click();
    await expect.poll(() => outputLines(page)).toEqual([
      'www.example.org TXT v=spf1 -all (TTL=120)',
      'www.example.org TXT google-site-verification=abc (TTL=240)',
    ]);
    expect(requests[1]).toMatchObject({ name: 'www.example.org', type: 16, class: 1 });

    await page.getByRole('button', { name: en.textareaCopyable.copy, exact: true }).first().click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(
      'www.example.org TXT v=spf1 -all (TTL=120)',
    );

    current = [];
    await nameInput.fill('empty.example');
    await chooseType(page, 'A: Address record');
    // The record type default is A, so returning to it drops the query parameter.
    await expect.poll(() => new URL(page.url()).searchParams.get('type')).toBeNull();
    await send.click();
    await expect.poll(() => outputLines(page)).toEqual([]);
    await expect(page.getByTestId('area-content')).toHaveCount(0);
    expect(requests[2]).toMatchObject({ name: 'empty.example', type: 1, class: 1 });
  });

  test('reads the name and DNS record type from URL query parameters', async ({ page }) => {
    const current: WireAnswer[] = [{ type: 28, ttl: 300, rdata: FORMATTED.AAAA.rdata }];
    const requests = await routeDoh(page, () => current);
    await page.goto('/dns-queries?domain=url.example&type=AAAA');
    await expect(labeledInput(page, texts['label-name'])).toHaveValue('url.example');
    await expect(page.locator('.c-select-input')).toContainText('AAAA: IPv6 address record');
    await page.getByRole('button', { name: texts['tag-send-dns-query'], exact: true }).click();
    await expect.poll(() => outputLines(page)).toEqual(['url.example AAAA 2001:db8::42 (TTL=300)']);
    expect(requests).toEqual([
      expect.objectContaining({ name: 'url.example', type: 28, class: 1, accept: 'application/dns-message' }),
    ]);
  });

  const groups = Array.from({ length: Math.ceil(dnsRecordTypes.length / 8) }, (_, index) =>
    dnsRecordTypes.slice(index * 8, index * 8 + 8),
  );
  for (const [groupIndex, group] of groups.entries()) {
    test(`queries every record type option in group ${groupIndex + 1} and renders its answer`, async ({ page }) => {
      let current: WireAnswer[] = [];
      const requests = await routeDoh(page, () => current);
      await page.goto('/dns-queries');
      const nameInput = labeledInput(page, texts['label-name']);
      await nameInput.fill('example.com');
      await expect.poll(() => new URL(page.url()).searchParams.get('domain')).toBe('example.com');
      const send = page.getByRole('button', { name: texts['tag-send-dns-query'], exact: true });

      for (const option of group) {
        const index = dnsRecordTypes.findIndex((entry) => entry.value === option.value);
        const ttl = 300 + index;
        const formatted = FORMATTED[option.value];
        const answer = formatted ?? FORMATTED.A;
        const decodedType = formatted ? option.value : 'A';
        current = [{ type: answer.type, ttl, rdata: answer.rdata }];
        const label = `${option.value}: ${option.label}`;
        await chooseType(page, label);
        // A is the default, so the route drops the parameter for it and keeps every other value.
        const expectedType = option.value === 'A' ? null : option.value;
        await expect.poll(() => new URL(page.url()).searchParams.get('type')).toBe(expectedType);
        const before = requests.length;
        await send.click();
        await expect.poll(() => requests.length).toBe(before + 1);
        await expect
          .poll(() => outputLines(page))
          .toEqual([`example.com ${decodedType} ${answer.data} (TTL=${ttl})`]);
        expect(requests.at(-1)).toMatchObject({
          name: 'example.com',
          type: WIRE_TYPES[option.value],
          class: 1,
          accept: 'application/dns-message',
        });
      }
    });
  }

  test('prints the DNS library error text when the resolver answers with an HTTP error', async ({ page }) => {
    const requests = await routeDoh(page, () => null);
    await page.goto('/dns-queries?domain=broken.example&type=A');
    await page.getByRole('button', { name: texts['tag-send-dns-query'], exact: true }).click();
    await expect.poll(() => requests.length).toBe(6);
    expect(new Set(requests.map((request) => request.url)).size).toBe(1);
    expect(requests[0]).toMatchObject({
      name: 'broken.example',
      type: 1,
      class: 1,
      accept: 'application/dns-message',
    });
    const expected = `HTTPStatusError: status=500 while requesting ${requests[0].url} [GET]`;
    await expect.poll(() => outputLines(page)).toEqual([expected]);
    await expect(page.getByTestId('area-content')).toHaveCount(1);
  });
});