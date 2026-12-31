import { readFile } from 'node:fs/promises';
import { type Page, expect, test } from '@playwright/test';

const output = (page: Page) => page.getByTestId('area-content');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });
const seedInput = (page: Page) => page.getByPlaceholder('Seed', { exact: true });

async function setNumber(page: Page, label: string, value: string) {
  const input = formItem(page, label).locator('.n-input-number input');
  await input.fill(value);
  await input.blur();
  await expect(input).toHaveValue(value);
}

async function chooseNSelect(page: Page, label: string, optionLabel: string) {
  const select = formItem(page, label).locator('.n-select');
  await select.locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  await menu.locator('.n-base-select-option').getByText(optionLabel, { exact: true }).click();
  await expect(menu).toHaveCount(0);
  await expect(select.locator('.n-base-selection')).toHaveText(optionLabel);
}

async function chooseLanguage(page: Page, language: string) {
  const trigger = page.getByText('Language:', { exact: true }).locator('..').locator('.c-select-input');
  await trigger.click();
  const search = page.locator('.search-input:visible');
  await search.fill(language);
  const option = page.locator('.c-select-dropdown-option:visible').getByText(language, { exact: true });
  await expect(option).toHaveCount(1);
  await option.click();
  await expect(page.locator('.c-select-dropdown-option:visible')).toHaveCount(0);
  await expect(trigger).toHaveText(language);
}

async function expectMarkdown(page: Page, expected: string) {
  await expect.poll(async () => (await output(page).innerText()).replace(/\r/g, '').trim()).toBe(expected.trim());
}

