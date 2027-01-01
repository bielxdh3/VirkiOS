import { readFileSync } from 'node:fs';
import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const en = parse(readFileSync('locales/en.yml', 'utf8'));
const texts = (tool: string) => en.tools[tool].texts;
const join = (...lines: string[]) => lines.join('\n');

const area = (page: Page, nth = 0) => page.getByTestId('area-content').nth(nth);
const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({
    has: page.locator('.n-form-item-label').getByText(label, { exact: true }),
  });

async function shows(target: Locator, expected: string) {
  await expect
    .poll(async () => (await target.innerText()).replace(/\r/g, '').trim(), { timeout: 15000 })
    .toBe(expected);
}

async function chooseNativeSelect(page: Page, select: Locator, option: string) {
  await expect(page.locator('.n-base-select-menu:visible')).toHaveCount(0);
  await select.click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(option, { exact: true });
  if ((await entry.count()) === 0) {
    const list = menu.locator('.v-vl');
    if ((await list.count()) > 0) {
      await list.evaluate((element) => {
        (element as HTMLElement).scrollTop = 0;
      });
      await page.waitForTimeout(100);
      for (;;) {
        if ((await entry.count()) > 0) {
          break;
        }
        const moved = await list.evaluate((element) => {
          const target = element as HTMLElement;
          const before = target.scrollTop;
          target.scrollTop += Math.max(target.clientHeight, 40);
          return target.scrollTop !== before;
        });
        if (!moved) {
          break;
        }
        await page.waitForTimeout(50);
      }
    }
  }
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
  await expect(select.locator('.n-base-selection')).toContainText(option);
}

async function setCheckbox(page: Page, label: string, checked: boolean) {
  const checkbox = page.getByRole('checkbox', { name: label, exact: true });
  const current = (await checkbox.getAttribute('aria-checked')) === 'true';
  if (current !== checked) {
    await checkbox.click();
  }
  await expect(checkbox).toHaveAttribute('aria-checked', String(checked));
}

async function downloadText(button: Locator) {
  const downloadPromise = button.page().waitForEvent('download');
  await button.click();
  const download = await downloadPromise;
  const path = await download.path();
  if (!path) {
    throw new Error('The browser did not provide a download path');
  }
  return { filename: download.suggestedFilename(), content: readFileSync(path, 'utf8') };
}

