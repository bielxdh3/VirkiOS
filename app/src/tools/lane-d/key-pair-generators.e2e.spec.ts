import { Buffer } from 'node:buffer';
import { createHash, createHmac } from 'node:crypto';
import sshpk from 'sshpk';
import { type Locator, type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const output = (page: Page, heading: string) =>
  page.getByRole('heading', { name: heading, exact: true }).locator('..').getByTestId('area-content');
const selectTrigger = (page: Page, label: string) =>
  page.getByText(label, { exact: true }).locator('..').locator('.c-select-input');

async function readOutput(page: Page, heading: string) {
  const locator = output(page, heading);
  if ((await locator.count()) === 0) {
    return '';
  }
  return (await locator.first().innerText()).trim();
}

async function waitForOutputs(
  page: Page,
  publicPrefix: string,
  privatePrefix: string,
  previous?: { publicKey: string; privateKey: string },
) {
  await expect
    .poll(async () => {
      const publicKey = await readOutput(page, 'Public key');
      const privateKey = await readOutput(page, 'Private key');
      return (
        publicKey.startsWith(publicPrefix) &&
        privateKey.startsWith(privatePrefix) &&
        publicKey !== previous?.publicKey &&
        privateKey !== previous?.privateKey
      );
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

async function chooseOption(page: Page, trigger: Locator, label: string) {
  await trigger.click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(trigger).toContainText(label);
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
}

function sshString(value: Buffer) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(value.length, 0);
  return Buffer.concat([length, value]);
}

function expectedPpkMac(algorithm: string, comment: string, publicBlob: Buffer, privateBlob: Buffer) {
  const macKey = createHash('sha1').update('putty-private-key-file-mac-key').digest();
  const macInput = Buffer.concat([
    sshString(Buffer.from(algorithm, 'ascii')),
    sshString(Buffer.from('none', 'ascii')),
    sshString(Buffer.from(comment, 'utf8')),
    sshString(publicBlob),
    sshString(privateBlob),
  ]);
  return createHmac('sha1', macKey).update(macInput).digest('hex');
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

test.describe('Tool - Ed25519 key pair generator', () => {
  test('generates parseable keys in every format with matching fingerprints and valid PuTTY files', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/ed25519-key-pair-generator');
    const comment = 'lane-d-ed25519';
    await formItem(page, 'Comment :').locator('input').fill(comment);
    await expect
      .poll(() => readOutput(page, 'Public key'))
      .toContain(comment);

    const formats = [
      {
        label: 'PEM',
        publicPrefix: '-----BEGIN PUBLIC KEY-----',
        privatePrefix: '-----BEGIN PRIVATE KEY-----',
      },
      {
        label: 'PKCS#8',
        publicPrefix: '-----BEGIN PUBLIC KEY-----',
        privatePrefix: '-----BEGIN PRIVATE KEY-----',
      },
      {
        label: 'OpenSSH Standard',
        publicPrefix: 'ssh-ed25519 ',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      {
        label: 'OpenSSH New',
        publicPrefix: '-----BEGIN OPENSSH PUBLIC KEY-----',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      {
        label: 'PuTTY',
        publicPrefix: 'PuTTY-User-Key-File-2: ssh-ed25519',
        privatePrefix: 'PuTTY-User-Key-File-2: ssh-ed25519',
      },
    ] as const;

    let previous: { publicKey: string; privateKey: string } | undefined;
    for (const item of formats) {
      await chooseOption(page, selectTrigger(page, 'Format:'), item.label);
      const outputs = await waitForOutputs(page, item.publicPrefix, item.privatePrefix, previous);
      const { publicKey, privateKey, fingerprint, md5Fingerprint } = outputs;
      previous = outputs;

      const parsedPublic = sshpk.parseKey(publicKey, 'auto');
      const parsedPrivate = sshpk.parsePrivateKey(privateKey, 'auto');
      expect(parsedPublic.type).toBe('ed25519');
      expect(parsedPrivate.type).toBe('ed25519');
      expect(parsedPublic.fingerprint('sha256').toString()).toBe(fingerprint);
      expect(parsedPublic.fingerprint('md5').toString()).toBe(md5Fingerprint);
      expect(parsedPrivate.toPublic().fingerprint('sha256').toString()).toBe(fingerprint);
      expect(parsedPrivate.toPublic().toBuffer('rfc4253').equals(parsedPublic.toBuffer('rfc4253'))).toBe(true);

      if (item.label === 'OpenSSH Standard') {
        expect(parsedPublic.comment).toBe(comment);
        expect(publicKey).toContain(comment);
      }

      if (item.label === 'PuTTY') {
        const publicPpk = readPpk(publicKey);
        const privatePpk = readPpk(privateKey, true);
        expect(publicPpk.algorithm).toBe('ssh-ed25519');
        expect(privatePpk.algorithm).toBe('ssh-ed25519');
        expect(publicPpk.encryption).toBe('none');
        expect(privatePpk.encryption).toBe('none');
        expect(publicPpk.comment).toBe(comment);
        expect(privatePpk.comment).toBe(comment);
        expect(privatePpk.privateBlob.length).toBeGreaterThan(publicPpk.publicBlob.length);
        expect(privatePpk.mac).toBe(
          expectedPpkMac(privatePpk.algorithm, privatePpk.comment, privatePpk.publicBlob, privatePpk.privateBlob),
        );
      }
    }
  });

  test('refreshes keys, encrypts OpenSSH keys with a passphrase and hides stale passphrases', async ({ page }) => {
    await page.goto('/ed25519-key-pair-generator');
    const initial = await waitForOutputs(page, 'ssh-ed25519 ', '-----BEGIN OPENSSH PRIVATE KEY-----');

    await page.getByRole('button', { name: 'Refresh key-pair', exact: true }).click();
    await expect.poll(() => readOutput(page, 'Public key')).not.toBe(initial.publicKey);
    const refreshed = await waitForOutputs(page, 'ssh-ed25519 ', '-----BEGIN OPENSSH PRIVATE KEY-----');
    const parsedRefreshed = sshpk.parsePrivateKey(refreshed.privateKey, 'auto');
    expect(parsedRefreshed.toPublic().fingerprint('sha256').toString()).toBe(refreshed.fingerprint);

    const passphraseInput = formItem(page, 'Passphrase :').locator('input');
    await expect(passphraseInput).toHaveAttribute('type', 'password');
    await passphraseInput.fill('secret-passphrase');
    

    await expect
      .poll(async () => {
        const encrypted = await readOutput(page, 'Private key');
        try {
          sshpk.parsePrivateKey(encrypted, 'auto');
          return false;
        } catch {
          return encrypted.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----');
        }
      })
      .toBe(true);
    const encryptedKey = await readOutput(page, 'Private key');
    const fingerprint = await readOutput(page, 'Fingerprint');
    expect(() => sshpk.parsePrivateKey(encryptedKey, 'auto')).toThrow();
    expect(() => sshpk.parsePrivateKey(encryptedKey, 'auto', { passphrase: 'wrong-passphrase' })).toThrow();
    const decrypted = sshpk.parsePrivateKey(encryptedKey, 'auto', { passphrase: 'secret-passphrase' });
    expect(decrypted.toPublic().fingerprint('sha256').toString()).toBe(fingerprint);

    await chooseOption(page, selectTrigger(page, 'Format:'), 'OpenSSH New');
    await expect(formItem(page, 'Passphrase :')).toHaveCount(0);
    const publicOpenSsh = await waitForOutputs(
      page,
      '-----BEGIN OPENSSH PUBLIC KEY-----',
      '-----BEGIN OPENSSH PRIVATE KEY-----',
    );
    const parsedNew = sshpk.parsePrivateKey(publicOpenSsh.privateKey, 'auto');
    expect(parsedNew.toPublic().fingerprint('sha256').toString()).toBe(publicOpenSsh.fingerprint);

    await chooseOption(page, selectTrigger(page, 'Format:'), 'PKCS#8');
    await expect(formItem(page, 'Passphrase :')).toHaveCount(0);
    const pkcs8 = await waitForOutputs(page, '-----BEGIN PUBLIC KEY-----', '-----BEGIN PRIVATE KEY-----');
    const parsedPkcs8 = sshpk.parsePrivateKey(pkcs8.privateKey, 'auto');
    expect(parsedPkcs8.toPublic().fingerprint('sha256').toString()).toBe(pkcs8.fingerprint);
  });
});

test.describe('Tool - ECDSA key pair generator', () => {
  test('generates parseable signing keys for every curve and format with one private key output', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.goto('/ecdsa-key-pair-generator');
    await expect(page.getByRole('heading', { name: 'Private key', exact: true })).toHaveCount(1);
    const comment = 'lane-d-ecdsa';
    await formItem(page, 'Comment :').locator('input').fill(comment);
    await expect
      .poll(() => readOutput(page, 'Public key'))
      .toContain(comment);

    const curves = [
      { label: 'nistp256', size: 256 },
      { label: 'nistp384', size: 384 },
      { label: 'nistp521', size: 521 },
    ] as const;
    const formats = [
      { label: 'PEM', publicPrefix: '-----BEGIN EC PUBLIC KEY-----', privatePrefix: '-----BEGIN EC PRIVATE KEY-----' },
      { label: 'PKCS#8', publicPrefix: '-----BEGIN PUBLIC KEY-----', privatePrefix: '-----BEGIN PRIVATE KEY-----' },
      {
        label: 'OpenSSH Standard',
        publicPrefix: 'ecdsa-sha2-',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      {
        label: 'OpenSSH New',
        publicPrefix: '-----BEGIN OPENSSH PUBLIC KEY-----',
        privatePrefix: '-----BEGIN OPENSSH PRIVATE KEY-----',
      },
      { label: 'PuTTY', publicPrefix: 'PuTTY-User-Key-File-2: ecdsa-sha2-', privatePrefix: 'PuTTY-User-Key-File-2: ecdsa-sha2-' },
    ] as const;

    let previous: { publicKey: string; privateKey: string } | undefined;
    for (const curve of curves) {
      await chooseOption(page, selectTrigger(page, 'Curve:'), curve.label);
      for (const item of formats) {
        await chooseOption(page, selectTrigger(page, 'Format:'), item.label);
        const publicPrefix = item.label === 'OpenSSH Standard' ? `ecdsa-sha2-${curve.label} ` : item.publicPrefix;
        const privatePrefix =
          item.label === 'PuTTY' ? `PuTTY-User-Key-File-2: ecdsa-sha2-${curve.label}` : item.privatePrefix;
        const outputs = await waitForOutputs(page, publicPrefix, privatePrefix, previous);
        const { publicKey, privateKey, fingerprint, md5Fingerprint } = outputs;
        previous = outputs;

        const parsedPublic = sshpk.parseKey(publicKey, 'auto');
        const parsedPrivate = sshpk.parsePrivateKey(privateKey, 'auto');
        expect(parsedPublic.type).toBe('ecdsa');
        expect(parsedPublic.curve).toBe(curve.label);
        expect(parsedPublic.size).toBe(curve.size);
        expect(parsedPrivate.type).toBe('ecdsa');
        expect(parsedPrivate.curve).toBe(curve.label);
        expect(parsedPublic.fingerprint('sha256').toString()).toBe(fingerprint);
        expect(parsedPublic.fingerprint('md5').toString()).toBe(md5Fingerprint);
        expect(parsedPrivate.toPublic().fingerprint('sha256').toString()).toBe(fingerprint);
        expect(parsedPrivate.toPublic().toBuffer('rfc4253').equals(parsedPublic.toBuffer('rfc4253'))).toBe(true);

        const hash = parsedPrivate.defaultHashAlgorithm();
        const signer = parsedPrivate.createSign(hash);
        signer.update('lane-d-ecdsa-message');
        const verifier = parsedPublic.createVerify(hash);
        verifier.update('lane-d-ecdsa-message');
        expect(verifier.verify(signer.sign())).toBe(true);

        if (item.label === 'OpenSSH Standard') {
          expect(parsedPublic.comment).toBe(comment);
        }

        if (item.label === 'PuTTY') {
          const publicPpk = readPpk(publicKey);
          const privatePpk = readPpk(privateKey, true);
          const algorithm = `ecdsa-sha2-${curve.label}`;
          expect(publicPpk.algorithm).toBe(algorithm);
          expect(privatePpk.algorithm).toBe(algorithm);
          expect(publicPpk.encryption).toBe('none');
          expect(privatePpk.encryption).toBe('none');
          expect(publicPpk.comment).toBe(comment);
          expect(privatePpk.comment).toBe(comment);
          expect(privatePpk.privateBlob.length).toBeGreaterThan(0);
          expect(privatePpk.mac).toBe(
            expectedPpkMac(privatePpk.algorithm, privatePpk.comment, privatePpk.publicBlob, privatePpk.privateBlob),
          );
        }
      }
    }
  });

  test('refreshes keys, encrypts OpenSSH keys with a passphrase and hides stale passphrases', async ({ page }) => {
    await page.goto('/ecdsa-key-pair-generator');
    const initial = await waitForOutputs(page, 'ecdsa-sha2-nistp256 ', '-----BEGIN OPENSSH PRIVATE KEY-----');

    await page.getByRole('button', { name: 'Refresh key-pair', exact: true }).click();
    await expect.poll(() => readOutput(page, 'Public key')).not.toBe(initial.publicKey);
    const refreshed = await waitForOutputs(page, 'ecdsa-sha2-nistp256 ', '-----BEGIN OPENSSH PRIVATE KEY-----');
    const parsedRefreshed = sshpk.parsePrivateKey(refreshed.privateKey, 'auto');
    expect(parsedRefreshed.toPublic().fingerprint('sha256').toString()).toBe(refreshed.fingerprint);

    const passphraseInput = formItem(page, 'Passphrase :').locator('input');
    await expect(passphraseInput).toHaveAttribute('type', 'password');
    await passphraseInput.fill('secret-passphrase');
    await expect
      .poll(async () => {
        const encrypted = await readOutput(page, 'Private key');
        try {
          sshpk.parsePrivateKey(encrypted, 'auto');
          return false;
        } catch {
          return encrypted.startsWith('-----BEGIN OPENSSH PRIVATE KEY-----');
        }
      })
      .toBe(true);
    const encryptedKey = await readOutput(page, 'Private key');
    const fingerprint = await readOutput(page, 'Fingerprint');
    expect(() => sshpk.parsePrivateKey(encryptedKey, 'auto')).toThrow();
    expect(() => sshpk.parsePrivateKey(encryptedKey, 'auto', { passphrase: 'wrong-passphrase' })).toThrow();
    const decrypted = sshpk.parsePrivateKey(encryptedKey, 'auto', { passphrase: 'secret-passphrase' });
    expect(decrypted.toPublic().fingerprint('sha256').toString()).toBe(fingerprint);

    await chooseOption(page, selectTrigger(page, 'Format:'), 'OpenSSH New');
    await expect(formItem(page, 'Passphrase :')).toHaveCount(0);
    const publicOpenSsh = await waitForOutputs(
      page,
      '-----BEGIN OPENSSH PUBLIC KEY-----',
      '-----BEGIN OPENSSH PRIVATE KEY-----',
    );
    const parsedNew = sshpk.parsePrivateKey(publicOpenSsh.privateKey, 'auto');
    expect(parsedNew.toPublic().fingerprint('sha256').toString()).toBe(publicOpenSsh.fingerprint);

    await chooseOption(page, selectTrigger(page, 'Format:'), 'PKCS#8');
    await expect(formItem(page, 'Passphrase :')).toHaveCount(0);
    const pkcs8 = await waitForOutputs(page, '-----BEGIN PUBLIC KEY-----', '-----BEGIN PRIVATE KEY-----');
    const parsedPkcs8 = sshpk.parsePrivateKey(pkcs8.privateKey, 'auto');
    expect(parsedPkcs8.toPublic().fingerprint('sha256').toString()).toBe(pkcs8.fingerprint);
  });
});