import { Buffer } from 'node:buffer';
import { createVerify } from 'node:crypto';
import { type Page, expect, test } from '@playwright/test';

const fixture = {
  "text": "pay 10 to Alice",
  "rsa": {
    "privateKey": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQDwg10GHg7xyACE\n+xPIvlQX3bJslmAKGLqqJqzEwaRzA4e/SUowX+ofDKjn6UoYG3wDqUUY3TaTl/0m\nS02oHHFwtrJn07sOSEA6AZ3XVdGSyTJNI2yV7EgZ5UUzdgvs1nS4G+0OJivPjMOU\nSRY983JEUYAS4JD2GmWS5TFX5mJechnaw+oayE+ZaLWw84RGP1KVolw8m71HrwrF\nbya3nlnK12vatHNO3Kp6cR+49EtlrS1ITnsnGEHyFpDek/WJtJthPAn4WOVMXpTl\n4rJ6kAt/FAcuYR4rNuDnvXm7j2uLEsIgf88f8nm6bgUXUfocRkldF8N/dROfoj7B\nzD5iLDWFAgMBAAECggEALeW7qk+xJWW356isWVos3RMTGhLGSBb5BEB2JuQXOFWb\noZ7gWAPtvzggwYTs/VW9YEt8oqaQZDEUf6rOKn8nDM3olNS8dRjHnOozD2VSpZLc\nlQjmD2Q0TDDK+GuWEf/I7Vty7QjOwoBH0HP0GSVskGoHKVMOhtB5wsMXHAGckw4P\ncJ41lBzVT211qbRbCsMPQwsQVZJZb5IR6UVdDBWjezf548ZbGPgnZN2Sd6P5kQbr\nvEr0RJqssZtckYI6UTFIqKE1ZyGq+KkjfJ6nOQF/KOA1laNV2+xPX3SqEUrYSm6x\nJisfJLMoUyNe5+UODbgZmy4Y72zAMnirVRehL79MkQKBgQD+6Td0CooH7929VEWf\ntLByXUfC+qgF+c4HK00aam6vOUyFVuDVkbOrvNJThjchFlfHN5x+OXxLUApd929L\nrrnL9GxH7Bb1IwTjScgyj8kpLRJhS+0kPYrw6NPYJACqP2Ku9vTdqI/n+8I/iE7S\nRYtZSSDxWRDWxkVZDAMNvW5D+QKBgQDximaJpWKDJBEf3VGM79Z/ZeGd9npNSOo/\nAeWTN1I0/DgxGaMGR4xdyi3PavLvHMuFn+UehGXd9i+Q+PSqmqm2tcb8eH+CAlqf\nQ5IYWWDpnsooCCjC/lxl0nkPPKzs2UjwNrWQdJrzn4sXa58iF25DX07D30RYDF1x\nmkFhX5OI7QKBgQDF0eDZ6c/ihvAynHKHlOaVafRlyLWaJZkQkTb9t/j7fGD43UoQ\nE0k2jos+jFq+D6PBE1Qb1Kqzm4LgF0REnGzNbXqWeg364NlLNZfqPRFkJfksjoqS\n5Dut51F3W8E0XYpMs5OlbMl4wzSkrzhUD+orOQgao/7gXe+1QhAgmpA2qQKBgGr1\na5SWbPo/lWmz2rH7XtPJbNBDXkMs/7XpBB1dyQR3j/aGML/OHSVHK2QHKw6hhKpm\ndNI/tNBGfSfIZqfJl0+2TShtv6D1o+WUyXQI2DZ7v29ctZgrhQT93+fUaYr0aS0e\nPOZ8DEXHp5M2cCBrmcMxyDJKgvwudY6hzUPuS+m9AoGASnHz357+iQsWPPMDWLZj\nCrJFXx/COYDzDvdocCUGm1BtX09r642iXD7og9No/b7HIRdNyipjQR/pZ9SigeLB\nPtGE4hSKWd+x2KDFLjrsi2QNauBLXDXSgBiQlpZULYn7OLiEzMlrBdFA0mvXQLj+\nkECF6V9g3DrVlVOz+0QL+O0=\n-----END PRIVATE KEY-----\n",
    "publicKey": "-----BEGIN PUBLIC KEY-----\nMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA8INdBh4O8cgAhPsTyL5U\nF92ybJZgChi6qiasxMGkcwOHv0lKMF/qHwyo5+lKGBt8A6lFGN02k5f9JktNqBxx\ncLayZ9O7DkhAOgGd11XRkskyTSNslexIGeVFM3YL7NZ0uBvtDiYrz4zDlEkWPfNy\nRFGAEuCQ9hplkuUxV+ZiXnIZ2sPqGshPmWi1sPOERj9SlaJcPJu9R68KxW8mt55Z\nytdr2rRzTtyqenEfuPRLZa0tSE57JxhB8haQ3pP1ibSbYTwJ+FjlTF6U5eKyepAL\nfxQHLmEeKzbg5715u49rixLCIH/PH/J5um4FF1H6HEZJXRfDf3UTn6I+wcw+Yiw1\nhQIDAQAB\n-----END PUBLIC KEY-----\n",
    "asn1": {
      "md5": "Zj5os4CXE6LqAu/ih74jhJFgaazVQK9RsLpv5xf1hytsrIztiOAo2idaMEweKPhVz341D2Dsp85Z7KuhHZ2K8bttRGiocmqUTH78cXU0nEoiN2HW/SP/VoKOjHLBgp/5BZbGppoZU2t1salhJndCe4h3QsiadvgvcADRXHwWpMMg8iFjkjzqtR4fTxCrltRzsy+uwoO82zANIwYQJLFkiqdWTYKjOp9Ii3PZtfr1u0SKuw1HTKgEAedRhq22Q4rP1SufOX55Z3Zr07m/EJbzm88t/pvACtlTfs5LqwzoIskynNsx5SufrhQujNt18P1KujFMpe2JpstPrXe/ET6vsw==",
      "sha1": "qhdNOv5qYHK3Ft8+EfosRIY3oSb5St4fFgRA29KH2KYHIrlVKAHk2LjC/qKtmT5q9qo1TgJ7bfSO4V+S6V5g1clbtH3sHiN9w2PV8PeIAQmp9/qsVyUTmOKsHleCB+QG8nIfxjx7o3OG2q/HY3yvVub81+dbcymdSYaqhwzYwwFRnEErnxNb43WkZD2WqCC9QnlIIB12QKyyJZx2ayoVYzVetGSgGOqCuCCruwTcCOveZ9BjWiJL0QnpW47GIHH3GYoUXUUmUQK68358NLB4rL/Siid1uqo1TnFqRgXXILFfLY6BZNweYp0dqm6CwSsBixFkOy+LGMpXyu4nVzprNA==",
      "sha256": "1fFc3KKYlyWluSLRC/tLIL9acexzkRUuTEl9l5fFYQ+CCRWvgIqOlkw8Pi37X6vUd9hcsMbiKc78o8m+AA7ssdnYwsmV5LccZ1L6IUdYsqv7Mgpqouxkp9jzN/OKVXmv7+nY9nRmMK8Gsp6XnlFvSCE74CeZJccXm/ZI5rXTK9qXYyLTj0qBwQRraW08PVZsbbgYo3eAcl++XNpveN/63n6NNejN1/IFmbMVIYs5fMu7MV0wRrh39/AgVOvogU8HgY79NDH9j7eEBCDpPiJg1BxiVP+/ZS8/rvuYvykYp0qJucwJxt3IjD8j/objvkkmw0Lo3Qln1kyysRgkSVpdrg==",
      "sha384": "dxtnSp2je2Lb+O+JbJCaTluEqhlZGdyynfzySUJsjZcXTDMabMXJR9iH0mtllENXR/T0gvJyo2fJnZC5t136L5BuOLJb8kSKaznazO2CTNWDLPAetaqLqn23TzjWCJx0NjYaCjuyRtPEXIAuVcCup2puhwqTiNu+Qe8Z45C0ie1bMmioEDlOw+NLjDT1/vknhktQkaGP/GpX1F47wir9seSDesOgS+x5Ug7uH+Mc3hqQg7qTAsxPRuh0Lxpfb3tup6DDGbQUy9J39Oy5pHozq09wloKz0HC60bEwIFlLs0hi1sEQSWVavR7nxSzzCC0RH3AgjUkYZnew3pmaMxbUZw==",
      "sha512": "wpw4+JCYZzXmVAwLFfhFRHlyUMLyY2ZHGzOQL0JcD4+U/Js+Jw30ZNAX+t3UnN8WvnVq9Wkoo3AaNfHtzNUoLuReD8zYHVyTY9zI0qhiJcnxQuWwV+ZCy9Wh8pf7fQ+T8A8GB8j+BahI8PiFJDygJI+VU9SRFTXpfAqI+1p7d8WmMN80PhHifKaJ3xE1ZbZ4STIbjHDKWuo5QhyKE90+AAuNavdnpBM+wDfZQCkyV57kI23UpccCwrsuWvuOcduNSNOMWIFDxoJgbF6besQHBcnU7qu6Fpbp0WM8RY4/3CCJ1GMn2nVpQuJP2I7sSThCDHT2rvWvBLMNyQLdlpmlNw=="
    },
    "ssh": {
      "sha1": "AAAAB3NzaC1yc2EAAAEAqhdNOv5qYHK3Ft8+EfosRIY3oSb5St4fFgRA29KH2KYHIrlVKAHk2LjC/qKtmT5q9qo1TgJ7bfSO4V+S6V5g1clbtH3sHiN9w2PV8PeIAQmp9/qsVyUTmOKsHleCB+QG8nIfxjx7o3OG2q/HY3yvVub81+dbcymdSYaqhwzYwwFRnEErnxNb43WkZD2WqCC9QnlIIB12QKyyJZx2ayoVYzVetGSgGOqCuCCruwTcCOveZ9BjWiJL0QnpW47GIHH3GYoUXUUmUQK68358NLB4rL/Siid1uqo1TnFqRgXXILFfLY6BZNweYp0dqm6CwSsBixFkOy+LGMpXyu4nVzprNA==",
      "sha256": "AAAADHJzYS1zaGEyLTI1NgAAAQDV8VzcopiXJaW5ItEL+0sgv1px7HORFS5MSX2Xl8VhD4IJFa+Aio6WTDw+Lftfq9R32FywxuIpzvyjyb4ADuyx2djCyZXktxxnUvohR1iyq/syCmqi7GSn2PM384pVea/v6dj2dGYwrwaynpeeUW9IITvgJ5klxxeb9kjmtdMr2pdjItOPSoHBBGtpbTw9VmxtuBijd4ByX75c2m943/refo016M3X8gWZsxUhizl8y7sxXTBGuHf38CBU6+iBTweBjv00Mf2Pt4QEIOk+ImDUHGJU/79lLz+u+5i/KRinSom5zAnG3ciMPyP+huO+SSbDQujdCWfWTLKxGCRJWl2u",
      "sha512": "AAAADHJzYS1zaGEyLTUxMgAAAQDCnDj4kJhnNeZUDAsV+EVEeXJQwvJjZkcbM5AvQlwPj5T8mz4nDfRk0Bf63dSc3xa+dWr1aSijcBo18e3M1Sgu5F4PzNgdXJNj3MjSqGIlyfFC5bBX5kLL1aHyl/t9D5PwDwYHyP4FqEjw+IUkPKAkj5VT1JEVNel8Coj7Wnt3xaYw3zQ+EeJ8ponfETVltnhJMhuMcMpa6jlCHIoT3T4AC41q92ekEz7AN9lAKTJXnuQjbdSlxwLCuy5a+45x241I04xYgUPGgmBsXpt6xAcFydTuq7oWlunRYzxFjj/cIInUYyfadWlC4k/YjuxJOEIMdPau9a8Esw3JAt2WmaU3"
    }
  },
  "ecdsa": {
    "privateKey": "-----BEGIN PRIVATE KEY-----\nMIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg9xoFS5IVjehXgub2\nNnH2ZtaRGNmi/+hcLBy0NGPuch+hRANCAAR8QsX9H1viAsRH3M/VkKljZcp8n5gu\nA0s2kL7oYFBVJ4JDJ9RUSU9fbz+jHJ4peqgAUVzNjfv4wyfD/FL9GUO7\n-----END PRIVATE KEY-----\n",
    "publicKey": "-----BEGIN PUBLIC KEY-----\nMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfELF/R9b4gLER9zP1ZCpY2XKfJ+Y\nLgNLNpC+6GBQVSeCQyfUVElPX28/oxyeKXqoAFFczY37+MMnw/xS/RlDuw==\n-----END PUBLIC KEY-----\n"
  }
} as const;

