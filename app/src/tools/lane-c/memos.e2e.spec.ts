import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import MarkdownIt from 'markdown-it';

// Route -> English source file. The expected screen content is that file, block by block.
const memos: Record<string, string> = {
  'common-regex-memo': 'common-regex-memo/common-regex.md',
  'css-selectors-memo': 'css-selectors-memo/css-selectors.md',
  'docker-compose-memo': 'docker-compose-memo/docker-compose.md',
  'dockerfile-memo': 'dockerfile-memo/dockerfile.md',
  'docker-memo': 'docker-memo/docker.md',
  'docker-swarm-memo': 'docker-swarm-memo/docker-swarm.md',
  'git-memo': 'git-memo/git-memo.content.md',
  'git-semantic-commit-memo': 'git-semantic-commit-memo/git-sem.memo.md',
  'k8s-memo': 'k8s-memo/k8s-memo.content.md',
  'markdown-cheatsheet': 'markdown-cheatsheet/md-memo.content.md',
  'nano-memo': 'nano-memo/nano-memo.content.md',
  'nginx-memo': 'nginx-memo/nginx-memo.content.md',
  'powershell-memo': 'powershell-memo/powershell-memo.content.md',
  'regex-memo': 'regex-memo/regex-memo.content.md',
  'rj45-memo': 'rj45-memo/rj45-memo.content.md',
  'screen-memo': 'screen-memo/screen-memo.content.md',
  'sed-memo': 'sed-memo/sed.md',
  'tmux-memo': 'tmux-memo/tmux-memo.content.md',
  'vim-memo': 'vim-memo/vim-memo.content.md',
  'xpath-memo': 'xpath-memo/xpath.md',
  'zellij-memo': 'zellij-memo/zellij-memo.content.md',
};

// Same settings unplugin-vue-markdown builds the pages with.
const markdown = new MarkdownIt({ html: true, linkify: true, typographer: true });
const blocks = 'h1, h2, h3, h4, h5, h6, p, li, th, td, pre';

for (const [route, file] of Object.entries(memos)) {
  test(`${route} shows every block of its source document`, async ({ page }) => {
    const source = readFileSync(`src/tools/${file}`, 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');
    await page.goto(`/${route}`);

    const expected = await page.evaluate(
      ([html, selector]) =>
        Array.from(new DOMParser().parseFromString(html, 'text/html').querySelectorAll(selector), (node) =>
          node.textContent!.replace(/\s+/g, ' ').trim()),
      // The HTML parser drops rows outside a real table, so the Naive UI table tag is read as one.
      [markdown.render(source).replace(/<(\/?)n-table\b/g, '<$1table'), blocks],
    );
    expect(expected.length).toBeGreaterThan(5);

    await expect
      .poll(() =>
        page
          .locator('.markdown-body')
          .locator(blocks)
          .evaluateAll((nodes) => nodes.map((node) => node.textContent!.replace(/\s+/g, ' ').trim())))
      .toEqual(expected);
  });
}
