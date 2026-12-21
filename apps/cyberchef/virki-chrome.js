(() => {
  const normalizeLocale = (value) => {
    const normalized = String(value || '').toLowerCase();
    if (normalized.startsWith('pt')) return 'pt';
    if (normalized.startsWith('en')) return 'en';
    return null;
  };
  const getLocale = () => {
    try {
      const stored = normalizeLocale(window.localStorage.getItem('locale'));
      if (stored) return stored;
    } catch {
      // Keep the tool available when storage access is blocked.
    }
    return normalizeLocale(window.navigator.language) || 'en';
  };
  const locale = getLocale();
  const TEXT_TRANSLATIONS = new Map([
    ['Operations', 'Operações'],
    ['Search...', 'Pesquisar...'],
    ['Favorites', 'Favoritos'],
    ['Favourites', 'Favoritos'],
    ['Recipe', 'Receita'],
    ['Save recipe', 'Salvar receita'],
    ['Load recipe', 'Carregar receita'],
    ['Input', 'Entrada'],
    ['Output', 'Saída'],
    ['Step', 'Etapa'],
    ['Bake!', 'Processar!'],
    ['Auto Bake', 'Processamento automático'],
    ['Data format', 'Formato de dados'],
    ['Encryption / Encoding', 'Criptografia / Codificação'],
    ['Public Key', 'Chave pública'],
    ['Arithmetic / Logic', 'Aritmética / Lógica'],
    ['Networking', 'Redes'],
    ['Language', 'Linguagem'],
    ['Utils', 'Utilitários'],
    ['Date / Time', 'Data / hora'],
    ['Extractors', 'Extração'],
    ['Compression', 'Compressão'],
    ['Hashing', 'Funções de hash'],
    ['Code tidy', 'Formatação de código'],
    ['Forensics', 'Perícia digital'],
    ['Multimedia', 'Multimídia'],
    ['Other', 'Outros'],
    ['Flow control', 'Controle de fluxo'],
    ['Raw Bytes', 'Bytes brutos'],
    ['Go to tab', 'Ir para a aba'],
    ['Find tab', 'Encontrar aba'],
    ['Close all tabs', 'Fechar todas as abas'],
    ['Save', 'Salvar'],
    ['Done', 'Concluído'],
    ['Load', 'Carregar'],
    ['Delete', 'Excluir'],
    ['Cancel', 'Cancelar'],
    ['Chef format', 'Formato Chef'],
    ['Clean JSON', 'JSON limpo'],
    ['Compact JSON', 'JSON compacto'],
    ['Recipe name', 'Nome da receita'],
    ['Save your recipe to local storage using this name, or copy it to load later', 'Salve sua receita no armazenamento local usando este nome ou copie para carregar depois'],
    ['Deep link', 'Link direto'],
    ['Include recipe', 'Incluir receita'],
    ['Include input', 'Incluir entrada'],
    ['Load your recipe from local storage by selecting its name from the drop-down', 'Carregue sua receita do armazenamento local selecionando o nome no menu suspenso'],
    ['Load your recipe by pasting it into this box', 'Carregue sua receita colando-a nesta caixa'],
    ['Treat "+" as space', 'Tratar "+" como espaço'],
    ['Close', 'Fechar'],
    ['Options', 'Opções'],
  ]);
  const ATTRIBUTE_TRANSLATIONS = new Map([
    ['Virki tool header', 'Cabeçalho da ferramenta Virki'],
    ['Edit Favourites', 'Editar favoritos'],
    ['Hide arguments', 'Ocultar argumentos'],
    ['Save recipe', 'Salvar receita'],
    ['Load recipe', 'Carregar receita'],
    ['Clear recipe', 'Limpar receita'],
    ['Step through the recipe', 'Executar a receita etapa por etapa'],
    ['Add a new input tab', 'Adicionar uma nova aba de entrada'],
    ['Open folder as input', 'Abrir pasta como entrada'],
    ['Open file as input', 'Abrir arquivo como entrada'],
    ['Clear input and output', 'Limpar entrada e saída'],
    ['Reset pane layout', 'Redefinir layout dos painéis'],
    ['Save all outputs to a zip file', 'Salvar todas as saídas em um arquivo ZIP'],
    ['Save output to file', 'Salvar saída em arquivo'],
    ['Copy raw output to the clipboard', 'Copiar saída bruta para a área de transferência'],
    ['Replace input with output', 'Substituir entrada pela saída'],
    ['Magic!', 'Mágica!'],
    ['Operations list', 'Lista de operações'],
    ['Recipe pane', 'Painel de receita'],
    ['Input pane', 'Painel de entrada'],
    ['Output pane', 'Painel de saída'],
    ['Searching for operations', 'Pesquisa de operações'],
    ['Raw Bytes', 'Bytes brutos'],
    ['Search...', 'Pesquisar...'],
  ]);
  const ACTION_LABELS = new Map([
    ['#edit-favourites', 'Editar favoritos'],
    ['#hide-icon', 'Ocultar argumentos'],
    ['#save', 'Salvar receita'],
    ['#load', 'Carregar receita'],
    ['#clr-recipe', 'Limpar receita'],
    ['#step', 'Executar a receita etapa por etapa'],
    ['#bake', 'Processar receita'],
    ['#btn-new-tab', 'Adicionar uma nova aba de entrada'],
    ['#btn-open-folder', 'Abrir pasta como entrada'],
    ['#btn-open-file', 'Abrir arquivo como entrada'],
    ['#clr-io', 'Limpar entrada e saída'],
    ['#reset-layout', 'Redefinir layout dos painéis'],
    ['#save-all-to-file', 'Salvar todas as saídas em um arquivo ZIP'],
    ['#save-to-file', 'Salvar saída em arquivo'],
    ['#copy-output', 'Copiar saída para a área de transferência'],
    ['#switch', 'Substituir entrada pela saída'],
    ['#magic', 'Detecção automática'],
  ]);
  const OPERATION_TRANSLATIONS = new Map([
    ['Regular expression', 'Expressão regular'],
    ['Entropy', 'Entropia'],
    ['URL Decode', 'Decodificar URL'],
    ['To Base64', 'Codificar para Base64'],
    ['From Base64', 'Decodificar de Base64'],
    ['To Hex', 'Converter para hexadecimal'],
  ]);
  const PANE_LABELS = new Map([
    ['#operations', 'Operações'],
    ['#recipe', 'Receita'],
    ['#input', 'Entrada'],
    ['#output', 'Saída'],
  ]);
  const updateOperationLabels = () => {
    document.querySelectorAll('[data-vk-operation]').forEach((element) => {
      const translated = OPERATION_TRANSLATIONS.get(element.getAttribute('data-vk-operation'));
      if (!translated) return;
      const label = element.querySelector('.vk-op-label') || element;
      if (label.textContent.trim() !== translated) label.textContent = translated;
    });
  };
  const translateText = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const current = node.nodeValue || '';
      const label = current.trim();
      const translated = TEXT_TRANSLATIONS.get(label);
      if (!node.parentElement?.closest('#input-text .cm-content, #output-text .cm-content, #load-name, #load-text, #save-name, #save-text-chef, #save-text-clean, #save-text-compact, #save-link, input, textarea, [contenteditable="true"]') && translated && label !== translated) {
        const leading = current.length - current.trimStart().length;
        const trailing = current.length - current.trimEnd().length;
        node.nodeValue = `${current.slice(0, leading)}${translated}${current.slice(current.length - trailing)}`;
      }
      node = walker.nextNode();
    }
  };
  const updateChrome = () => {
    const language = locale === 'pt' ? 'pt' : 'en';
    const languageTag = locale === 'pt' ? 'pt-BR' : 'en';
    if (document.documentElement.lang !== languageTag) document.documentElement.lang = languageTag;
    document.querySelectorAll('[data-vk-en][data-vk-pt]').forEach((element) => {
      const text = element.getAttribute(`data-vk-${language}`);
      if (text && element.textContent.trim() !== text) element.textContent = text;
      if (element.matches('a,button')) element.setAttribute('aria-label', text);
    });
    const backLink = document.querySelector('#vk-subapp-header .vk-subapp-back');
    const backLabel = backLink?.querySelector('[data-vk-en][data-vk-pt]');
    const backText = backLabel?.getAttribute(`data-vk-${language}`);
    if (backLink && backText && backLink.getAttribute('aria-label') !== backText) {
      backLink.setAttribute('aria-label', backText);
    }
  };
  const updateWorkspace = () => {
    if (locale !== 'pt') return;
    updateOperationLabels();
    for (const selector of [
      '#operations > .title',
      '#recipe > .title',
      '#IO',
      '#save-modal, #load-modal',
      '#step',
      '#bake > span',
      '#auto-bake-label',
      '#categories',
      '#rec-list',
    ]) {
      document.querySelectorAll(selector).forEach(translateText);
    }
    document.querySelectorAll('[aria-label], [title], [placeholder], [data-help-title]').forEach((element) => {
      for (const attribute of ['aria-label', 'title', 'placeholder', 'data-help-title']) {
        const current = element.getAttribute(attribute);
        const translated = ATTRIBUTE_TRANSLATIONS.get(current);
        if (translated && translated !== current) element.setAttribute(attribute, translated);
      }
    });
    for (const [selector, label] of ACTION_LABELS) {
      document.querySelectorAll(selector).forEach((element) => {
        if (element.getAttribute('aria-label') !== label) element.setAttribute('aria-label', label);
        if (element.getAttribute('title') !== label) element.setAttribute('title', label);
      });
    }
    const maximiseOutput = document.querySelector('#maximise-output');
    if (maximiseOutput) {
      const label = document.body.classList.contains('output-maximised')
        ? 'Restaurar painel de saída'
        : 'Maximizar painel de saída';
      if (maximiseOutput.getAttribute('aria-label') !== label) maximiseOutput.setAttribute('aria-label', label);
    }
    for (const [selector, label] of PANE_LABELS) {
      document.querySelectorAll(selector).forEach((element) => {
        if (element.getAttribute('role') !== 'region') element.setAttribute('role', 'region');
        if (element.getAttribute('aria-label') !== label) element.setAttribute('aria-label', label);
      });
    }
    document.querySelectorAll('#search').forEach((element) => {
      if (element.getAttribute('aria-label') !== 'Pesquisar operações') {
        element.setAttribute('aria-label', 'Pesquisar operações');
      }
    });
  };
  document.title = 'CyberChef | Virki OS';
  const updatePage = () => {
    updateChrome();
    updateWorkspace();
  };
  updatePage();
  new MutationObserver(updatePage).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
})();