test('picomatch-tester: reports the exact regex and per-line match for every option and invalid empty patterns', async ({
  page,
}) => {
  const tool = texts('picomatch-tester');
  await page.goto('/picomatch-tester');

  const pattern = page.getByPlaceholder(tool['placeholder-enter-a-glob-pattern-like-js']);
  const regex = formItem(page, tool['label-generated-regex']).locator('input');
  const batchInput = page.getByPlaceholder(tool['placeholder-enter-one-string-per-line']);
  const lines = page.locator('.batch-line');

  async function expectRegex(expected: string) {
    await expect(regex).toHaveValue(expected);
  }

  async function expectBatch(
    expected: { line: string; hit?: string; pre?: string; post?: string; noMatch?: boolean }[],
  ) {
    await expect(lines).toHaveCount(expected.length);
    for (const [index, item] of expected.entries()) {
      const line = lines.nth(index);
      await expect(line.locator('.diff-line')).toHaveText(item.line);
      if (item.noMatch || item.hit === undefined) {
        await expect(line.locator('.no-match')).toHaveText(item.line);
        await expect(line.locator('.hit')).toHaveCount(0);
      } else {
        await expect(line.locator('.hit')).toHaveText(item.hit);
        await expect(line.locator('.pre')).toHaveText(item.pre ?? '');
        await expect(line.locator('.post')).toHaveText(item.post ?? '');
        await expect(line.locator('.no-match')).toHaveCount(0);
      }
    }
  }

  await expect(pattern).toHaveValue('*.js');
  await expectBatch([
    { line: 'index.js', hit: 'index.js' },
    { line: 'foo.txt', noMatch: true },
    { line: 'src/app.js', noMatch: true },
    { line: 'README.md', noMatch: true },
  ]);
  await expectRegex('/^(?:(?!\\.)(?=.)[^/]*?\\.js\\/?)$/');

  await pattern.fill('');
  await expectRegex('Invalid pattern');
  await expect(page.locator('.n-alert')).toContainText('Invalid pattern: Expected a non-empty string');
  await expect(lines).toHaveCount(0);

  await pattern.fill('*.JS');
  await setCheckbox(page, tool['tag-case-insensitive'], true);
  await expectRegex('/^(?:(?!\\.)(?=.)[^/]*?\\.JS\\/?)$/i');
  await expectBatch([
    { line: 'index.js', hit: 'index.js' },
    { line: 'foo.txt', noMatch: true },
    { line: 'src/app.js', noMatch: true },
    { line: 'README.md', noMatch: true },
  ]);
  await pattern.fill('*.js');
  await setCheckbox(page, tool['tag-case-insensitive'], false);

  await batchInput.fill('.env.js\nsrc/app.js\nindex.js');
  await setCheckbox(page, tool['tag-match-dotfiles'], true);
  await expectRegex('/^(?:(?!(?:^|\\/)\\.{1,2}(?:\\/|$))(?=.)[^/]*?\\.js\\/?)$/');
  await expectBatch([
    { line: '.env.js', hit: '.env.js' },
    { line: 'src/app.js', noMatch: true },
    { line: 'index.js', hit: 'index.js' },
  ]);
  await setCheckbox(page, tool['tag-match-dotfiles'], false);

  await batchInput.fill('src/app.js\nindex.js');
  await setCheckbox(page, tool['tag-allows-glob-to-match-any-part-of-the-given-string-s'], true);
  await expectRegex('/(?:(?!\\.)(?=.)[^/]*?\\.js\\/?)/');
  await expectBatch([
    { line: 'src/app.js', pre: 'src/', hit: 'app.js', post: '' },
    { line: 'index.js', hit: 'index.js' },
  ]);
  await setCheckbox(page, tool['tag-allows-glob-to-match-any-part-of-the-given-string-s'], false);

  await batchInput.fill('index.js/\nindex.js');
  await setCheckbox(page, tool["tag-don-t-match-trailing-slashes-with-single-stars"], true);
  await expectRegex('/^(?:(?!\\.)(?=.)[^/]*?\\.js)$/');
  await expectBatch([
    { line: 'index.js/', noMatch: true },
    { line: 'index.js', hit: 'index.js' },
  ]);
  await setCheckbox(page, tool["tag-don-t-match-trailing-slashes-with-single-stars"], false);

  await pattern.fill('**');
  await batchInput.fill('src/app.js\nindex.js');
  await expectRegex('/^(?:(?!\\.)(?:(?:(?!(?:^|\\/)\\.).)*?)\\/?)$/');
  await expectBatch([
    { line: 'src/app.js', hit: 'src/app.js' },
    { line: 'index.js', hit: 'index.js' },
  ]);
  await setCheckbox(page, tool['tag-no-nested-directories-with-globstars'], true);
  await expectRegex('/^(?:(?!\\.)[^/]*?\\/?)$/');
  await expectBatch([
    { line: 'src/app.js', noMatch: true },
    { line: 'index.js', hit: 'index.js' },
  ]);
  await setCheckbox(page, tool['tag-no-nested-directories-with-globstars'], false);

  await pattern.fill('a?(z)');
  await batchInput.fill('a\naz\nabz');
  await expectRegex('/^(?:a(?:z)?)$/');
  await expectBatch([
    { line: 'a', hit: 'a' },
    { line: 'az', hit: 'az' },
    { line: 'abz', noMatch: true },
  ]);
  await setCheckbox(page, 'No Extglob (like +(a|b))', true);
  await expectRegex('/^(?:a[^/](z))$/');
  await expectBatch([
    { line: 'a', noMatch: true },
    { line: 'az', noMatch: true },
    { line: 'abz', hit: 'abz' },
  ]);
});

