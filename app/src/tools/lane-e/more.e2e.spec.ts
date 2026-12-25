import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';
import JSZip from 'jszip';
import forge from 'node-forge';
import * as openpgp from 'openpgp';
import QRCode from 'qrcode';
import { download, file, pdfWithPages, upload } from './helpers';

const radio = (page: Page, label: string) => page.locator('.n-radio').filter({ hasText: label }).first().click();
const tab = (page: Page, name: string) => page.locator('.n-tabs-tab').getByText(name, { exact: true }).click();
const code = (page: Page) => page.locator('[data-test-id="area-content"]');
// Every value shown in a field, joined, so a test can look for the parsed data.
const shown = (page: Page) => () => page.locator('input, textarea').evaluateAll(
  fields => fields.map(field => (field as HTMLInputElement).value).join('\n'),
);
async function expectShown(page: Page, values: string[]) {
  for (const value of values) {
    await expect.poll(shown(page), value).toContain(value);
  }
}

// Code 39, narrow = 1 unit, wide = 3, bars and spaces alternating.
function code39Svg(text: string) {
  const patterns: Record<string, string> = {
    '*': 'nwnnwnwnn', 'V': 'nwwnnnnnn', 'K': 'wnnnnnnww', '4': 'nnnwwnnnw', '2': 'nnwwnnnnw',
  };
  let x = 20;
  let bars = '';
  for (const character of `*${text}*`) {
    for (const [index, width] of [...patterns[character]].entries()) {
      const size = width === 'w' ? 9 : 3;
      if (index % 2 === 0) {
        bars += `<rect x="${x}" y="20" width="${size}" height="100"/>`;
      }
      x += size;
    }
    x += 3;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${x + 20}" height="140"><rect width="100%" height="100%" fill="#fff"/>${bars}</svg>`;
}

test('barcode-reader decodes 2D and 1D codes and reports an image without one', async ({ page }) => {
  await page.goto('/barcode-reader');
  await upload(page, file('qr.png', await QRCode.toBuffer('virki-barcode-42', { width: 300 }), 'image/png'));
  await expect(page.getByText('(QR_CODE)')).toBeVisible();
  await expect(code(page)).toHaveText('virki-barcode-42');
  await upload(page, file('code39.svg', code39Svg('VK42'), 'image/svg+xml'));
  await expect(page.getByText('(CODE_39)')).toBeVisible();
  await expect(code(page)).toHaveText('VK42');
  await upload(page, file('blank.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="100%" height="100%" fill="#fff"/></svg>', 'image/svg+xml'));
  await expect(page.locator('.c-alert')).toContainText(/NotFoundException|No MultiFormat/i);
});

test('age-crypto round-trips text and files and refuses the wrong key', async ({ page }) => {
  await page.goto('/age-crypto');
  const generate = async () => {
    const boxes = page.locator('[data-test-id="area-content"]');
    await page.getByRole('button', { name: 'Generate Keys' }).click();
    await expect(boxes.nth(0)).toContainText('AGE-SECRET-KEY-1');
    await expect(boxes.nth(1)).toContainText('age1');
    return { secret: (await boxes.nth(0).innerText()).trim(), recipient: (await boxes.nth(1).innerText()).trim() };
  };
  const other = await generate();
  await page.getByRole('button', { name: 'Generate Keys' }).click();
  await expect(code(page).nth(0)).not.toContainText(other.secret);
  const keys = await generate();
  const secretText = 'attack at dawn — ação';

  await page.locator('.n-tabs-tab[data-name="encrypt"]').click();
  await page.getByPlaceholder('Recipient key or keys, one per line').fill(keys.recipient);
  await page.getByPlaceholder('Message to encrypt').fill(secretText);
  await page.getByRole('button', { name: 'Encrypt', exact: true }).click();
  await expect(code(page)).toContainText('-----BEGIN AGE ENCRYPTED FILE-----');
  const armored = await code(page).innerText();
  expect(armored).not.toContain('attack');

  await page.locator('.n-tabs-tab[data-name="decrypt"]').click();
  await page.getByPlaceholder('Identity key or keys, one per line').fill(keys.secret);
  await page.getByPlaceholder('Paste here encrypted text').fill(armored);
  await page.getByRole('button', { name: 'Decrypt', exact: true }).click();
  await expect(code(page)).toHaveText(secretText);
  await page.getByPlaceholder('Identity key or keys, one per line').fill(other.secret);
  await page.getByRole('button', { name: 'Decrypt', exact: true }).click();
  await expect(page.getByText(/no identity matched|incorrect|failed/i)).toBeVisible();

  const payload = Buffer.from([0, 1, 2, 250, 255, 10, 13]);
  await page.locator('.n-tabs-tab[data-name="encryptBinary"]').click();
  await page.getByPlaceholder('Recipient key or keys, one per line').fill(keys.recipient);
  await upload(page, file('data.bin', payload));
  const encrypted = await download(page, () => page.getByRole('button', { name: 'Encrypt Binary', exact: true }).click());
  expect(encrypted.name).toBe('data.bin.age');
  expect(encrypted.bytes.subarray(0, 21).toString()).toBe('age-encryption.org/v1');

  await page.locator('.n-tabs-tab[data-name="decryptBinary"]').click();
  await page.getByPlaceholder('Identity key or keys, one per line').fill(keys.secret);
  await upload(page, file('data.bin.age', encrypted.bytes));
  const decrypted = await download(page, () => page.getByRole('button', { name: 'Decrypt Binary', exact: true }).click());
  expect(decrypted.name).toBe('data.bin');
  expect(decrypted.bytes).toEqual(payload);
});

function certificate() {
  const keys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '1a2b3c';
  cert.validity.notBefore = new Date('2025-01-02T03:04:05Z');
  cert.validity.notAfter = new Date('2035-01-02T03:04:05Z');
  const subject = [{ name: 'commonName', value: 'virki.test' }];
  cert.setSubject(subject);
  cert.setIssuer(subject);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const pem = forge.pki.certificateToPem(cert);
  const der = Buffer.from(forge.asn1.toDer(forge.pki.certificateToAsn1(cert)).getBytes(), 'binary');
  const p12 = Buffer.from(forge.asn1.toDer(forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], 'secret', { algorithm: '3des' })).getBytes(), 'binary');
  return { pem, der, p12 };
}

