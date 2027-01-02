import { Buffer } from 'node:buffer';
import { createHash, createHmac } from 'node:crypto';
import forge from 'node-forge';
import sshpk from 'sshpk';
import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const output = (page: Page, heading: string) =>
  page.getByRole('heading', { name: heading, exact: true }).locator('..').getByTestId('area-content');

async function readOutput(page: Page, heading: string) {
  const locator = output(page, heading);
  if ((await locator.count()) === 0) {
    return '';
  }
  return (await locator.first().innerText()).trim();
}

async function waitForOutputs(page: Page, publicPrefix: string, privatePrefix: string) {
  await expect
    .poll(async () => {
      const publicKey = await readOutput(page, 'Public key');
      const privateKey = await readOutput(page, 'Private key');
      return publicKey.startsWith(publicPrefix) && privateKey.startsWith(privatePrefix);
    })
    .toBe(true);

  const [publicKey, privateKey, fingerprint, md5Fingerprint] = await Promise.all([
    readOutput(page, 'Public key'),
    readOutput(page, 'Private key'),
    readOutput(page, 'Fingerprint'),
    readOutput(page, 'Fingerprint (MD5)'),
  ]);

  return { publicKey, privateKey, fingerprint, md5Fingerprint };
}

async function chooseFormat(page: Page, label: string) {
  await page.locator('.c-select-input').click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(page.locator('.c-select-input')).toHaveText(label);
}

async function setBits(page: Page, bits: number) {
  const input = formItem(page, 'Bits :').locator('.n-input-number input');
  await input.fill(String(bits));
  await input.press('Tab');
}

function sshString(value: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(value.length, 0);
  return Buffer.concat([length, value]);
}

function readPpk(text: string, includePrivate = false) {
  const lines = text.split(/\r?\n/);
  const header = (name: string) => {
    const line = lines.find((candidate) => candidate.startsWith(`${name}: `));
    if (!line) {
      throw new Error(`Missing ${name}`);
    }
    return line.slice(name.length + 2);
  };
  const readBlob = (name: string) => {
    const count = Number(header(`${name}-Lines`));
    const start = lines.findIndex((line) => line.startsWith(`${name}-Lines: `)) + 1;
    return Buffer.from(lines.slice(start, start + count).join(''), 'base64');
  };

  return {
    algorithm: header('PuTTY-User-Key-File-2'),
    encryption: header('Encryption'),
    comment: header('Comment'),
    publicBlob: readBlob('Public'),
    privateBlob: includePrivate ? readBlob('Private') : Buffer.alloc(0),
    mac: includePrivate ? header('Private-MAC') : '',
  };
}