test('og-meta-generator: renders every metadata tag, twitter card and page schema', async ({ page }) => {
  const meta = en.tools['meta-tag-generator'];
  const tool = meta.texts;
  await page.goto('/og-meta-generator');

  const output = area(page);
  const websiteText = meta.website.text;
  const imageText = meta.image.text;
  const twitterText = meta.twitter.text;

  const baseOg = [
    '<!-- og meta -->',
    '<meta property="og:type" content="website" />',
  ];
  const defaultOutput = join(...baseOg, '', '<!-- twitter meta -->', '<meta name="twitter:card" content="summary_large_image" />');
  await shows(output, defaultOutput);

  await page.getByPlaceholder(websiteText['enter-the-title-of-your-website']).fill('Example Site');
  await page.getByPlaceholder(websiteText['enter-the-description-of-your-website']).fill('A social preview');
  await page.getByPlaceholder(websiteText['enter-the-url-of-your-website']).fill('https://example.com');
  await page.getByPlaceholder(imageText['the-url-of-your-website-social-image']).fill('https://example.com/cover.png');
  await page.getByPlaceholder(imageText['the-alternative-text-of-your-website-social-image']).fill('Cover image');
  await page.getByPlaceholder(imageText['width-in-px-of-your-website-social-image']).fill('1200');
  await page.getByPlaceholder(imageText['height-in-px-of-your-website-social-image']).fill('630');
  const placeholder = (text: string) => text.replaceAll("{'@'}", '@').replaceAll("{':'}", ':');
  await page
    .getByPlaceholder(placeholder(twitterText['the-name-of-the-twitter-account-of-the-site-ex-ittoolsdottech']))
    .fill('@example');
  await page
    .getByPlaceholder(placeholder(twitterText['the-name-of-the-twitter-account-of-the-creator-ex-cthmsst']))
    .fill('@writer');

  function siteOutput(type: string, card: string, extraOg: string[] = []) {
    return join(
      '<!-- og meta -->',
      `<meta property="og:type" content="${type}" />`,
      '<meta property="og:title" content="Example Site" />',
      '<meta property="og:description" content="A social preview" />',
      '<meta property="og:url" content="https://example.com" />',
      '<meta property="og:image" content="https://example.com/cover.png" />',
      '<meta property="og:image:alt" content="Cover image" />',
      '<meta property="og:image:width" content="1200" />',
      '<meta property="og:image:height" content="630" />',
      ...extraOg,
      '',
      '<!-- twitter meta -->',
      `<meta name="twitter:card" content="${card}" />`,
      '<meta name="twitter:site" content="@example" />',
      '<meta name="twitter:creator" content="@writer" />',
      '<meta name="twitter:title" content="Example Site" />',
      '<meta name="twitter:description" content="A social preview" />',
      '<meta name="twitter:image" content="https://example.com/cover.png" />',
      '<meta name="twitter:image:alt" content="Cover image" />',
    );
  }

  await shows(output, siteOutput('website', 'summary_large_image'));

  const cardSelect = page.locator('.n-select').nth(1);
  for (const [label, value] of [
    [twitterText['summary'], 'summary'],
    [twitterText['summary-with-large-image'], 'summary_large_image'],
    [meta['ies-lighting-guidelines'].texts['tag-application'], 'app'],
    [twitterText['player'], 'player'],
  ]) {
    await chooseNativeSelect(page, cardSelect, label);
    await shows(output, siteOutput('website', value));
  }
  await chooseNativeSelect(page, cardSelect, twitterText['summary-with-large-image']);

  const pageTypeSelect = page.locator('.n-select').nth(0);
  const pageTypes: { label: string; value: string; header: string; placeholder: string }[] = [
    {
      label: websiteText['article'],
      value: 'article',
      header: websiteText['article'],
      placeholder: meta.article.text['when-the-article-was-first-published'],
    },
    {
      label: websiteText['book'],
      value: 'book',
      header: tool['book'],
      placeholder: meta.book.text['who-wrote-this-book'],
    },
    {
      label: websiteText['profile'],
      value: 'profile',
      header: websiteText['profile'],
      placeholder: meta.profile.text['enter-the-first-name-of-the-person'],
    },
    {
      label: websiteText['song'],
      value: 'music.song',
      header: meta.musicSong.text['song-details'],
      placeholder: meta.musicSong.text['the-duration-of-the-song'],
    },
    {
      label: websiteText['music-album'],
      value: 'music.album',
      header: meta.musicAlbum.text['album-details'],
      placeholder: meta.musicAlbum.text['the-song-on-this-album'],
    },
    {
      label: websiteText['playlist'],
      value: 'music.playlist',
      header: meta.musicPlaylist.text['playlist-details'],
      placeholder: meta.musicAlbum.text['the-song-on-this-album'],
    },
    {
      label: websiteText['radio-station'],
      value: 'music.radio_station',
      header: meta.musicRadioStation.text['radio-station-details'],
      placeholder: meta.musicRadioStation.text['the-creator-of-this-radio-station'],
    },
    {
      label: websiteText['movie'],
      value: 'video.movie',
      header: meta.videoMovie.text['movie-details'],
      placeholder: meta.videoMovie.text['name-of-the-actress-actor'],
    },
    {
      label: websiteText['episode'],
      value: 'video.episode',
      header: meta.videoEpisode.text['video-episode-details'],
      placeholder: meta.videoEpisode.text['which-series-this-episode-belongs-to'],
    },
    {
      label: websiteText['tv-show'],
      value: 'video.tv_show',
      header: meta.videoTVShow.text['tv-show-details'],
      placeholder: meta.videoMovie.text['name-of-the-actress-actor'],
    },
    {
      label: websiteText['other-video'],
      value: 'video.other',
      header: meta.videoOther.text['other-video-details'],
      placeholder: meta.videoMovie.text['name-of-the-actress-actor'],
    },
  ];

  await chooseNativeSelect(page, pageTypeSelect, pageTypes[0]!.label);
  await expect(page.locator('.tool-content [mb-5px]').filter({ hasText: pageTypes[0]!.header })).toHaveText(
    pageTypes[0]!.header,
  );
  await page.getByPlaceholder(pageTypes[0]!.placeholder).fill('2026-01-02T03:04:05Z');
  await shows(
    output,
    siteOutput('article', 'summary_large_image', [
      '<meta property="og:article:published_time" content="2026-01-02T03:04:05Z" />',
    ]),
  );

  await chooseNativeSelect(page, pageTypeSelect, pageTypes[1]!.label);
  await expect(page.locator('.tool-content [mb-5px]').filter({ hasText: pageTypes[1]!.header })).toHaveText(
    pageTypes[1]!.header,
  );
  await expect(page.getByPlaceholder(pageTypes[0]!.placeholder)).toHaveCount(0);
  await page.getByPlaceholder(pageTypes[1]!.placeholder).fill('Ada Lovelace');
  await shows(
    output,
    siteOutput('book', 'summary_large_image', ['<meta property="og:book:author" content="Ada Lovelace" />']),
  );

  await chooseNativeSelect(page, pageTypeSelect, pageTypes[3]!.label);
  await expect(page.locator('.tool-content [mb-5px]').filter({ hasText: pageTypes[3]!.header })).toHaveText(
    pageTypes[3]!.header,
  );
  await page.getByPlaceholder(pageTypes[3]!.placeholder).fill('215');
  const musician = page.getByPlaceholder(meta.musicAlbum.text['the-musician-that-made-this-song']);
  await musician.fill('Queen');
  await shows(
    output,
    siteOutput('music.song', 'summary_large_image', [
      '<meta property="og:music:duration" content="215" />',
      '<meta property="og:music:musician" content="Queen" />',
    ]),
  );
  const musicianGroup = page.locator('.n-input-group').filter({ has: musician });
  await musicianGroup.locator('.n-dynamic-input-item__action button').nth(1).click();
  await expect(musician).toHaveCount(2);
  await musician.nth(1).fill('David Bowie');
  await shows(
    output,
    siteOutput('music.song', 'summary_large_image', [
      '<meta property="og:music:duration" content="215" />',
      '<meta property="og:music:musician" content="Queen" />',
      '<meta property="og:music:musician" content="David Bowie" />',
    ]),
  );

  for (const pageType of pageTypes.filter((pageType) => pageType.value !== 'music.song')) {
    await chooseNativeSelect(page, pageTypeSelect, pageType.label);
    await expect(page.locator('.tool-content [mb-5px]').filter({ hasText: pageType.header })).toHaveText(
      pageType.header,
    );
    await expect(page.getByPlaceholder(pageType.placeholder)).toBeVisible();
    await shows(output, siteOutput(pageType.value, 'summary_large_image'));
  }

  await chooseNativeSelect(page, pageTypeSelect, pageTypes[7]!.label);
  await expect(page.getByPlaceholder(pageTypes[7]!.placeholder)).toBeVisible();
  await shows(output, siteOutput('video.movie', 'summary_large_image'));
});

