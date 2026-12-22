import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(appRoot, 'artifacts', 'subapp-chrome');
const baseUrl = (process.env.SUBAPP_SCREENSHOT_BASE_URL || 'http://127.0.0.1:8473').replace(/\/$/, '');
const tools = [
  { name: 'pdf-multi-tool', path: '/pdf/pdf-multi-tool', title: 'Organizador de PDF', pageTitle: 'Organizador de PDF - Virki OS' },
  { name: 'pdf-merge', path: '/pdf/merge-pdf', title: 'Juntar PDF', expectedPath: '/pdf-concat' },
  { name: 'whisper', path: '/whisper/', title: 'Transcrição de áudio' },
  { name: 'cyberchef', path: '/cyberchef/', title: 'CyberChef' },
  { name: 'omnitools-image-editor', path: '/omni/image-generic/editor', title: 'Editor de imagens' },
];
const viewports = [
  { name: 'desktop-1280x800', viewport: { width: 1280, height: 800 } },
  { name: 'mobile-375x812', viewport: { width: 375, height: 812 } },
];

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch({ headless: true });

try {
  for (const tool of tools) {
    for (const size of viewports) {
      const mobileWhisper = tool.name === 'whisper' && size.name === 'mobile-375x812';
      const context = await browser.newContext({
        viewport: size.viewport,
        screen: mobileWhisper ? size.viewport : undefined,
        deviceScaleFactor: 1,
        locale: 'pt-BR',
        isMobile: mobileWhisper,
        hasTouch: mobileWhisper,
      });
      await context.addInitScript(() => {
        try {
          window.localStorage.setItem('locale', 'pt');
        } catch {
          // The page uses its browser language if storage is unavailable.
        }
      });
      const page = await context.newPage();
      const response = await page.goto(`${baseUrl}${tool.path}`, {
        waitUntil: 'domcontentloaded',
        timeout: tool.name === 'cyberchef' ? 120_000 : 60_000,
      });
      assert.equal(response?.status(), 200, `${tool.path} should return HTTP 200`);
      if (tool.name === 'whisper') {
        assert.equal(await page.evaluate(() => document.characterSet), 'UTF-8', 'Whisper should be served as UTF-8 in Chromium');
        if (size.name === 'mobile-375x812') {
          const mobileViewport = await page.evaluate(() => ({
            content: document.querySelector('meta[name="viewport"]')?.getAttribute('content'),
            layoutWidth: window.innerWidth,
            screenWidth: window.screen.width,
            visualWidth: window.visualViewport?.width,
            devicePixelRatio: window.devicePixelRatio,
            mobileMedia: window.matchMedia('(max-width: 640px)').matches,
          }));
          assert.equal(mobileViewport.content, 'width=device-width, initial-scale=1');
          assert.equal(mobileViewport.screenWidth, 375, `Whisper should use the 375 px mobile screen: ${JSON.stringify(mobileViewport)}`);
          assert.equal(mobileViewport.visualWidth, 375, `Whisper should honor the 375 px visual viewport: ${JSON.stringify(mobileViewport)}`);
          assert.equal(mobileViewport.mobileMedia, true, 'Whisper should apply its mobile header rules');
        }
        const modelPicker = page.locator('[data-vk-file-picker="model"]');
        const audioPicker = page.locator('[data-vk-file-picker="audio"]');
        for (const [picker, accessibleName] of [
          [modelPicker, 'Escolher arquivo de modelo'],
          [audioPicker, 'Escolher arquivo de áudio'],
        ]) {
          const text = (await picker.innerText()).replace(/\s+/g, ' ');
          assert.match(text, /Nenhum arquivo selecionado/);
          assert.doesNotMatch(text, /\bChoose File\b|\bNo file chosen\b/i);
          const input = picker.locator('input[type="file"]');
          assert.equal(await input.getAttribute('aria-label'), accessibleName);
          assert.equal(
            await input.evaluate((element) => {
              element.focus();
              return document.activeElement === element;
            }),
            true,
            `${accessibleName} should remain keyboard-focusable`,
          );
        }
        assert.match(await modelPicker.innerText(), /Escolher arquivo de modelo/);
        assert.match(await audioPicker.innerText(), /Escolher arquivo de áudio/);
        if (size.name === 'desktop-1280x800') {
          await page.evaluate(() => {
            // The pinned upstream hides the model input after loading; simulate that state without loading a model in CI.
            window.loadFile = () => {
              document.getElementById('whisper-file').style.display = 'none';
            };
            window.loadAudio = () => {};
          });
          for (const [picker, filename, mimeType, hiddenAfterSelection] of [
            [modelPicker, 'modelo-teste.bin', 'application/octet-stream', true],
            [audioPicker, 'audio-teste.wav', 'audio/wav', false],
          ]) {
            const input = picker.locator('input[type="file"]');
            const filenameLabel = picker.locator('.vk-file-picker-name');
            await input.setInputFiles({ name: filename, mimeType, buffer: Buffer.from('fixture') });
            assert.equal(await filenameLabel.textContent(), filename);
            if (hiddenAfterSelection) {
              await picker.waitFor({ state: 'hidden' });
              assert.equal(await picker.evaluate((element) => element.hidden), true);
            } else {
              assert.equal(await picker.isVisible(), true);
            }
            await input.setInputFiles([]);
            assert.equal(await filenameLabel.textContent(), 'Nenhum arquivo selecionado');
          }
          await modelPicker.locator('input[type="file"]').evaluate((input) => {
            input.style.display = '';
          });
          await modelPicker.waitFor({ state: 'visible' });
          assert.match(await modelPicker.innerText(), /Escolher arquivo de modelo/);
        }
      }

      if (tool.expectedPath) {
        assert.equal(new URL(page.url()).pathname, tool.expectedPath, `${tool.path} should redirect to the native tool`);
        const backButton = page.locator('[data-test="back"]');
        await backButton.waitFor({ state: 'visible', timeout: 60_000 });
        assert.match(await backButton.innerText(), /Voltar/i, `${tool.name} should show the Virki back action`);
        await page.getByRole('heading', { name: tool.title, exact: true }).waitFor({ state: 'visible', timeout: 60_000 });
        assert.equal(await page.locator('#vk-subapp-header').count(), 0, `${tool.name} should render native Virki chrome`);
        assert.equal(
          await page.locator('a[href^="https://www.bentopdf.com"]').count(),
          0,
          `${tool.name} should not show BentoPDF site navigation`,
        );
        if (tool.name === 'pdf-merge') {
          const uploadText = (await page.locator('[data-test="file-upload"]').innerText()).replace(/\s+/g, ' ');
          assert.match(uploadText, /Selecionar arquivos/, 'the native PDF upload action should be localized');
          assert.doesNotMatch(uploadText, /\bBrowse files\b|\bor\b/i, 'the native PDF upload action should not show English labels');
        }
      } else {
        const header = page.locator('#vk-subapp-header');
        await header.waitFor({ state: 'visible', timeout: 60_000 });
        if (tool.title) {
          await page.waitForFunction(
            (expected) => document.getElementById('vk-subapp-current-tool')?.textContent?.trim() === expected,
            tool.title,
            { timeout: 60_000 },
          );
        }
        if (tool.pageTitle) {
          await page.waitForFunction((expected) => document.title === expected, tool.pageTitle, { timeout: 60_000 });
          assert.equal(await page.title(), tool.pageTitle, `${tool.name} document title should be localized`);
        }
        if (tool.name === 'cyberchef') {
          await page.waitForFunction(() => {
            const categories = document.getElementById('categories');
            const panes = ['operations', 'recipe', 'input', 'output'].map((id) => document.getElementById(id));
            return categories?.children.length > 0 && (window.innerWidth <= 640 || panes.every((pane) => {
              const bounds = pane?.getBoundingClientRect();
              return bounds && bounds.width > 80 && bounds.height > 80;
            }));
          }, undefined, { timeout: 60_000 });
          await page.waitForFunction(() =>
            document.documentElement.lang === 'pt-BR'
              && document.querySelector('#operations')?.getAttribute('aria-label') === 'Operações'
              && document.querySelector('#recipe')?.getAttribute('aria-label') === 'Receita'
              && document.querySelector('#input')?.getAttribute('aria-label') === 'Entrada'
              && document.querySelector('#output')?.getAttribute('aria-label') === 'Saída',
          undefined, { timeout: 30_000 });
          assert.match(await page.locator('#operations > .title').innerText(), /Operações/);
          assert.equal(await page.locator('#search').getAttribute('placeholder'), 'Pesquisar...');
          assert.equal(await page.locator('#search').getAttribute('aria-label'), 'Pesquisar operações');
          assert.match(await page.locator('#auto-bake-label').innerText(), /Processamento automático/);
          await page.waitForFunction(() => {
            const categories = document.querySelector('#categories')?.innerText || '';
            return ['Redes', 'Data / hora', 'Outros'].every((label) => categories.includes(label));
          }, undefined, { timeout: 30_000 });
          const categoryText = await page.locator('#categories').innerText();
          assert.doesNotMatch(categoryText, /\bNetworking\b|\bDate \/ Time\b|\bOther\b/);
          if (size.name === 'mobile-375x812') {
            const operationSearch = page.locator('#search');
            for (const [operation, label] of [
              ['To Base64', 'Codificar para Base64'],
              ['From Base64', 'Decodificar de Base64'],
              ['To Hex', 'Converter para hexadecimal'],
            ]) {
              await operationSearch.fill(operation);
              await operationSearch.press('Enter');
              await page.waitForFunction(({ operation, label }) =>
                [...document.querySelectorAll('#search-results li.operation')].some((element) =>
                  element.getAttribute('data-vk-operation') === operation
                    && element.querySelector('.vk-op-label')?.textContent.trim() === label,
                ),
              { operation, label },
              { timeout: 10_000 });
            }
            await operationSearch.fill('');
            await operationSearch.press('Enter');
          }
          if (size.name === 'desktop-1280x800') {
            const controlsLayout = await page.evaluate(() => {
              const controls = document.getElementById('controls-content');
              const recipe = document.getElementById('recipe');
              const autoBake = document.getElementById('auto-bake-label');
              const recipeBounds = recipe?.getBoundingClientRect();
              const autoBakeBounds = autoBake?.getBoundingClientRect();
              return {
                flexWrap: controls ? getComputedStyle(controls).flexWrap : null,
                controlsFit: Boolean(controls && controls.scrollWidth <= controls.clientWidth + 1),
                autoBakeFits: Boolean(recipeBounds && autoBakeBounds && autoBakeBounds.right <= recipeBounds.right + 1),
              };
            });
            assert.ok(
              controlsLayout.flexWrap === 'wrap' && controlsLayout.controlsFit && controlsLayout.autoBakeFits,
              `CyberChef desktop controls should stay within the resizable recipe pane: ${JSON.stringify(controlsLayout)}`,
            );
          }
          await page.waitForFunction(() =>
            document.querySelector('#input-text .cm-status-bar')?.textContent?.includes('Bytes brutos')
              && document.querySelector('#output-text .cm-status-bar')?.textContent?.includes('Bytes brutos'),
          undefined,
          { timeout: 30_000 });
          const inputStatusBar = page.locator('#input-text .cm-status-bar');
          const outputStatusBar = page.locator('#output-text .cm-status-bar');
          assert.match(await inputStatusBar.innerText(), /Bytes brutos/);
          assert.doesNotMatch(await inputStatusBar.innerText(), /\bRaw Bytes\b/);
          assert.match(await outputStatusBar.innerText(), /Bytes brutos/);
          assert.doesNotMatch(await outputStatusBar.innerText(), /\bRaw Bytes\b/);
          if (size.name === 'desktop-1280x800') {
            const inputEditor = page.locator('#input-text .cm-content');
            await inputEditor.fill('Raw Bytes');
            assert.equal((await inputEditor.innerText()).trim(), 'Raw Bytes', 'literal editor content should not be translated');
            await inputEditor.fill('');
          }
          for (const accessibleName of [
            'Abrir arquivo como entrada',
            'Salvar receita',
            'Processar receita',
            'Copiar saída para a área de transferência',
          ]) {
            assert.equal(
              await page.getByRole('button', { name: accessibleName, exact: true }).count(),
              1,
              `CyberChef should expose the Portuguese accessible name "${accessibleName}"`,
            );
          }
          const saveDialog = page.locator('#save-modal');
          await page.getByRole('button', { name: 'Salvar receita', exact: true }).click();
          await saveDialog.waitFor({ state: 'visible' });
          assert.equal(await saveDialog.locator('.modal-title').innerText(), 'Salvar receita');
          assert.equal(await saveDialog.locator('label[for="save-name"]').innerText(), 'Nome da receita');
          assert.match(await saveDialog.locator('#save-button').innerText(), /^Salvar$/i);
          assert.match(await saveDialog.locator('.modal-footer button[data-dismiss="modal"]').nth(1).innerText(), /^Concluído$/i);
          assert.match(await saveDialog.innerText(), /Formato Chef/i);
          assert.match(await saveDialog.innerText(), /JSON limpo/i);
          assert.match(await saveDialog.innerText(), /JSON compacto/i);
          assert.match(await saveDialog.innerText(), /Link direto[\s\S]*Incluir receita[\s\S]*Incluir entrada/);
          await saveDialog.locator('#save-name').fill('Save');
          assert.equal(await saveDialog.locator('#save-name').inputValue(), 'Save', 'a user-entered recipe name should remain unchanged');
          assert.equal(await saveDialog.getByRole('button', { name: 'Concluído', exact: true }).count(), 1);
          await saveDialog.getByRole('button', { name: 'Concluído', exact: true }).click();
          await saveDialog.waitFor({ state: 'hidden' });

          const loadDialog = page.locator('#load-modal');
          await page.getByRole('button', { name: 'Carregar receita', exact: true }).click();
          await loadDialog.waitFor({ state: 'visible' });
          assert.equal(await loadDialog.locator('.modal-title').innerText(), 'Carregar receita');
          assert.equal(await loadDialog.locator('label[for="load-name"]').innerText(), 'Nome da receita');
          assert.equal(await loadDialog.locator('label[for="load-text"]').innerText(), 'Receita');
          assert.match(await loadDialog.locator('#load-button').innerText(), /^Carregar$/i);
          assert.match(await loadDialog.locator('#load-delete-button').innerText(), /^Excluir$/i);
          assert.match(await loadDialog.getByRole('button', { name: 'Cancelar', exact: true }).innerText(), /^Cancelar$/i);
          await loadDialog.locator('#load-name').evaluate((select) => select.add(new Option('Save', 'tdd-save')));
          await loadDialog.locator('#load-text').fill('Recipe name');
          await page.waitForTimeout(0);
          assert.equal(await loadDialog.locator('#load-name option[value="tdd-save"]').innerText(), 'Save', 'a saved recipe name should remain unchanged');
          assert.equal(await loadDialog.locator('#load-text').inputValue(), 'Recipe name', 'recipe text should remain unchanged');
          assert.equal(await loadDialog.getByRole('button', { name: 'Cancelar', exact: true }).count(), 1);
          const loadHelp = loadDialog.locator('.bmd-help');
          assert.match(await loadHelp.nth(0).textContent(), /armazenamento local[\s\S]*menu suspenso/);
          assert.match(await loadHelp.nth(1).textContent(), /Carregue sua receita colando-a nesta caixa/);
          await loadDialog.getByRole('button', { name: 'Cancelar', exact: true }).click();
          await loadDialog.waitFor({ state: 'hidden' });

          if (size.name === 'desktop-1280x800') {
            const maximizeOutput = page.locator('#maximise-output');
            await page.waitForFunction(() => document.getElementById('maximise-output')?.getAttribute('aria-label') === 'Maximizar painel de saída');
            await maximizeOutput.click();
            await page.waitForFunction(() =>
              document.body.classList.contains('output-maximised')
                && document.getElementById('maximise-output')?.getAttribute('aria-label') === 'Restaurar painel de saída'
                && document.getElementById('maximise-output')?.getAttribute('data-original-title') === 'Restore output pane',
            undefined,
            { timeout: 10_000 });
            await maximizeOutput.click();
            await page.waitForFunction(() =>
              !document.body.classList.contains('output-maximised')
                && document.getElementById('maximise-output')?.getAttribute('aria-label') === 'Maximizar painel de saída'
                && document.getElementById('maximise-output')?.getAttribute('data-original-title') === 'Maximise output pane',
            undefined,
            { timeout: 10_000 });

            const operationCases = [
              ['Regular expression', 'Expressão regular'],
              ['Entropy', 'Entropia'],
              ['URL Decode', 'Decodificar URL'],
              ['To Base64', 'Codificar para Base64'],
              ['From Base64', 'Decodificar de Base64'],
              ['To Hex', 'Converter para hexadecimal'],
            ];
            const operationSearch = page.locator('#search');
            for (const [english, portuguese] of operationCases) {
              await operationSearch.fill(english);
              await operationSearch.press('Enter');
              await page.waitForFunction(({ operation, label }) =>
                [...document.querySelectorAll('#search-results li.operation')].some((element) =>
                  element.getAttribute('data-vk-operation') === operation
                    && element.querySelector('.vk-op-label')?.textContent.trim() === label,
                ),
              { operation: english, label: portuguese },
              { timeout: 10_000 });
            }

            await operationSearch.fill('URL Decode');
            await operationSearch.press('Enter');
            const urlDecode = page.locator('#search-results li.operation[data-vk-operation="URL Decode"]');
            await urlDecode.waitFor({ state: 'visible', timeout: 10_000 });
            await urlDecode.dblclick();
            await page.waitForFunction(() => {
              const operation = document.querySelector('#rec-list .op-title');
              return operation?.getAttribute('data-vk-operation') === 'URL Decode'
                && operation.textContent.trim() === 'Decodificar URL';
            }, undefined, { timeout: 10_000 });
            await page.locator('#rec-list').getByText('Tratar "+" como espaço', { exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
            const treatPlusAsSpace = page.getByLabel('Tratar "+" como espaço', { exact: true });
            assert.equal(await treatPlusAsSpace.getAttribute('type'), 'checkbox');
            assert.equal(await treatPlusAsSpace.isChecked(), true, 'localizing the option should preserve its default value');
            const inputEditor = page.locator('#input-text .cm-content');
            const encodedInput = 'https%3A%2F%2Fexample.com';
            await inputEditor.click();
            await inputEditor.pressSequentially(encodedInput);
            assert.equal((await inputEditor.innerText()).trim(), encodedInput);
            await page.getByRole('button', { name: 'Processar receita', exact: true }).click();
            try {
              await page.waitForFunction(() =>
                document.querySelector('#output-text .cm-content')?.textContent.trim() === 'https://example.com',
              undefined,
              { timeout: 10_000 });
            } catch (error) {
              const state = await page.evaluate(() => ({
                input: document.querySelector('#input-text .cm-content')?.textContent,
                output: document.querySelector('#output-text .cm-content')?.textContent,
                recipe: [...document.querySelectorAll('#rec-list .op-title')].map((operation) => ({
                  name: operation.textContent,
                  canonicalName: operation.getAttribute('data-vk-operation'),
                })),
                bakeDisabled: document.querySelector('#bake')?.disabled,
              }));
              throw new Error(`CyberChef URL Decode output did not match: ${JSON.stringify(state)}`, { cause: error });
            }
          }
        }
        if (tool.name === 'cyberchef' || tool.name === 'omnitools-image-editor') {
          const title = header.locator('.vk-subapp-current-tool');
          await title.waitFor({ state: 'visible' });
          assert.ok((await title.innerText()).trim(), `${tool.name} should show a Virki tool name`);
          if (size.name === 'mobile-375x812') {
            assert.equal(
              await title.evaluate((element) => element.scrollWidth <= element.clientWidth),
              true,
              `${tool.name} Virki tool name should remain fully visible on mobile`,
            );
          }
        }
        if (tool.name === 'omnitools-image-editor') {
          const uploadPrompt = page.getByText('Carregue uma imagem para editar', { exact: true });
          await uploadPrompt.waitFor({ state: 'visible', timeout: 60_000 });
          const pageText = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
          if (size.name === 'mobile-375x812') {
            assert.match(pageText, /Usar esta ferramenta/, 'OmniTools should localize the mobile tool action');
          }
          assert.match(pageText, /Carregue uma imagem para editar/, 'OmniTools should localize the image upload prompt');
          assert.doesNotMatch(pageText, /\bAll tools\b|\bUse This Tool\b|\bUpload Image to Edit\b/i, 'OmniTools should not expose upstream navigation or English labels');
        }
        if (tool.name === 'whisper' && size.name === 'mobile-375x812') {
          const title = page.locator('#vk-subapp-current-tool');
          assert.equal(
            await title.evaluate((element) => element.scrollWidth <= element.clientWidth),
            true,
            'Whisper tool name should remain fully visible on mobile',
          );
        }
        if (tool.path === '/pdf/pdf-multi-tool') {
          assert.equal(await page.locator('#vk-subapp-footer').count(), 1, 'PDF Multi Tool should use the compact Virki footer');
          assert.equal(await page.locator('footer nav').count(), 0, 'PDF Multi Tool should not show upstream footer navigation');
        }
        const headerText = (await header.innerText()).replace(/\s+/g, ' ');
        assert.match(headerText, /Voltar/i, `${tool.name} should show the Virki back link`);
        assert.doesNotMatch(headerText, /BentoPDF|Home|About|Contact|Products|Docs|Blog/i, `${tool.name} header should have no upstream chrome`);
        if (tool.title) assert.match(headerText, new RegExp(tool.title), `${tool.name} should show its Portuguese tool name`);
      }
      if (tool.name === 'cyberchef' && size.name === 'mobile-375x812') {
        await page.waitForFunction(() =>
          !document.body.classList.contains('modal-open')
            && document.querySelectorAll('.modal-backdrop').length === 0,
        undefined, { timeout: 10_000 });
      }
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        const content = document.getElementById('content-wrapper');
        if (content) {
          content.scrollTop = 0;
          content.scrollLeft = 0;
        }
      });
      if (tool.name === 'whisper' && size.name === 'mobile-375x812') {
        const topbar = page.locator('#vk-subapp-header');
        await topbar.evaluate((element) => element.scrollIntoView({ block: 'start' }));
        await page.waitForFunction(() => {
          const bounds = document.getElementById('vk-subapp-header')?.getBoundingClientRect();
          return Boolean(bounds && bounds.top >= 0 && bounds.bottom <= window.innerHeight);
        }, undefined, { timeout: 10_000 });
      }
      if (tool.name === 'cyberchef' && size.name === 'mobile-375x812') {
        const viewportLayout = await page.evaluate(() => {
          const topbar = document.getElementById('vk-subapp-header')?.getBoundingClientRect();
          const content = document.getElementById('content-wrapper');
          const workspace = document.getElementById('workspace-wrapper');
          const controls = document.getElementById('controls-content');
          const selectors = [
            '#content-wrapper', '#workspace-wrapper', '#operations', '#recipe', '#IO', '#input', '#output',
            '#controls', '#controls-content', '#input-text', '#output-text', '.cm-status-bar',
            '#input-tabs-wrapper', '#output-tabs-wrapper',
          ];
          const scrollMetrics = selectors.flatMap((selector) =>
            [...document.querySelectorAll(selector)].map((element) => {
              const bounds = element.getBoundingClientRect();
              const style = getComputedStyle(element);
              return {
                selector,
                clientWidth: element.clientWidth,
                scrollWidth: element.scrollWidth,
                rectLeft: bounds.left,
                rectRight: bounds.right,
                overflowX: style.overflowX,
                minWidth: style.minWidth,
              };
            }),
          );
          const paneWidths = ['operations', 'recipe', 'input', 'output'].map((id) => ({
            id,
            width: document.getElementById(id)?.getBoundingClientRect().width || 0,
          }));
          return {
            topbarVisible: Boolean(topbar && topbar.top >= 0 && topbar.bottom <= window.innerHeight),
            noHorizontalOverflow: Boolean(content && content.scrollWidth <= content.clientWidth + 1),
            controlsFit: Boolean(controls && controls.scrollWidth <= controls.clientWidth + 1),
            controlsFlexWrap: controls ? getComputedStyle(controls).flexWrap : null,
            verticalWorkspaceScroll: Boolean(content && workspace && content.scrollHeight > content.clientHeight),
            panesFit: paneWidths.every(({ width }) => width > 80 && width <= window.innerWidth + 1),
            bodyClass: document.body.className,
            bodyPaddingRight: getComputedStyle(document.body).paddingRight,
            documentClientWidth: document.documentElement.clientWidth,
            documentScrollWidth: document.documentElement.scrollWidth,
            contentClientWidth: content?.clientWidth,
            contentScrollWidth: content?.scrollWidth,
            workspaceClientWidth: workspace?.clientWidth,
            workspaceScrollWidth: workspace?.scrollWidth,
            scrollMetrics,
            paneWidths,
          };
        });
        assert.ok(
          viewportLayout.topbarVisible
            && viewportLayout.noHorizontalOverflow
            && viewportLayout.controlsFit
            && viewportLayout.controlsFlexWrap === 'wrap'
            && viewportLayout.verticalWorkspaceScroll
            && viewportLayout.panesFit,
          `CyberChef mobile should keep Virki chrome visible and all workspace panes accessible: ${JSON.stringify(viewportLayout)}`,
        );
      }
      await page.mouse.move(size.viewport.width - 1, size.viewport.height - 1);
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.waitForTimeout(1_500);

      const screenshotPath = path.join(outputDirectory, `${tool.name}-${size.name}.png`);
      await page.screenshot({ path: screenshotPath, animations: 'disabled' });
      console.log(`Captured ${screenshotPath}`);
      if (tool.name === 'pdf-multi-tool' && size.name === 'desktop-1280x800') {
        const localizedResponse = await page.goto(`${baseUrl}/pdf/fr/split-pdf`, {
          waitUntil: 'domcontentloaded',
          timeout: 60_000,
        });
        assert.equal(localizedResponse?.status(), 200, 'localized BentoPDF route should return HTTP 200');

        for (const [selector, expectedPath, expectedText] of [
          ['#vk-subapp-header a[data-vk-en="License"]', '/pdf/LICENSE', /GNU AFFERO GENERAL PUBLIC LICENSE/i],
          ['#vk-subapp-footer a[data-vk-en="BentoPDF license"]', '/pdf/LICENSE', /GNU AFFERO GENERAL PUBLIC LICENSE/i],
          ['#vk-subapp-footer a[data-vk-en="Sora font license"]', '/pdf/fonts/SORA-OFL.txt', /SIL OPEN FONT LICENSE Version 1\.1/i],
        ]) {
          const licenseLink = page.locator(selector);
          await licenseLink.waitFor({ state: 'visible' });
          const href = await licenseLink.getAttribute('href');
          assert.ok(href, `${selector} should have an href`);
          assert.equal(new URL(href, page.url()).pathname, expectedPath, `${selector} should resolve from a localized route`);

          const openedPage = context.waitForEvent('page');
          const licenseResponse = context.waitForEvent('response', (response) =>
            response.request().isNavigationRequest() && new URL(response.url()).pathname === expectedPath,
          );
          await licenseLink.click();
          const [licensePage, response] = await Promise.all([openedPage, licenseResponse]);
          try {
            assert.equal(response.status(), 200, `${selector} should return HTTP 200`);
            assert.match(
              response.headers()['content-type'] ?? '',
              /^text\/plain(?:;|$)/i,
              `${selector} should be served as text so browsers render the license instead of downloading it`,
            );
            await licensePage.getByText(expectedText).waitFor({ state: 'visible' });
            assert.equal(new URL(licensePage.url()).pathname, expectedPath, `${selector} should open the expected license file`);
            assert.match(await licensePage.locator('body').innerText(), expectedText, `${selector} should display the license text`);
          }
          finally {
            await licensePage.close();
          }
        }

        const backLink = page.locator('#vk-subapp-header .vk-subapp-back');
        assert.match(await backLink.innerText(), /Voltar/i, 'BentoPDF should show the Virki back action');
        await backLink.click();
        await page.waitForURL((url) => new URL(url).pathname === '/', { timeout: 60_000 });
        assert.equal(new URL(page.url()).pathname, '/', 'BentoPDF back action should open the Virki portal');
      }
      await context.close();
    }
  }

  const fallbackContext = await browser.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 1,
    locale: 'pt-BR',
  });
  try {
    const fallbackPage = await fallbackContext.newPage();
    const response = await fallbackPage.goto(`${baseUrl}/omni/image-generic/editor`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    assert.equal(response?.status(), 200, 'OmniTools direct entry should return HTTP 200');
    assert.equal(
      await fallbackPage.evaluate(() => localStorage.getItem('locale')),
      null,
      'OmniTools should exercise browser-language detection without a portal locale key',
    );
    assert.match(
      await fallbackPage.evaluate(() => navigator.language),
      /^pt/i,
      'OmniTools fallback context should expose a Portuguese browser language',
    );
    assert.equal(await fallbackPage.evaluate(() => window.innerWidth), 375, 'OmniTools fallback should exercise the mobile action');
    try {
      await fallbackPage.getByText('Carregue uma imagem para editar', { exact: true }).waitFor({ state: 'visible', timeout: 60_000 });
    } catch (error) {
      const languageState = await fallbackPage.evaluate(() => ({
        navigatorLanguage: navigator.language,
        navigatorLanguages: navigator.languages,
        documentLanguage: document.documentElement.lang,
        portalLocale: localStorage.getItem('locale'),
        cachedLanguage: localStorage.getItem('lang'),
        text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 1200),
      }));
      throw new Error(`OmniTools direct-entry Portuguese prompt was not rendered: ${JSON.stringify(languageState)}`, { cause: error });
    }
    const fallbackText = (await fallbackPage.locator('body').innerText()).replace(/\s+/g, ' ');
    assert.match(fallbackText, /Voltar ao Virki/);
    assert.match(fallbackText, /Usar esta ferramenta/);
    assert.doesNotMatch(fallbackText, /\bOnline tool\b|\bUse This Tool\b|\bUpload Image to Edit\b/i);
    assert.equal(await fallbackPage.evaluate(() => localStorage.getItem('lang')), 'pt');
  }
  finally {
    await fallbackContext.close();
  }
}
finally {
  await browser.close();
}