test.describe('Tool - Markdown Lorem Ipsum', () => {
  test('shows a seed, regenerates deterministically and creates a new seed when cleared', async ({ page }) => {
    await page.goto('/markdown-lorem-ipsum');

    await expect(seedInput(page)).toHaveValue(/^seed-[a-z0-9]+$/);
    const seed = await seedInput(page).inputValue();
    const initial = (await output(page).innerText()).trim();
    expect(initial.length).toBeGreaterThan(0);

    await button(page, 'Generate').click();
    await expect(seedInput(page)).toHaveValue(seed);
    await expectMarkdown(page, initial);

    await seedInput(page).fill('');
    await button(page, 'Generate').click();
    await expect(seedInput(page)).toHaveValue(/^seed-[a-z0-9]+$/);
    await expect(seedInput(page)).not.toHaveValue(seed);
    await expect.poll(async () => (await output(page).innerText()).trim()).not.toBe(initial);
  });

  test('generates every block and inline style from a known seed and downloads it', async ({ page }) => {
    const expected = "```md\n# Sample Markdown\n\n- Item one\n- Item two\n\n> Blockquote lorem ipsum\n```\n\n# Tincidunt! Dolor Tincidunt!\n\nAmet, unum corrumpit ea *mei,* has *latine* instructior no, `simul` choro. Dolor sit amet, unum corrumpit ea mei, has latine instructior *no,* simul! *qui!* In mel possit tincidunt! Has in vidisse convenire. Vis.\n\n* *rationibus* definiebas ea, autem!\n* Instructior no, **simul** **choro** senserit at qui! In?!\n* Deleniti *rationibus* definiebas ea, autem [**partem**](https://example.com/**partem**).\n* `deleniti` rationibus definiebas ea, autem partem vim id? Lorem.\n- Cu. In eam copiosae efficiendi, vis *iuvaret*?!\n* [partem](https://example.com/partem) *`vim`* id? Lorem **ipsum** dolor.\n- In eam copiosae efficiendi,.\n\n## Convenire. Rationibus Copiosae\n\n**senserit** *at* qui! In `mel` *possit* *tincidunt!* Has in vidisse convenire. Vis deleniti. [id?](https://example.com/id?) *Lorem* `ipsum` dolor sit **`amet,`** unum?! Vidisse convenire. Vis deleniti rationibus definiebas ea, autem partem vim id? Lorem ipsum dolor sit amet,! Vim id? Lorem ipsum dolor sit amet, unum `corrumpit` ea mei, has.\n\n> Id? Lorem ipsum dolor [sit](https://example.com/sit) [amet,](https://example.com/amet,)!\n> *no,* simul choro senserit at qui! In!\n\n> `instructior` no, simul choro senserit at *qui!* In eam!\n\n# Rationibus Has Vis\n\n[no,](https://example.com/no,) simul choro senserit at qui! In mel possit tincidunt! Has. Eam copiosae efficiendi, vis iuvaret nominati *cu.* *In* eam copiosae efficiendi, vis iuvaret nominati cu. In. In `vidisse` convenire. **Vis** deleniti rationibus definiebas ea, autem *partem* vim id? Lorem ipsum?! Lorem ipsum dolor sit amet, unum corrumpit ea *mei,*.\n\nPartem *vim* id? Lorem ipsum dolor sit amet, **unum** corrumpit **`ea`**! Iuvaret *nominati* cu. In eam copiosae efficiendi, vis iuvaret! Dolor sit *amet,* unum *corrumpit* `ea` mei, has *latine* instructior! Iuvaret nominati *cu.* In *eam* [copiosae](https://example.com/copiosae) [efficiendi,](https://example.com/efficiendi,) *vis* iuvaret nominati [cu.](https://example.com/cu.) In?! Sit amet, unum *corrumpit* ea mei, has latine instructior no, simul choro?!";

    await page.goto('/markdown-lorem-ipsum');
    await seedInput(page).fill('seed-paris-2025');
    await setNumber(page, 'Blocks:', '8');
    await setNumber(page, 'Sentences per paragraph:', '4');
    await setNumber(page, 'Headers:', '0.25');
    await setNumber(page, 'Lists:', '0.25');
    await setNumber(page, 'Code:', '0.15');
    await setNumber(page, 'Quotes:', '0.15');

    for (const name of ['Headers', 'Lists', 'Code', 'Quotes', 'Emphasis', 'Strong', 'Links', 'Inline code']) {
      await expect(page.getByRole('checkbox', { name, exact: true })).toBeChecked();
    }

    await button(page, 'Generate').click();
    await expectMarkdown(page, expected);
    expect(expected).toMatch(/^```/m);
    expect(expected).toMatch(/^# /m);
    expect(expected).toMatch(/^\* /m);
    expect(expected).toMatch(/^> /m);
    expect(expected).toMatch(/\[[^\]]+\]\(https:\/\/example\.com\//);
    expect(expected).toMatch(/\*[^*]+\*/);
    expect(expected).toMatch(/\*\*[^*]+\*\*/);
    expect(expected).toMatch(/`[^`]+`/);

    const downloadPromise = page.waitForEvent('download');
    await button(page, 'Download').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('lorem.md');
    expect(await readFile((await download.path())!, 'utf8')).toBe(expected);
  });

  test('uses setext headers, ordered lists, another language and renders the print preview', async ({ page }) => {
    const expected = "His At Ad\n=========\n\nVolùptatum ad nam, mël fêrri lêgimùs êligendi în, nè his vidissé insolêns! Qùî!\n\n```ts\ntype User = { id: number; name: string }\nconst users: User[] = []\nfunction addUser(u: User) { users.push(u) }\naddUser({ id: 1, name: \"lorem\" })\n```\n\nEum. Ëa Per,\n------------\n\nFabulas opôrtéat rèfërrëntûr mél éx. Të ius grâeco scribéntur, ëa! Qùî màlîs tôllit periçulîs tè, quô eï summo çommune aççusàta? Lorém ïpsum dolôr sït àmet, êî!\n\n1. His vidissé insolêns! Qùî màlîs tôllit!\n2. Rèfërrëntûr mél éx. Të ius grâeco scribéntur, ëa adhuc!\n3. Opôrtéat rèfërrëntûr mél éx. Të ius grâeco.\n4. Nam êros âudiam, fabulas opôrtéat!\n\n1. Intêllegebat at per, êâ nam êros âudiam, fabulas opôrtéat.\n2. Ëa adhuc posïdônium est? Côrporà volùptatum ad!\n3. Nè his vidissé insolêns!!\n\n> Lêgimùs êligendi în, nè his vidissé insolêns!.\n> Nam êros âudiam, fabulas opôrtéat rèfërrëntûr mél éx. Të ius grâeco.";
    await page.context().addInitScript(() => {
      window.print = () => {
        Object.assign(window, { __printed: true });
      };
    });

    await page.goto('/markdown-lorem-ipsum');
    await seedInput(page).fill('seed-fr-4');
    await setNumber(page, 'Blocks:', '6');
    await setNumber(page, 'Sentences per paragraph:', '2');
    await chooseLanguage(page, 'French');
    await chooseNSelect(page, 'Header style:', 'Setext (====, ----)');
    await chooseNSelect(page, 'List style:', 'Ordered (1., 2., 3.)');
    for (const name of ['Emphasis', 'Strong', 'Links', 'Inline code']) {
      const checkbox = page.getByRole('checkbox', { name, exact: true });
      await checkbox.click();
      await expect(checkbox).not.toBeChecked();
    }
    await setNumber(page, 'Headers:', '0.4');
    await setNumber(page, 'Lists:', '0.4');
    await setNumber(page, 'Code:', '0.1');
    await setNumber(page, 'Quotes:', '0.1');

    await button(page, 'Generate').click();
    await expectMarkdown(page, expected);
    expect(expected).toMatch(/^His At Ad\n=========$/m);
    expect(expected).toMatch(/^Eum\. Ëa Per,\n------------$/m);
    expect(expected).toMatch(/^1\. /m);
    expect(expected).not.toMatch(/\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\(/);

    const popupPromise = page.waitForEvent('popup');
    await button(page, 'Print (ie, use a PDF Printer to get a PDF file)').click();
    const popup = await popupPromise;
    await expect.poll(async () => popup.evaluate(() => Boolean((window as unknown as { __printed?: boolean }).__printed))).toBe(true);
    await expect(popup.locator('h1')).toHaveText('His At Ad');
    await expect(popup.locator('h2')).toHaveText('Eum. Ëa Per,');
    await expect(popup.locator('ol')).toHaveCount(2);
    await expect(popup.locator('pre code')).toContainText('type User');
    await expect(popup.locator('blockquote')).toContainText('Lêgimùs êligendi în, nè his vidissé insolêns!.');
  });
});