test('js-unobfuscator: deobfuscates code, unpacks and downloads bundles, and reports parse errors', async ({ page }) => {
  const tool = texts('js-unobfuscator');
  await page.goto('/js-unobfuscator');

  const input = page.getByPlaceholder(tool['placeholder-your-obfuscate-javascript-code']);
  const code = area(page, 0);
  const bundle = area(page, 1);

  await input.fill('foo()+=1; 1+1;');
  await shows(code, 'foo() += 1;\n2;');
  await shows(bundle, '');
  const codeDownload = await downloadText(
    formItem(page, tool['label-deobfuscated-code']).getByRole('button', {
      name: en.textareaCopyable.download,
      exact: true,
    }),
  );
  expect(codeDownload.filename).toBe('output.js');
  expect(codeDownload.content).toBe('foo() += 1;\n2;');
  await expect(formItem(page, tool['label-bundle']).getByRole('button')).toHaveCount(0);

  await input.fill(
    '(function (files, cache, entries) {})({ 1: [function (require, module, exports) { module.exports = 42; }, {}] }, {}, [1]);',
  );
  await shows(
    code,
    join(
      '(function (files, cache, entries) {})({',
      '  1: [function (require, module, exports) {',
      '    module.exports = 42;',
      '  }, {}]',
      '}, {}, [1]);',
    ),
  );
  await shows(bundle, join('// browserify bundle, entry: 1', '', '// index.js', 'module.exports = 42;'));
  const bundleDownload = await downloadText(
    formItem(page, tool['label-bundle']).getByRole('button', {
      name: en.textareaCopyable.download,
      exact: true,
    }),
  );
  expect(bundleDownload.filename).toBe('output.bundle.js');
  expect(bundleDownload.content).toBe('// browserify bundle, entry: 1\n\n// index.js\nmodule.exports = 42;');

  await input.fill('/*');
  await shows(code, join('/*', 'SyntaxError: Unterminated comment. (1:0)', '*/'));
  await shows(bundle, '');
});