import { type Page, expect, test } from '@playwright/test';

const output = (page: Page) =>
  page
    .locator('.n-form-item')
    .filter({ has: page.getByText('Your meta tags', { exact: true }) })
    .getByTestId('area-content');
const fieldGroup = (page: Page, label: string) =>
  page
    .locator('.n-input-group')
    .filter({ has: page.locator('.n-input-group-label').getByText(label, { exact: true }) });

async function readOutput(page: Page) {
  if ((await output(page).count()) === 0) {
    return '';
  }
  return (await output(page).first().innerText()).trim();
}

function metaLines(text: string) {
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean);
}

async function expectMetaLine(page: Page, expected: string) {
  await expect
    .poll(async () => metaLines(await readOutput(page)))
    .toContain(expected);
}

async function expectNoMetaFragment(page: Page, fragment: string) {
  await expect
    .poll(async () => metaLines(await readOutput(page)).filter(line => line.includes(fragment)))
    .toEqual([]);
}

async function expectWholeOutput(page: Page, expected: string) {
  await expect.poll(async () => readOutput(page)).toBe(expected);
}

async function fillInput(page: Page, label: string, value: string) {
  const group = fieldGroup(page, label);
  await expect(group).toBeVisible();
  const input = group.locator('input').first();
  await input.fill(value);
  await input.blur();
}

async function choose(page: Page, label: string, option: string) {
  const group = fieldGroup(page, label);
  await expect(group).toBeVisible();
  await group.locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  for (let step = 0; step < 40 && (await entry.count()) === 0; step++) {
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(30);
  }
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(group.locator('.n-base-selection')).toContainText(option);
}

async function fillMultiple(page: Page, label: string, values: string[]) {
  const group = fieldGroup(page, label);
  await expect(group).toBeVisible();
  const rows = group.locator('.n-dynamic-input-item');
  await expect(rows).toHaveCount(1);

  for (const [index, value] of values.entries()) {
    if (index > 0) {
      await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(1).click();
      await expect(rows).toHaveCount(index + 1);
    }
    const input = rows.nth(index).locator('input').first();
    await input.fill(value);
    await input.blur();
  }
}