test('certificate-key-parser shows the certificate fields, exports DER and reports junk', async ({ page }) => {
  const { pem, der } = certificate();
  await page.goto('/certificate-key-parser');
  await upload(page, file('cert.pem', pem));
  await expectShown(page, ['Certificate', 'CN=virki.test', '2025-01-02T03:04:05.000Z', '2035-01-02T03:04:05.000Z', '2048']);
  const exported = await download(page, () => page.getByRole('button', { name: 'Download X509 DER certificate' }).click());
  expect(exported.bytes).toEqual(der);
  await radio(page, 'Content');
  await page.getByTestId('input').fill(pem);
  await expectShown(page, ['CN=virki.test']);
  await page.getByTestId('input').fill('this is not a key');
  await expectShown(page, ['Unknown format or invalid passphrase']);
});

test('ssl-cert-converter converts PEM, DER and PKCS#12 and reports junk', async ({ page }) => {
  const { pem, der, p12 } = certificate();
  const bytes = async (name: string) => (await download(page, () => page.getByRole('button', { name, exact: true }).click())).bytes;
  const base64 = (text: string) => text.replace(/-----[^-]+-----|\s/g, '');
  await page.goto('/ssl-cert-converter');
  await upload(page, file('cert.pem', pem));
  expect(await bytes('Download DER')).toEqual(der);
  await upload(page, file('cert.der', der));
  expect(base64((await bytes('Download PEM')).toString())).toBe(der.toString('base64'));
  await upload(page, file('store.p12', p12));
  await page.locator('input[type="password"]').fill('secret');
  await expect(page.getByText('virki.test', { exact: true })).toBeVisible();
  expect((await bytes('Download Key (PEM)')).toString()).toMatch(/^-----BEGIN RSA PRIVATE KEY-----/);
  expect(await bytes('Download DER')).toEqual(der);
  await page.locator('input[type="password"]').fill('wrong');
  await expect(page.locator('.c-alert')).toContainText('enter the good password');
  await radio(page, 'Content');
  await page.getByTestId('input').fill(pem);
  expect(await bytes('Download DER')).toEqual(der);
  await page.getByTestId('input').fill('junk');
  await expect(page.locator('.c-alert')).toBeVisible();
});

