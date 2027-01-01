import { Buffer } from 'node:buffer';
import { type Page, expect, test } from '@playwright/test';

const input = (page: Page) => page.getByPlaceholder('Your string to hash...', { exact: true });
const digestInput = (page: Page, label: string) =>
  page
    .locator('.n-input-group')
    .filter({ has: page.getByText(label, { exact: true }) })
    .getByRole('textbox');

async function chooseEncoding(page: Page, label: string) {
  await page.locator('.c-select-input').click();
  await page.locator('.c-select-dropdown-option:visible').getByText(label, { exact: true }).click();
  await expect(page.locator('.c-select-input')).toContainText(label);
}

const hexDigests: Record<string, string> = {
  MD5: '900150983cd24fb0d6963f7d28e17f72',
  SHA1: 'a9993e364706816aba3e25717850c26c9cd0d89d',
  SHA256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  SHA224: '23097d223405d8228642a477bda255b32aadbce4bda0b3f7e36c9da7',
  SHA512:
    'ddaf35a193617abacc417349ae20413112e6fa4e89a97ea20a9eeee64b55d39a2192992a274fc1a836ba3c23a3feebbd454d4423643ce80e2a9ac94fa54ca49f',
  SHA384:
    'cb00753f45a35e8bb5a03d699ac65007272c32ab0eded1631a8b605a43ff5bed8086072ba1e7cc2358baeca134c825a7',
  SHA3: 'b751850b1a57168a5693cd924b6b096e08f621827444f70d884f5d0240d2712e10e116e9192af3c91a7ec57647e3934057340b4cf408d5a56592f8274eec53f0',
  RIPEMD160: '8eb208f7e05d987a9b044a8e98c6b087f15a0bfc',
  ADLER32: '024d0127',
  CRC32: '352441c2',
  BLAKE2B:
    'ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d17d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923',
  BLAKE2S: '508c5e8c327c14e2e1a72ba34eeb452f37458b209ed63a294d999b4c86675982',
  BLAKE3: '6437b3ac38465133ffb63b75273a8db548c558465d79db03fd359c6cd5bd9d85',
  KECCAK:
    '18587dc2ea106b9a1563e32b3312421ca164c7f1f07bc922a9c83d77cea3a1e5d0c69910739025372dc14ac9642629379540c17e2a65b19d77aa511a9d00bb96',
  XXHASH32: '32d153ff',
  XXHASH64: '44bc2cf5ad770999',
  XXHASH3: '78af5f94892f3950',
  XXHASH128: '06b05ab6733a618578af5f94892f3950',
  SM3: '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0',
  WHIRLPOOL: '4e2448a4c6f486bb16b6562c73b4020bf3043e3a731bce721ae1b303d97e6d4c7181eebdb6c57e277d0e34957114cbd6c797fc9d95d8b582d225292076d4eef5',
};

test.describe('Tool - Hash text', () => {
  test('hashes abc with every algorithm and re-encodes every digest in every encoding', async ({ page }) => {
    await page.goto('/hash-text');
    await input(page).fill('abc');

    for (const [algorithm, expected] of Object.entries(hexDigests)) {
      await expect(digestInput(page, algorithm)).toHaveValue(expected);
    }

    const encodings = [
      {
        label: 'Binary (base 2)',
        encode: (bytes: Buffer) => [...bytes].map((byte) => byte.toString(2).padStart(8, '0')).join(''),
      },
      { label: 'Base64 (base 64)', encode: (bytes: Buffer) => bytes.toString('base64') },
      { label: 'Base64url (base 64 with url safe chars)', encode: (bytes: Buffer) => bytes.toString('base64url') },
      { label: 'Hexadecimal (base 16)', encode: (bytes: Buffer) => bytes.toString('hex') },
    ];

    for (const { label, encode } of encodings) {
      await chooseEncoding(page, label);
      for (const [algorithm, hex] of Object.entries(hexDigests)) {
        await expect(digestInput(page, algorithm)).toHaveValue(encode(Buffer.from(hex, 'hex')));
      }
    }
  });

  test('renders PHC-encoded Argon2 variants and a 32-byte PBKDF2 key for the current input', async ({ page }) => {
    await page.goto('/hash-text');
    await input(page).fill('abc');

    const argon2d = digestInput(page, 'Argon2d');
    const argon2i = digestInput(page, 'Argon2i');
    const argon2id = digestInput(page, 'Argon2id');
    const pbkdf2 = digestInput(page, 'PBKDF2');

    for (const [algorithm, inputLocator] of [
      ['argon2d', argon2d],
      ['argon2i', argon2i],
      ['argon2id', argon2id],
    ] as const) {
      await expect(inputLocator).toHaveValue(
        new RegExp(`^\\$${algorithm}\\$v=19\\$m=128,t=4,p=1\\$[A-Za-z0-9+/]{22}\\$[A-Za-z0-9+/]{22}$`),
      );
    }
    await expect(pbkdf2).toHaveValue(/^[0-9a-f]{64}$/);

    const values = await Promise.all([argon2d, argon2i, argon2id].map((locator) => locator.inputValue()));
    const salts = values.map((value) => value.split('$')[4]);
    const hashes = values.map((value) => value.split('$')[5]);
    expect(new Set(salts).size).toBe(1);
    expect(new Set(hashes).size).toBe(3);
    const initialPbkdf2 = await pbkdf2.inputValue();

    await input(page).fill('abcd');
    await expect(pbkdf2).not.toHaveValue(initialPbkdf2);
    await expect(pbkdf2).toHaveValue(/^[0-9a-f]{64}$/);
    await expect(argon2d).not.toHaveValue(values[0]);
    await expect(argon2i).not.toHaveValue(values[1]);
    await expect(argon2id).not.toHaveValue(values[2]);
    for (const [algorithm, inputLocator] of [
      ['argon2d', argon2d],
      ['argon2i', argon2i],
      ['argon2id', argon2id],
    ] as const) {
      await expect(inputLocator).toHaveValue(
        new RegExp(`^\\$${algorithm}\\\\$v=19\\\\$m=128,t=4,p=1\\\\$[A-Za-z0-9+/]{22}\\\\$[A-Za-z0-9+/]{22}$`),
      );
    }

    const updatedSalts = await Promise.all(
      [argon2d, argon2i, argon2id].map(async (locator) => (await locator.inputValue()).split('$')[4]),
    );
    expect(updatedSalts).toEqual(salts);
  });
});