test.describe('Tool - RSA key pair generator', () => {
  test('generates parseable keys in every format with matching fingerprints', async ({ page }) => {
    await page.goto('/rsa-key-pair-generator');
    await setBits(page, 512);
    await formItem(page, 'Comment :').locator('input').fill('lane-d-rsa');

    const formats = [
      {
        label: 'PEM',
        publicPrefix: '-----BEGIN PUBLIC KEY-----',
        privatePrefix: '-----BEGIN RSA PRIVATE KEY-----',
      },
      {
        label: 'PKCS#1',
        publicPrefix: '-----BEGIN RSA PUBLIC KEY-----',
        privatePrefix: '-----BEGIN RSA PRIVATE KEY-----',
      },
      {
        label: 'PKCS#8',
        publicPrefix: '-----BEGIN PUBLIC KEY-----',
        privatePrefix: '-----BEGIN PRIVATE KEY-----',
      },
      {
        label: 'OpenSSH Standard',
        publicPrefix: 'ssh-rsa ',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      {
        label: 'OpenSSH New',
        publicPrefix: '-----BEGIN OPENSSH PUBLIC KEY-----',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      {
        label: 'PuTTY',
        publicPrefix: 'PuTTY-User-Key-File-2: ssh-rsa',
        privatePrefix: 'PuTTY-User-Key-File-2: ssh-rsa',
      },
    ] as const;

    for (const item of formats) {
      await chooseFormat(page, item.label);
      const { publicKey, privateKey, fingerprint, md5Fingerprint } = await waitForOutputs(
        page,
        item.publicPrefix,
        item.privatePrefix,
      );

      const parsedPublic = sshpk.parseKey(publicKey, 'auto');
      const parsedPrivate = sshpk.parsePrivateKey(privateKey, 'auto');
      expect(parsedPublic.fingerprint('sha256').toString()).toBe(fingerprint);
      expect(parsedPublic.fingerprint('md5').toString()).toBe(md5Fingerprint);
      expect(parsedPrivate.toPublic().fingerprint('sha256').toString()).toBe(fingerprint);
      const signer = parsedPrivate.createSign('sha256');
      signer.update('lane-d');
      const verifier = parsedPublic.createVerify('sha256');
      verifier.update('lane-d');
      expect(verifier.verify(signer.sign())).toBe(true);

      if (item.label === 'OpenSSH Standard') {
        expect(publicKey).toContain('lane-d-rsa');
      }

      if (item.label === 'PuTTY') {
        const publicPpk = readPpk(publicKey);
        const privatePpk = readPpk(privateKey, true);
        expect(publicPpk.algorithm).toBe('ssh-rsa');
        expect(privatePpk.algorithm).toBe('ssh-rsa');
        expect(publicPpk.encryption).toBe('none');
        expect(privatePpk.encryption).toBe('none');
        expect(publicPpk.comment).toBe('lane-d-rsa');
        expect(privatePpk.comment).toBe('lane-d-rsa');
        expect(privatePpk.privateBlob.length).toBeGreaterThan(privatePpk.publicBlob.length);

        const macKey = createHash('sha1').update('putty-private-key-file-mac-key').digest();
        const macInput = Buffer.concat([
          sshString(Buffer.from(privatePpk.algorithm, 'ascii')),
          sshString(Buffer.from(privatePpk.encryption, 'ascii')),
          sshString(Buffer.from(privatePpk.comment, 'utf8')),
          sshString(privatePpk.publicBlob),
          sshString(privatePpk.privateBlob),
        ]);
        const expectedMac = createHmac('sha1', macKey).update(macInput).digest('hex');
        expect(privatePpk.mac).toBe(expectedMac);
      }
    }
  });

  test('refreshes keys, updates comments and rejects invalid bit sizes', async ({ page }) => {
    await page.goto('/rsa-key-pair-generator');
    await setBits(page, 512);
    await waitForOutputs(page, 'ssh-rsa ', '-----BEGIN OPENSSH PRIVATE KEY-----');

    const firstPublic = await readOutput(page, 'Public key');
    await expect.poll(() => readOutput(page, 'Public key')).toContain('ssh-rsa ');

    await page.getByRole('button', { name: 'Refresh key-pair', exact: true }).click();
    await expect.poll(() => readOutput(page, 'Public key')).not.toBe(firstPublic);
    const refreshedPublic = await readOutput(page, 'Public key');
    const refreshedFingerprint = await readOutput(page, 'Fingerprint');
    expect(sshpk.parseKey(refreshedPublic, 'auto').fingerprint('sha256').toString()).toBe(
      refreshedFingerprint,
    );

    await formItem(page, 'Comment :').locator('input').fill('second-comment');
    await expect.poll(() => readOutput(page, 'Public key')).toContain('second-comment');
    const commentedPublic = await readOutput(page, 'Public key');
    const commentedFingerprint = await readOutput(page, 'Fingerprint');
    expect(sshpk.parseKey(commentedPublic, 'auto').fingerprint('sha256').toString()).toBe(
      commentedFingerprint,
    );

    await setBits(page, 2050);
    await expect(
      page.getByText('Bits should be 256 <= bits <= 16384 and be a multiple of 8', { exact: true }),
    ).toBeVisible();
    await expect
      .poll(async () => {
        const values = await Promise.all([
          readOutput(page, 'Public key'),
          readOutput(page, 'Private key'),
          readOutput(page, 'Fingerprint'),
          readOutput(page, 'Fingerprint (MD5)'),
        ]);
        return values.every((value) => value === '');
      })
      .toBe(true);

    await setBits(page, 512);
    await expect(
      page.getByText('Bits should be 256 <= bits <= 16384 and be a multiple of 8', { exact: true }),
    ).toHaveCount(0);
    const restored = await waitForOutputs(page, 'ssh-rsa ', '-----BEGIN OPENSSH PRIVATE KEY-----');
    expect(sshpk.parsePrivateKey(restored.privateKey, 'auto').toPublic().fingerprint('sha256').toString()).toBe(
      restored.fingerprint,
    );
  });

  test('encrypts PEM and OpenSSH private keys with a passphrase', async ({ page }) => {
    await page.goto('/rsa-key-pair-generator');
    await setBits(page, 512);

    await chooseFormat(page, 'PEM');
    await waitForOutputs(page, '-----BEGIN PUBLIC KEY-----', '-----BEGIN RSA PRIVATE KEY-----');
    const passphraseInput = formItem(page, 'Passphrase :').locator('input');
    await expect(passphraseInput).toHaveAttribute('type', 'password');
    await passphraseInput.fill('secret-passphrase');

    await expect.poll(() => readOutput(page, 'Private key')).toContain('Proc-Type: 4,ENCRYPTED');
    const encryptedPem = await readOutput(page, 'Private key');
    const pemFingerprint = await readOutput(page, 'Fingerprint');
    expect(() => sshpk.parsePrivateKey(encryptedPem, 'auto')).toThrow();
    expect(forge.pki.decryptRsaPrivateKey(encryptedPem, 'wrong-passphrase')).toBeNull();
    const parsedPem = sshpk.parsePrivateKey(encryptedPem, 'auto', { passphrase: 'secret-passphrase' });
    expect(parsedPem.toPublic().fingerprint('sha256').toString()).toBe(pemFingerprint);

    await chooseFormat(page, 'OpenSSH Standard');
    await waitForOutputs(page, 'ssh-rsa ', '-----BEGIN OPENSSH PRIVATE KEY-----');
    const encryptedSsh = await readOutput(page, 'Private key');
    const sshFingerprint = await readOutput(page, 'Fingerprint');
    expect(() => sshpk.parsePrivateKey(encryptedSsh, 'auto')).toThrow();
    expect(() => sshpk.parsePrivateKey(encryptedSsh, 'auto', { passphrase: 'wrong-passphrase' })).toThrow();
    const parsedSsh = sshpk.parsePrivateKey(encryptedSsh, 'auto', { passphrase: 'secret-passphrase' });
    expect(parsedSsh.toPublic().fingerprint('sha256').toString()).toBe(sshFingerprint);

    await chooseFormat(page, 'PKCS#8');
    await expect(formItem(page, 'Passphrase :')).toHaveCount(0);
    const pkcs8 = await waitForOutputs(page, '-----BEGIN PUBLIC KEY-----', '-----BEGIN PRIVATE KEY-----');
    const parsedPkcs8 = sshpk.parsePrivateKey(pkcs8.privateKey, 'auto');
    expect(parsedPkcs8.toPublic().fingerprint('sha256').toString()).toBe(pkcs8.fingerprint);
  });
});