const eml = [
  'From: Ada Lovelace <ada@example.com>',
  'To: Grace <grace@example.net>',
  'Cc: copy@example.net',
  'Subject: Engine notes',
  'Date: Tue, 14 Nov 2023 22:13:20 +0000',
  'Message-ID: <note-1@example.com>',
  'MIME-Version: 1.0',
  'Content-Type: multipart/mixed; boundary=b',
  '',
  '--b',
  'Content-Type: text/plain; charset=utf-8',
  '',
  'Plain body line.',
  '--b',
  'Content-Type: text/csv; name=data.csv',
  'Content-Disposition: attachment; filename=data.csv',
  '',
  'a,b',
  '--b--',
  '',
].join('\r\n');

test('email-parser shows headers, body and attachments from a file or pasted text', async ({ page }) => {
  await page.goto('/email-parser');
  await upload(page, file('note.eml', eml, 'message/rfc822'));
  await expectShown(page, ['note.eml', 'Ada Lovelace', 'ada@example.com', 'grace@example.net', 'copy@example.net', 'Engine notes', '2023-11-14T22:13:20.000Z', '<note-1@example.com>']);
  await page.getByText('See content').click();
  await expect(code(page)).toContainText('Plain body line.');
  await expect(page.getByText('data.csv (text/csv) / attachment')).toBeVisible();
  const attachment = await download(page, () => page.getByRole('row').filter({ hasText: 'data.csv' }).getByRole('button', { name: 'Download' }).click());
  expect(attachment.name).toBe('data.csv');
  expect(attachment.bytes.toString().trim()).toBe('a,b');
  await radio(page, 'Content');
  await page.getByLabel('Email Content').fill('From: b@example.com\nSubject: Pasted one\n\nhello');
  await expectShown(page, ['b@example.com', 'Pasted one']);
  await radio(page, 'File');
  await upload(page, file('junk.eml', ''));
  await expect(page.locator('.c-alert')).toBeVisible();
});

const dmarcXml = `<?xml version="1.0"?><feedback><report_metadata><org_name>reporter.example</org_name><email>dmarc@reporter.example</email><report_id>r-77</report_id><date_range><begin>1700000000</begin><end>1700086400</end></date_range></report_metadata><policy_published><domain>sender.example</domain><p>reject</p><pct>100</pct></policy_published><record><row><source_ip>192.0.2.7</source_ip><count>13</count><policy_evaluated><disposition>reject</disposition><dkim>fail</dkim><spf>pass</spf></policy_evaluated></row><identifiers><header_from>sender.example</header_from></identifiers><auth_results><spf><domain>sender.example</domain><result>pass</result></spf></auth_results></record></feedback>`;

