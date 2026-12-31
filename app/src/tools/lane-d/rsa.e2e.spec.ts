import { Buffer } from 'node:buffer';
import { type Locator, type Page, expect, test } from '@playwright/test';

const fixture = {
  publicKey: `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAmWROEjVb87NKwzM5PB9B
N65flb+9d9cY4mJJ4zIIoLfJ06n53wzgm3g4f4nQWZRcDH+VsosQ9a5bR3DA+Ac6
HyRAICLBr+Dlt31w91L2PqvtoY8auc5JgmNGjsM4ar5ON15/TsOP8ByBGyxqB5mH
+XE+orIgxie87yv1iKFL1Bo0R4zHtM8z4ABR5prOWYRBQUD5FmIHEGdJwUKyWBrd
k9FI05knKv0/Oe8wWYMR6lZg/6fODE0ShjY8t5uOCIq5D8HBB1iaeEbosJRLH9Cw
hCumF3OgQH6b2bPMSeN5U3yvcOpG8CpG99JdgJ8DJO8FGbuiSJW7UiwL8wQqz141
iQIDAQAB
-----END PUBLIC KEY-----
`,
  privateKey: `-----BEGIN RSA PRIVATE KEY-----
MIIEowIBAAKCAQEAmWROEjVb87NKwzM5PB9BN65flb+9d9cY4mJJ4zIIoLfJ06n5
3wzgm3g4f4nQWZRcDH+VsosQ9a5bR3DA+Ac6HyRAICLBr+Dlt31w91L2PqvtoY8a
uc5JgmNGjsM4ar5ON15/TsOP8ByBGyxqB5mH+XE+orIgxie87yv1iKFL1Bo0R4zH
tM8z4ABR5prOWYRBQUD5FmIHEGdJwUKyWBrdk9FI05knKv0/Oe8wWYMR6lZg/6fO
DE0ShjY8t5uOCIq5D8HBB1iaeEbosJRLH9CwhCumF3OgQH6b2bPMSeN5U3yvcOpG
8CpG99JdgJ8DJO8FGbuiSJW7UiwL8wQqz141iQIDAQABAoIBABFSXSmbunZG9yib
anlyWxpHV/ZwaFw131LDQC5GmmhR0NoU7glk6iFMXm7ymGNhSFLF/pjisOfZiGfF
IRlxMXxOSuqGGkK6/h3uLblUNkgGAMf3gdBdLfpqLQ/WllKhinIguvYhSeoWwfKY
XaHdkdgWlHjpbh+KYcDNgUTsWASLwy94Kg3JZk9H07laFmcVkXKN5AxsINZwBA3G
MGqvK1lxo+7vO2rMHkzJvsNMkVswmJj9eOqj4olaC4T1JjKmI/bHtI4GHXD1zHau
4lRi/I5RMD0wyfisf3HHZ67SOzPyF81EHa2THF2j2ESHmbIIDJfETHwwPVhPVNNM
C0PSuyECgYEA0EddCsiDmZZZ8AB32INtbwXkKz3RNNgoc3fJHfP3nchBSWEDJd42
KuGHYGXJMHONgZPDFvgo4xejKqFtMmP8rYlLJcsJvMZTrPrPQg1wrBv5iUAA0yQG
2hHwUpEbSBapljNM9qK4xFbPEoItCx5LE9OkLIiEI/7NXUYh1xKF0FECgYEAvImJ
HKWcK69i4LQmetMOBnxzhKqUUrtipdUIbPP7VHWc1dudtyK2sn2JmO7zIdrklmn6
1uGcUppWimuZEyNhSfTNkvgSPw7K/2+JqM3W1Lip2Qeq3iYKvTIyaREoE/eoe4Kb
+adlbDj5DqMGh6BUK87rogtq6a07PTQWfzkoO7kCgYEAoh/KtwgaGEXGwGE86NZ1
KsTFNTurS50u76LAdIZhqvokh7/yOVndhEeFn23by9FGxySD6a9F9G+D3T1GyMC4
AUUrr8F6VO10WOPqzRm1KOOlvEaL3c7fXoQ0M7EsMVMisv4/3IQRmxOPoHKgKVVt
T4Og+eFSKsq+hOqAkO+kJeECgYB7q8gZ13Ran4A/n0xCcyEXFhl8Y5xJrIsn9lbB
iUVKgJ+xFI8e6xFmgbx5afxoL7qUA867l2BAOucbgzr099dAeOlER59IZ7620YY+
CU+rV7pqF4J4mAGhW0T/8HYWqvSEmAcSO0DnPXP5quyEmKG93sxoDg9CWxSpr/o1
19tRWQKBgEZQB3GdsOlDYYo92NWR/qenrwK56da2XLwyOxYqELVAwDjv5GkzHwaV
aNKz6gAa55mGwEQI+jlyARi4v5zhaAANlB5I25TrriySJpyvFSM+6oddm8nnJB1N
2IcJLa5kOrZNKe7o90ofN4cH7AywWUtadhLpLAyMpqLd6G4By/uT
-----END RSA PRIVATE KEY-----
`,
  encryptedPrivateKey: `-----BEGIN RSA PRIVATE KEY-----
Proc-Type: 4,ENCRYPTED
DEK-Info: AES-256-CBC,1F540B0C70A049160E088ADA1F0F0408

PCQYIOrMOio3hu1ndA8ms69HAJ822nkk9qgTIJyEtOaIbvZAihjE7MbwXqmZN7ot
bBZP/F8OsHc3ul1rY2nwYxMl0gQQNN6K2bzQqIeu51BNd5pKeVvsX02Ipr+4fJK4
VhhUJNbUHFqK4YhaaleLj+ytKS0Nbd/5y+r3JKUM3qsn/2BVKRBdDrBgcfpxitfq
aUnLYV5X+pJuVUzlo1VKnRjlsTi3uwFRg9M9y5bSp/2dga8OHxFBPWnOpwVuKEqy
A7fLMpWCYxoo2/mB+k0SX7+Sqwig2lvjie+RdHR65gSt4D5rVmt9eaaM7yXkZ4qb
u/LTe+17u005+LYmiGWZZp+BeoRoUBFQ5riLNZkD+qBjmbvP7/ndM3vKIUCgoFz/
IKvoqXLWHRhCJi3zqiM31Xn4L0OvNfUBykYwObyGF4d5FMSz/el9+6LC7sHNSBeF
yE8aSXJHR3Sm/ZtXCac1k0aPeFOzyjdeWwrTqzimOmDkSddkA0q6m436CRMI6okw
FLadhPKhmD+cengJP3fFvBON6GjmGkUfw/ru0ZcHw2+UWH+jWcuV/UY0KrWoYDvv
rm9XPksBd0vL22kw3HqbjE9k+Lt3c+34dYnXkeD4HLVYBNFv83OL+sDbMokIH1ax
X7vTKXTYv4vt2nn24g3tXleZjKkUklsS+3aIxh93O9JgyV8nS970egYd7lRUvB6B
Osxb4aJudagn7SW0dLOZstG14DDSCXhl3EVP9+ieCt9EKHu95EulaWpyQpK9rBV6
1o9X2uV7H9moXMW4Kd9/0bJsctEm4kWzWmC0cIUs/KBN/sL6aPEvqpBz6aEmKZ09
4P5Tv07l7jDC5iX5el7e/J5c6NSAgwwGfoG8D3WfVNRkJQUfoomA79YqRMLNav3b
J8zhNPDmU8ANlj+9KIt6JLTlMxK/u/x1FCt8Dj/0vBih2lao951rHTe+V+R2ppvy
aUWfVO9M6VuBx6aDyk5Cr/kXTZws5NLYYuNSRbvBoELQJmng/lGSh0WnOMKaFNTn
0lvBXYPz8kujcoDign2ylXsmv8lS/oXmYj+x+Jhy2TExj4TTU/I8ecj4vs4nPL8u
Vly8cPYAoSWqCP18Rg3VdZ3rL5z+75Onj+dB755fLaFuhAzUDusBEeXA/ny2ZPkU
6HQGul0u8A57xewB2LBoWI1Cc6isFV/E4AFb9YUsGBtHEzpR+dt1ug3daJQFQQL/
ZQmc0eWrtoN90/OLShgYTXwN7o5wSrPXZR3mLNRetWujxwuuGgd2TFE6RYhjGZ96
1dpdAaORZzmCFyyJaP56SyY2CROXhQQaByE9O5VZP50fFX12vGWvFoIo4oEoMGiD
XASld0ZJHyF4/TweQclUVfH1OrdAYc6egBTRsareFIosfnBwsbpdIYEEjMADb8Vm
zqdkk/2P1eBFWWFpse2/XT+Ix/2qPHxnj3NOAhmMO1CxjucEUQicd7kQZemGwS5m
lVqCMLZzsm9Qc2XDzklwUHVxjNUygtlLFQX5IXcS/7YEDQh9B3jgqYTg9r4wyuS4
tQ7G9OkUel/QJJD7866RqE7OxbyCMpvNKIIyNG3kReDmDZJ/oukbvZzoxZghNdFm
-----END RSA PRIVATE KEY-----
`,
  text: 'VirkiOS RSA round trip: known plaintext 42.',
  ciphertexts: {
    pkcs1:
      'TUk0A8dQfM5JNgB4gDK7vc0NIPS3HtLV+HvkmOaT/tt7fE1ln5h8xzLQJZ8UTnaBp8eoT5Nx3+dBrc7PixY5aOP3moAFsY7z5672kUdwH86JqE6S41DEsM4/19QafOdk39lTTIj+q2AFfQwQ0BJFRqWMkA8CIcg/TxDbhvTQiqhmdcUDAwGEdB3ME5ot07wvYzNpZAU2r/smLuPondJ8myBN2EhI+5l+Vr5zBhjCHSaTa+I1AABW4iiIUiE2i3PJTKp5EXWYuyckmF66fcAyfAuJXAxSbpOGYCwt5LY/S5vERJNB5vlde3gCgd5X4NzIGYnPaA3sEyx31ssb46teCQ==',
    oaep_sha1:
      'N3T5QeiTxPYJ7MyQjQzbWFJFOxpbcnkM/SOxMEbr4tx0/ItoBOL2TuD6iEGdv/Ey2J2LPM79csVVex/XD1qmqBRUGVdG41+xuARBxriNjOUTO/cHYA4cs9vYHLfwpS6ugzL6G3Abrvz0AOaM5FbFvKvYJsaslPl2jBdYAOkYPPq/O3UgG0TU8wpPV1cf2LMZXbQd8qvUfle2oUfEYdgZ0z7HeL9pvuaE9xnQN70RY0O/UfabdV8d3lbb3oIKG13eFFUuEuTGMw3/KxCdEUp25hPQJx/WtfxfGO3tw326JUGaGKrGEh5VGtme0WhSOBnE/BXGs5rflpyxlHFS9xK2iQ==',
    oaep_sha256:
      'S+PzhY0YsMOWlQ3tOIqoYXmyyOgTyW/HDuwS7mhWbUdhknUkCjvlMTD2XrYp/To862MQvUrFBGof9W8Z55KXJ1/ZH5hZqdr+zOrIflSbyHEUolrGtMPX8b+TNbtLqCub6vpf37uzpcDIr7orbSK2hLLro2J7eQHoKCW1Op+2Urnxg8orAA36HP/LoYvEoQuTIW2nn4spNQQ+Wgrq4LfiYaXmfOmPpjpGrJemrlgXEIaSfozvQc78EowJizL02H/VP9mYKOqxJaZ2DWME2JREcsN8KCGHCy1XmD9V6FShRi8OSkBvDzKBGfLI93dDuPLb+4M11wYVhyAKPuf5a5+jgw==',
    oaep_sha256_mgf1_sha1:
      'Wo6x900V+LjaM4TZrapGWzTKlXU6J+3VdleQsAhN8szo5cR+spBahQu+Vx10nXyzhXM384NNiDWxJuYprWknyaolsQXqlXnO59s3OuDEDq52/c73h0Dgs4bqz/MIIVToHyp43tM9VbRY8FHM+JwSeE4I6RVVeXBWqXx4+c4mZsfZmObADT4fkCstQ0ej3HnqH1tGiX6CmOaZPsp1J8mW2Rg3asiiHVmn2txB8oFWsyUNpb2wUJc7KhaYSbPegZldjiVllQWV6r5wxVePfSMj9E7WAUfMPHAXwVJ3kISgBvW/SAf/Qv2xj7fzErKdNdoHFa9mLZefLhGakS1S1++4SA==',
  },
};