test.describe('Tool - Open Graph meta tag generator', () => {
  test('renders standard content attributes for the default website metadata', async ({ page }) => {
    await page.goto('/og-meta-generator');

    await expectWholeOutput(
      page,
      [
        '<!-- og meta -->',
        '<meta property="og:type" content="website" />',
        '',
        '<!-- twitter meta -->',
        '<meta name="twitter:card" content="summary_large_image" />',
      ].join('\n'),
    );
  });

  test('escapes attribute values and emits every Open Graph and Twitter field', async ({ page }) => {
    await page.goto('/og-meta-generator');

    await fillInput(page, 'Title', 'VirkiOS & "Tools" <beta>');
    await fillInput(page, 'Description', 'Open <Graph> & "social"');
    await fillInput(page, 'Page URL', 'https://example.com/a?x=1&y=2');
    await fillInput(page, 'Image url', 'https://cdn.example.com/preview.png?w=1&q=2');
    await fillInput(page, 'Image alt', 'Preview "image" & <icon>');
    await fillInput(page, 'Width', '1200');
    await fillInput(page, 'Height', '630');
    await fillInput(page, 'Site account', '@virki_site');
    await fillInput(page, 'Creator acc.', '@virki_creator');

    const expectedLines = [
      '<meta property="og:type" content="website" />',
      '<meta property="og:title" content="VirkiOS &amp; &quot;Tools&quot; &lt;beta&gt;" />',
      '<meta property="og:description" content="Open &lt;Graph&gt; &amp; &quot;social&quot;" />',
      '<meta property="og:url" content="https://example.com/a?x=1&amp;y=2" />',
      '<meta property="og:image" content="https://cdn.example.com/preview.png?w=1&amp;q=2" />',
      '<meta property="og:image:alt" content="Preview &quot;image&quot; &amp; &lt;icon&gt;" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      '<meta name="twitter:card" content="summary_large_image" />',
      '<meta name="twitter:site" content="@virki_site" />',
      '<meta name="twitter:creator" content="@virki_creator" />',
      '<meta name="twitter:title" content="VirkiOS &amp; &quot;Tools&quot; &lt;beta&gt;" />',
      '<meta name="twitter:description" content="Open &lt;Graph&gt; &amp; &quot;social&quot;" />',
      '<meta name="twitter:image" content="https://cdn.example.com/preview.png?w=1&amp;q=2" />',
      '<meta name="twitter:image:alt" content="Preview &quot;image&quot; &amp; &lt;icon&gt;" />',
    ];

    for (const line of expectedLines) {
      await expectMetaLine(page, line);
    }

    await expectNoMetaFragment(page, ' value="');
    await expect(page.locator('img')).toHaveCount(0);

    for (const [option, value] of [
      ['Summary', 'summary'],
      ['Summary with large image', 'summary_large_image'],
      ['Application', 'app'],
      ['Player', 'player'],
    ]) {
      await choose(page, 'Card type', option);
      await expectMetaLine(page, `<meta name="twitter:card" content="${value}" />`);
    }
  });

  test('shows and clears schema fields for every page type', async ({ page }) => {
    await page.goto('/og-meta-generator');

    const cases: {
      option: string;
      type: string;
      field?: string;
      value?: string;
      property?: string;
      output?: string;
    }[] = [
      { option: 'Website', type: 'website' },
      {
        option: 'Article',
        type: 'article',
        field: 'Publishing date',
        value: '2026-01-02T03:04:05Z',
        property: 'article:published_time',
        output: '2026-01-02T03:04:05Z',
      },
      {
        option: 'Book',
        type: 'book',
        field: 'ISBN',
        value: '978-0-306-40615-7',
        property: 'book:isbn',
        output: '978-0-306-40615-7',
      },
      {
        option: 'Profile',
        type: 'profile',
        field: 'First name',
        value: 'Ada',
        property: 'profile:first_name',
        output: 'Ada',
      },
      {
        option: 'Song',
        type: 'music.song',
        field: 'Duration',
        value: '245',
        property: 'music:duration',
        output: '245',
      },
      {
        option: 'Music album',
        type: 'music.album',
        field: 'Song',
        value: 'Album Track',
        property: 'music:song',
        output: 'Album Track',
      },
      {
        option: 'Playlist',
        type: 'music.playlist',
        field: 'Creator',
        value: 'Curator',
        property: 'music:creator',
        output: 'Curator',
      },
      {
        option: 'Radio station',
        type: 'music.radio_station',
        field: 'Creator',
        value: 'Station',
        property: 'music:creator',
        output: 'Station',
      },
      {
        option: 'Movie',
        type: 'video.movie',
        field: 'Tag',
        value: 'cinema',
        property: 'video:tag',
        output: 'cinema',
      },
      {
        option: 'Episode',
        type: 'video.episode',
        field: 'Series',
        value: 'Season 1',
        property: 'video:series',
        output: 'Season 1',
      },
      {
        option: 'TV Show',
        type: 'video.tv_show',
        field: 'Tag',
        value: 'show',
        property: 'video:tag',
        output: 'show',
      },
      {
        option: 'Other video',
        type: 'video.other',
        field: 'Tag',
        value: 'other',
        property: 'video:tag',
        output: 'other',
      },
      { option: 'Website', type: 'website' },
    ];

    for (const item of cases) {
      await choose(page, 'Page type', item.option);
      await expectMetaLine(page, `<meta property="og:type" content="${item.type}" />`);

      if (item.field && item.value && item.property && item.output) {
        await expect(fieldGroup(page, item.field)).toBeVisible();
        await fillInput(page, item.field, item.value);
        await expectMetaLine(page, `<meta property="og:${item.property}" content="${item.output}" />`);
      }
    }

    await choose(page, 'Page type', 'Article');
    await fillInput(page, 'Publishing date', '2026-02-03');
    await expectMetaLine(page, '<meta property="og:article:published_time" content="2026-02-03" />');

    await choose(page, 'Page type', 'Book');
    await expectNoMetaFragment(page, 'og:article:published_time');
    await fillInput(page, 'ISBN', '1234');
    await expectMetaLine(page, '<meta property="og:book:isbn" content="1234" />');

    await choose(page, 'Page type', 'Profile');
    await expectNoMetaFragment(page, 'og:book:isbn');
    await fillInput(page, 'First name', 'Grace');
    await expectMetaLine(page, '<meta property="og:profile:first_name" content="Grace" />');

    await choose(page, 'Page type', 'Website');
    await expectNoMetaFragment(page, 'og:profile:first_name');
    await expectMetaLine(page, '<meta property="og:type" content="website" />');
  });

  test('generates repeated tags for dynamic input fields', async ({ page }) => {
    await page.goto('/og-meta-generator');

    await choose(page, 'Page type', 'Song');
    await fillMultiple(page, 'Musician', ['Alice', 'Bob & "Carol"']);

    await expectMetaLine(page, '<meta property="og:music:musician" content="Alice" />');
    await expectMetaLine(page, '<meta property="og:music:musician" content="Bob &amp; &quot;Carol&quot;" />');
  });
});