test('dmarc-report-analyzer reads an XML report or an e-mail and reports a broken one', async ({ page }) => {
  const report = async () => {
    await expectShown(page, ['reporter.example', 'dmarc@reporter.example', 'r-77', 'sender.example']);
    const row = page.getByRole('row').filter({ hasText: '192.0.2.7' });
    await expect(row).toContainText('13');
    await expect(row).toContainText('reject');
    await expect(row.locator('.nok')).toHaveText('fail');
    await expect(row.locator('.ok')).toHaveText('pass');
  };
  await page.goto('/dmarc-report-analyzer');
  await upload(page, file('report.xml', dmarcXml, 'text/xml'));
  await report();
  await upload(page, file('broken.xml', '<feedback><nope', 'text/xml'));
  await expect(page.locator('.c-alert')).toBeVisible();

  const zip = new JSZip();
  zip.file('report.xml', dmarcXml);
  const attached = (await zip.generateAsync({ type: 'nodebuffer' })).toString('base64');
  await radio(page, 'EML Content');
  await page.getByLabel('Raw Email Content').fill([
    'From: dmarc@reporter.example', 'To: admin@sender.example', 'Subject: Report domain: sender.example',
    'MIME-Version: 1.0', 'Content-Type: application/zip; name="report.zip"', 'Content-Transfer-Encoding: base64',
    'Content-Disposition: attachment; filename="report.zip"', '', attached,
  ].join('\n'));
  await report();
});

test('pack-files-for-ai packs uploaded files with every option and format', async ({ page }) => {
  await page.goto('/pack-files-for-ai');
  await page.locator('input[type="file"]').setInputFiles([
    file('main.js', '// secret comment\nconst a = 1;\n\nconst b = 2;', 'text/javascript'),
    file('notes.txt', 'just notes', 'text/plain'),
  ]);
  const output = code(page);
  const option = (name: string) => page.locator('.n-checkbox').filter({ hasText: name }).click();
  await page.getByRole('button', { name: 'Generate MARKDOWN' }).click();
  await expect(output).toContainText('# File Summary');
  await expect(output).toContainText('- main.js\n- notes.txt');
  await expect(output).toContainText('## File: main.js\n```\n// secret comment\nconst a = 1;\n\nconst b = 2;\n```');
  const saved = await download(page, () => page.getByRole('button', { name: 'Download' }).click());
  expect(saved.name).toBe('output.md');
  expect(saved.bytes.toString()).toContain('## File: notes.txt\n```\njust notes\n```');

  await option('Include file summary');
  await option('Include directory structure');
  await option('Show line numbers');
  await option('Remove empty lines');
  await option('Remove comments');
  await page.getByRole('button', { name: 'Generate MARKDOWN' }).click();
  await expect(output).toContainText('## File: main.js\n```\n1: const a = 1;\n2: const b = 2;\n```');
  await expect(output).not.toContainText('# File Summary');
  await expect(output).not.toContainText('# Directory Structure');

  await option('Include file summary');
  await option('Include directory structure');
  await page.locator('.n-radio-button').filter({ hasText: 'XML' }).click();
  await page.getByPlaceholder(/include/i).fill('\\.js$');
  await page.getByRole('button', { name: 'Generate XML' }).click();
  await expect(output).toContainText('This section contains a summary of this file.');
  await expect(output).toContainText('<file path="main.js">\n1: const a = 1;');
  await expect(output).not.toContainText('notes.txt');
  await expect(output).not.toContainText('{{');
  const xml = await download(page, () => page.getByRole('button', { name: 'Download' }).click());
  expect(xml.name).toBe('output.xml');
  await page.getByPlaceholder(/include/i).fill('');
  await page.getByPlaceholder(/exclude/i).fill('main');
  await page.getByRole('button', { name: 'Generate XML' }).click();
  await expect(output).toContainText('<file path="notes.txt">');
  await expect(output).not.toContainText('main.js');
  await page.getByPlaceholder(/exclude/i).fill('(');
  await page.getByRole('button', { name: 'Generate XML' }).click();
  await expect(page.locator('.c-alert')).toContainText('Invalid regular expression');
});