const card = (page: Page, title: string) =>
  page.locator('.c-card').filter({ has: page.locator('.c-card-title', { hasText: title }) }).first();
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const output = (page: Page, label: string) => formItem(page, label).getByTestId('area-content');
const sshSignature = (hash: string) => {
  if (hash === 'sha1' || hash === 'sha256' || hash === 'sha512') {
    return fixture.rsa.ssh[hash];
  }
  return '';
};

async function expectOutput(page: Page, label: string, expected: string) {
  if (expected === '') {
    await expect
      .poll(async () => {
        const locator = output(page, label);
        return (await locator.count()) === 0 ? '' : (await locator.first().innerText()).trim();
      })
      .toBe('');
    return;
  }

  await expect(output(page, label)).toHaveCount(1);
  await expect.poll(async () => (await output(page, label).innerText()).trim()).toBe(expected);
}

async function chooseHash(page: Page, hash: string) {
  const sign = card(page, 'Sign');
  await sign.locator('.c-select-input').click();
  const option = page.locator('.c-select-dropdown-option:visible').getByText(hash, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(sign.locator('.c-select-input')).toHaveText(hash);
}

test.describe('Tool - RSA/DSA/ECDSA signer and verifier', () => {
  test('signs RSA text with every hash into its ASN.1 and SSH formats', async ({ page }) => {
    await page.goto('/rsa-ecdsa-signing');
    await page.getByLabel('Your text:', { exact: true }).fill(fixture.text);
    await page.getByLabel('Your private key:', { exact: true }).fill(fixture.rsa.privateKey);
    await expect(page.getByLabel('Your private key password:', { exact: true })).toHaveAttribute('type', 'password');

    const sign = card(page, 'Sign');
    for (const hash of ['sha1', 'sha256', 'sha512', 'sha384', 'md5'] as const) {
      const expectedSsh = sshSignature(hash);
      await chooseHash(page, hash);
      await expectOutput(page, 'ASN1 Signature:', fixture.rsa.asn1[hash]);
      await expectOutput(page, 'SSH Signature:', expectedSsh);

      if (expectedSsh !== '') {
        await expect(sign.locator('.c-alert')).toHaveCount(0);
      } else {
        await expect(sign.locator('.c-alert')).toContainText(
          `SSH signature format does not support hash algorithm ${hash}`,
        );
        await expect(sign.locator('.c-alert')).not.toContainText('Error while signing');
      }
    }
  });

  test('verifies valid signatures under every hash and reports invalid text, signatures and keys', async ({ page }) => {
    await page.goto('/rsa-ecdsa-signing');
    const verify = card(page, 'Verify');
    await page.getByLabel('Your text to verify:', { exact: true }).fill(fixture.text);
    await page.getByLabel('Public key:', { exact: true }).fill(fixture.rsa.publicKey);

    for (const hash of ['sha1', 'sha256', 'sha384', 'sha512', 'md5'] as const) {
      await page.getByLabel('Associated signature:', { exact: true }).fill(fixture.rsa.asn1[hash]);
      await expect(verify.locator('.n-alert')).toContainText('Signature verified');
      await expect(verify.locator('.n-alert')).toContainText('Signature is valid for the given text');
      await expect(verify.locator('.c-alert')).toHaveCount(0);
    }

    await page.getByLabel('Your text to verify:', { exact: true }).fill('pay 1000 to Mallory');
    await expect(verify.locator('.c-alert')).toContainText('Signature failed');
    await expect(verify.locator('.c-alert')).toContainText('Signature is NOT valid for the given text');
    await expect(verify.locator('.n-alert')).toHaveCount(0);

    await page.getByLabel('Your text to verify:', { exact: true }).fill(fixture.text);
    await page.getByLabel('Associated signature:', { exact: true }).fill('bm90IGEgc2lnbmF0dXJl');
    await expect(verify.locator('.c-alert')).toContainText('Signature failed');
    await expect(verify.locator('.n-alert')).toHaveCount(0);

    await page.getByLabel('Associated signature:', { exact: true }).fill(fixture.rsa.asn1.sha256);
    await expect(verify.locator('.n-alert')).toContainText('Signature verified');

    await page.getByLabel('Public key:', { exact: true }).fill('not a key');
    await expect(verify.locator('.c-alert')).toContainText('Error while verifying');
    await expect(verify.locator('.n-alert')).toHaveCount(0);
    await expect(verify.locator('.c-alert')).not.toContainText('Signature failed');

    await page.getByLabel('Public key:', { exact: true }).fill(fixture.rsa.publicKey);
    await expect(verify.locator('.n-alert')).toContainText('Signature verified');
    await expect(verify.locator('.c-alert')).toHaveCount(0);
  });

  test('signs ECDSA text, refuses SHA-1 and verifies the produced ASN.1 signature', async ({ page }) => {
    await page.goto('/rsa-ecdsa-signing');
    const sign = card(page, 'Sign');
    const verify = card(page, 'Verify');
    await page.getByLabel('Your text:', { exact: true }).fill(fixture.text);
    await page.getByLabel('Your private key:', { exact: true }).fill(fixture.ecdsa.privateKey);

    for (const hash of ['sha256', 'sha384', 'sha512'] as const) {
      await chooseHash(page, hash);
      await expect
        .poll(async () => {
          const locator = output(page, 'ASN1 Signature:');
          return (await locator.count()) === 0 ? '' : (await locator.first().innerText()).trim();
        })
        .toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
      const asn1 = (await output(page, 'ASN1 Signature:').innerText()).trim();
      expect(Buffer.from(asn1, 'base64')[0]).toBe(0x30);
      expect(createVerify(hash).update(fixture.text).verify(fixture.ecdsa.publicKey, asn1, 'base64')).toBe(true);

      const ssh = (await output(page, 'SSH Signature:').innerText()).trim();
      expect(ssh).toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
      expect(Buffer.from(ssh, 'base64').length).toBeGreaterThan(50);
      await expect(sign.locator('.c-alert')).toHaveCount(0);

      await page.getByLabel('Your text to verify:', { exact: true }).fill(fixture.text);
      await page.getByLabel('Associated signature:', { exact: true }).fill(asn1);
      await page.getByLabel('Public key:', { exact: true }).fill(fixture.ecdsa.publicKey);
      await expect(verify.locator('.n-alert')).toContainText('Signature verified');
      await expect(verify.locator('.c-alert')).toHaveCount(0);
    }

    await chooseHash(page, 'sha1');
    await expect(sign.locator('.c-alert')).toContainText('Error while signing');
    await expect(sign.locator('.c-alert')).toContainText('ECDSA keys cannot be signed with SHA-1 or MD5');
    await expectOutput(page, 'ASN1 Signature:', '');
    await expectOutput(page, 'SSH Signature:', '');

    await chooseHash(page, 'sha256');
    await expect(sign.locator('.c-alert')).toHaveCount(0);
    await expect
      .poll(async () => {
        const locator = output(page, 'ASN1 Signature:');
        return (await locator.count()) === 0 ? '' : (await locator.first().innerText()).trim();
      })
      .toMatch(/^[A-Za-z0-9+/]+={0,2}$/);
  });
});
