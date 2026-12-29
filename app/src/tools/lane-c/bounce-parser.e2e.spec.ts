import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const tool = en.tools['bounce-parser'].texts;

test('bounce-parser: extracts a permanent recipient failure and distinguishes ordinary email', async ({ page }) => {
  await page.goto('/bounce-parser');
  const input = page.getByRole('textbox', { name: tool['label-bounce-email-textual-content'], exact: true });
  await input.fill(
    'This is the mail system at host mailer.example.test.\n\n' +
      "I'm sorry to have to inform you that your message could not\n" +
      "be delivered to one or more recipients. It's attached below.\n\n" +
      'For further assistance, please send mail to postmaster.\n\n' +
      'The mail system\n\n' +
      '<person@example.com>: host mx.example.test[203.0.113.25] said: 550 5.1.1\n' +
      '    <person@example.com>: Recipient address rejected: Address does not exist ' +
      '(in reply to RCPT TO command)\n',
  );

  await expect(page.getByText(tool['tag-this-mail-is-a-bounce-email'], { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: tool['label-recipient'], exact: true })).toHaveValue(
    'person@example.com',
  );
  await expect(page.getByRole('textbox', { name: tool['label-code'], exact: true })).toHaveValue('550/5.1.1');
  await expect(page.getByRole('textbox', { name: tool['label-host'], exact: true })).toHaveValue('mx.example.test');
  await expect(page.getByRole('textbox', { name: tool['label-ip'], exact: true })).toHaveValue('203.0.113.25');
  await expect(page.getByRole('textbox', { name: tool['label-port'], exact: true })).toHaveValue('25');

  await input.fill('From: help@example.com\nSubject: Account ready\n\nYour account is ready to use.\n');
  await expect(page.getByText(tool['tag-this-mail-is-not-a-bounce-email'], { exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: tool['label-recipient'], exact: true })).toHaveCount(0);
});
