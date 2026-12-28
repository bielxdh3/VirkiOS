import { type Page, expect, test } from '@playwright/test';

const onePartIntro = `The total length of text I want to send you is too large to send in a single message.
I will now send you the text, and will follow this rule:

[START PART 1/1]
This content will be part 1 out of 1.
[END PART 1/1]

Then you will answer: "Received part 1/1"
Note: When I tell you "ALL PARTS SENT", then you can process all messages and answer my requests.`;

const onePartPrompt = `[START PART 1/1]
Good morning.
[END PART 1/1]
ALL PARTS SENT. You may now continue processing requests`;

const twoPartsIntro = `The total length of text I want to send you is too large to send in a single message.
I will now send you the text, and will follow this rule:

[START PART 1/2]
This content will be part 1 out of 2.
[END PART 1/2]

Then you will answer: "Received part 1/2"
Note: When I tell you "ALL PARTS SENT", then you can process all messages and answer my requests.`;

const firstPromptPart = `[START PART 1/2]
alpha
[END PART 1/2]
Reply with "Received part 1/2". Remember, do not reply anything else yet and wait for next part.`;

const secondPromptPart = `[START PART 2/2]
beta
[END PART 2/2]
ALL PARTS SENT. You may now continue processing requests`;

const displayedPrompts = (page: Page) => page.getByTestId('area-content');

test('ai-prompt-splitter: shows the exact intro and prompt with the default chunk size', async ({ page }) => {
  await page.goto('/ai-prompt-splitter');
  await expect(
    page.getByRole('spinbutton', { name: 'Character length for each chunk', exact: true }),
  ).toHaveValue('1024');
  await page.getByRole('textbox', { name: 'Full Prompt', exact: true }).fill('Good morning.');

  const outputs = displayedPrompts(page);
  await expect(outputs).toHaveCount(2);
  await expect
    .poll(async () => (await outputs.allInnerTexts()).map((value) => value.trim()))
    .toEqual([onePartIntro, onePartPrompt]);
});

test('ai-prompt-splitter: splits a prompt into exact chunks at the selected length', async ({ page }) => {
  await page.goto('/ai-prompt-splitter');
  await page.getByRole('textbox', { name: 'Full Prompt', exact: true }).fill('alpha beta');
  const splitLength = page.getByRole('spinbutton', { name: 'Character length for each chunk', exact: true });
  await splitLength.fill('5');
  await splitLength.blur();

  const outputs = displayedPrompts(page);
  await expect(outputs).toHaveCount(3);
  await expect
    .poll(async () => (await outputs.allInnerTexts()).map((value) => value.trim()))
    .toEqual([twoPartsIntro, firstPromptPart, secondPromptPart]);
});

test('ai-prompt-splitter: explains that the prompt cannot be empty', async ({ page }) => {
  await page.goto('/ai-prompt-splitter');
  const prompt = page.getByRole('textbox', { name: 'Full Prompt', exact: true });
  await prompt.fill('not empty');
  await prompt.fill('');
  await prompt.blur();

  await expect(page.getByText('Prompt must not be empty', { exact: true })).toBeVisible();
});