test('pgp-file-encryption writes files openpgp can read, reads them back and refuses a bad key', async ({ page }) => {
  const keys = await openpgp.generateKey({ userIDs: [{ name: 'Virki' }], passphrase: 'pass phrase', format: 'armored' });
  const privateKey = await openpgp.decryptKey({ privateKey: await openpgp.readPrivateKey({ armoredKey: keys.privateKey }), passphrase: 'pass phrase' });
  const payload = Buffer.from([9, 8, 7, 0, 255, 13, 10, 65]);
  await page.goto('/pgp-file-encryption');
  await upload(page, file('secret.bin', payload));
  const areas = page.locator('textarea');
  await areas.nth(0).fill(keys.publicKey);
  await page.getByRole('button', { name: 'Encrypt Stream' }).click();
  const encrypted = await download(page, () => page.getByRole('button', { name: /Download Encrypted/i }).click());
  expect(encrypted.name).toBe('secret.bin.pgp');
  const opened = await openpgp.decrypt({ message: await openpgp.readMessage({ binaryMessage: new Uint8Array(encrypted.bytes) }), decryptionKeys: privateKey, format: 'binary' });
  expect(Buffer.from(opened.data as Uint8Array)).toEqual(payload);

  await upload(page, file('secret.bin.pgp', encrypted.bytes));
  await areas.nth(1).fill(keys.privateKey);
  await page.locator('input[type="password"]').fill('pass phrase');
  await page.getByRole('button', { name: 'Decrypt Stream' }).click();
  const decrypted = await download(page, () => page.getByRole('button', { name: /Download Decrypted/i }).click());
  expect(decrypted.name).toBe('decrypted-secret.bin');
  expect(decrypted.bytes).toEqual(payload);

  await page.locator('input[type="password"]').fill('wrong');
  await page.getByRole('button', { name: 'Decrypt Stream' }).click();
  await expect(page.locator('.c-alert')).toContainText(/passphrase/i);
  await areas.nth(0).fill('not a key');
  await page.getByRole('button', { name: 'Encrypt Stream' }).click();
  await expect(page.locator('.c-alert')).toContainText(/armored|key/i);
});

async function epub(text: string) {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip');
  zip.file('META-INF/container.xml', '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  zip.file('content.opf', '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">x</dc:identifier><dc:title>t</dc:title><dc:language>en</dc:language></metadata><manifest><item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="c"/></spine></package>');
  zip.file('c.xhtml', `<?xml version="1.0"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>c</title></head><body><p>${text}</p></body></html>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

test('rsvp-reader reads TXT, PDF and EPUB word by word and refuses other files', async ({ page }) => {
  await page.goto('/rsvp-reader');
  const word = page.locator('.n-card--embedded');
  const load = async (name: string, content: string | Uint8Array, expected: string) => {
    await tab(page, 'Text');
    await upload(page, file(name, content));
    await expect(page.locator('textarea')).toHaveValue(new RegExp(expected));
    await tab(page, 'Display');
  };
  await load('words.txt', 'alpha beta gamma delta', 'alpha beta gamma delta');
  await expect(word).toHaveText('alpha');
  await expect(page.getByText('1 / 4 words')).toBeVisible();
  await page.getByRole('button', { name: /Next/ }).click();
  await expect(word).toHaveText('beta');
  await page.getByRole('button', { name: /Back/ }).click();
  await expect(word).toHaveText('alpha');
  await page.getByRole('button', { name: /Play/ }).click();
  await expect(word).toHaveText('delta');
  await page.getByRole('button', { name: /Reset/ }).click();
  await expect(word).toHaveText('alpha');
  await load('page.pdf', await pdfWithPages('from a pdf page'), 'from a pdf page');
  await expect(word).toHaveText('from');
  await load('book.epub', await epub('inside the epub book'), 'inside the epub book');
  await expect(word).toHaveText('inside');
  await tab(page, 'Text');
  await upload(page, file('sheet.csv', 'a,b'));
  await expect(page.getByText(/unsupported file type|not supported|not accepted/i).first()).toBeVisible();
});