const schemes = [
  {
    name: 'pkcs1',
    label: 'RSAES PKCS#1 v1.5',
  },
  {
    name: 'oaep_sha1',
    label: 'RSAES-OAEP',
  },
  {
    name: 'oaep_sha256',
    label: 'RSAES-OAEP/SHA-256',
  },
  {
    name: 'oaep_sha256_mgf1_sha1',
    label: 'RSAES-OAEP/SHA-256/MGF1-SHA-1 (RSA/ECB/OAEPWithSHA-256AndMGF1Padding)',
  },
] as const;

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const output = (card: Locator) => card.getByTestId('area-content');

async function expectEmpty(card: Locator) {
  await expect
    .poll(async () => {
      const locator = output(card);
      return (await locator.count()) === 0 ? '' : (await locator.allInnerTexts()).join('').trim();
    })
    .toBe('');
}

async function chooseScheme(page: Page, card: Locator, label: string) {
  await card.locator('.c-select-input').click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(card.locator('.c-select-input')).toHaveText(label);
}

async function expectOutput(card: Locator, expected: string) {
  await expect.poll(async () => (await output(card).innerText()).trim()).toBe(expected);
}

test.describe('Tool - RSA encryption', () => {
  test('decrypts a fixed ciphertext for every supported scheme', async ({ page }) => {
    await page.goto('/rsa-encryption');
    const decrypt = card(page, 'Decrypt');

    for (const scheme of schemes) {
      await chooseScheme(page, decrypt, scheme.label);
      await decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true }).fill(fixture.ciphertexts[scheme.name]);
      await decrypt.getByLabel('Your private key:', { exact: true }).fill(fixture.privateKey);
      await expectOutput(decrypt, fixture.text);
      await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    }
  });

  test('encrypts with every supported scheme and decrypts the generated ciphertext', async ({ page }) => {
    await page.goto('/rsa-encryption');
    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');

    await encrypt.getByLabel('Your text:', { exact: true }).fill(fixture.text);
    await encrypt.getByLabel('Target public key:', { exact: true }).fill(fixture.publicKey);

    for (const scheme of schemes) {
      const plaintext = `${fixture.text} ${scheme.name}`;
      await encrypt.getByLabel('Target public key:', { exact: true }).fill('');
      await expectEmpty(encrypt);
      await chooseScheme(page, encrypt, scheme.label);
      await chooseScheme(page, decrypt, scheme.label);
      await encrypt.getByLabel('Your text:', { exact: true }).fill(plaintext);
      await encrypt.getByLabel('Target public key:', { exact: true }).fill(fixture.publicKey);

      await expect.poll(async () => (await output(encrypt).innerText()).trim()).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
      const ciphertext = (await output(encrypt).innerText()).trim();
      expect(Buffer.from(ciphertext, 'base64')).toHaveLength(256);
      expect(ciphertext).not.toBe(plaintext);

      await decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true }).fill(ciphertext);
      await decrypt.getByLabel('Your private key:', { exact: true }).fill(fixture.privateKey);
      await expectOutput(decrypt, plaintext);
      await expect(decrypt.locator('.c-alert')).toHaveCount(0);
    }
  });

  test('decrypts an encrypted private key with a passphrase and reports bad keys and ciphertexts', async ({ page }) => {
    await page.goto('/rsa-encryption');
    const encrypt = card(page, 'Encrypt');
    const decrypt = card(page, 'Decrypt');

    await encrypt.getByLabel('Target public key:', { exact: true }).fill('not a public key');
    await encrypt.getByLabel('Your text:', { exact: true }).fill(fixture.text);
    await expect(encrypt.locator('.c-alert')).toContainText('Error while encrypting');
    await expectEmpty(encrypt);
    await encrypt.getByLabel('Target public key:', { exact: true }).fill(fixture.publicKey);
    await expect.poll(async () => (await output(encrypt).innerText()).trim()).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
    await expect(encrypt.locator('.c-alert')).toHaveCount(0);

    await decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true }).fill(fixture.ciphertexts.pkcs1);
    await decrypt.getByLabel('Your private key:', { exact: true }).fill(fixture.encryptedPrivateKey);
    const password = decrypt.getByLabel('Your private key password:', { exact: true });
    await expect(password).toHaveAttribute('type', 'password');
    await password.fill('wrong passphrase');
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expectEmpty(decrypt);

    await password.fill('correct horse');
    await expectOutput(decrypt, fixture.text);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);

    await decrypt.getByLabel('Your private key:', { exact: true }).fill('not a private key');
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expectEmpty(decrypt);

    await decrypt.getByLabel('Your private key:', { exact: true }).fill(fixture.privateKey);
    await decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true }).fill('not base64 at all!');
    await expect(decrypt.locator('.c-alert')).toContainText('Error while decrypting');
    await expectEmpty(decrypt);

    await decrypt.getByLabel('Your PGP Message to decrypt:', { exact: true }).fill(fixture.ciphertexts.pkcs1);
    await expectOutput(decrypt, fixture.text);
    await expect(decrypt.locator('.c-alert')).toHaveCount(0);
  });
});