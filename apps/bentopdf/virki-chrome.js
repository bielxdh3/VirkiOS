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
      // The app remains usable when the browser blocks local storage.
    }
    return normalizeLocale(window.navigator.language) || 'en';
  };

  const locale = getLocale();
  document.addEventListener('change', (event) => {
    const route = window.location.pathname.replace(/\/+$/, '');
    if (!route.endsWith('/add-stamps')) return;

    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.id !== 'pdfFile') return;
    const file = input.files?.[0];
    if (!file || file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) return;

    const alertModal = document.getElementById('alert-modal');
    const alertTitle = document.getElementById('alert-title');
    const alertMessage = document.getElementById('alert-message');
    if (!alertModal || !alertTitle || !alertMessage) return;

    event.stopImmediatePropagation();
    const saveButton = document.getElementById('save-stamped-btn');
    saveButton?.classList.add('hidden');
    saveButton?.classList.remove('flex');
    alertTitle.textContent = locale === 'pt' ? 'Arquivo inválido' : 'Invalid File';
    alertMessage.textContent = locale === 'pt'
      ? 'Envie um arquivo PDF válido.'
      : 'Please upload a valid PDF file.';
    alertModal.classList.remove('hidden');

    const alertOk = document.getElementById('alert-ok');
    if (alertOk && alertOk.dataset.vkInvalidFileHandler !== 'true') {
      alertOk.dataset.vkInvalidFileHandler = 'true';
      alertOk.addEventListener('click', () => alertModal.classList.add('hidden'));
    }
  }, true);

  const localizedText = (element, language) => element.getAttribute(`data-vk-${language}`);
  const getPreservedPath = (element) => {
    if (element.matches('#vk-subapp-header .vk-subapp-back')) return '/';
    if (element.matches('#vk-subapp-header a[data-vk-en="License"], #vk-subapp-footer a[data-vk-en="BentoPDF license"]')) return '/pdf/LICENSE';
    if (element.matches('#vk-subapp-footer a[data-vk-en="Sora font license"]')) return '/pdf/fonts/SORA-OFL.txt';
    return null;
  };
  const restorePreservedPath = (element) => {
    const path = getPreservedPath(element);
    if (path && element.getAttribute('href') !== path) element.setAttribute('href', path);
  };

  const updateChrome = () => {
    document.querySelectorAll('a[data-vk-preserve-path]').forEach(restorePreservedPath);
    const language = locale === 'pt' ? 'pt' : 'en';
    const root = document.documentElement;
    const documentLanguage = locale === 'pt' ? 'pt-BR' : 'en';
    if (root.lang !== documentLanguage) root.lang = documentLanguage;

    const header = document.getElementById('vk-subapp-header');
    const footer = document.getElementById('vk-subapp-footer');
    if (header) header.setAttribute('aria-label', language === 'pt' ? 'Cabeçalho da ferramenta Virki' : 'Virki tool header');
    if (footer) footer.setAttribute('aria-label', language === 'pt' ? 'Links de código e licença do Virki' : 'Virki source and license links');

    document.querySelectorAll('[data-vk-en][data-vk-pt]').forEach((element) => {
      const text = localizedText(element, language);
      if (text && element.textContent.trim() !== text) element.textContent = text;
      if (element.matches('a,button')) element.setAttribute('aria-label', text);
    });

    const backLink = document.querySelector('#vk-subapp-header .vk-subapp-back');
    const backLabel = backLink?.querySelector('[data-vk-en][data-vk-pt]');
    const backText = backLabel && localizedText(backLabel, language);
    if (backLink && backText && backLink.getAttribute('aria-label') !== backText) {
      backLink.setAttribute('aria-label', backText);
    }

    const pageHeading = document.querySelector('#tool-uploader h1, main h1, h1[data-i18n], h1');
    const title = pageHeading?.textContent?.replace(/\s+/g, ' ').trim();
    const titleNode = document.getElementById('vk-subapp-current-tool');
    if (title && titleNode && titleNode.textContent !== title) titleNode.textContent = title;
    if (title) {
      const pageTitle = `${title} - Virki OS`;
      if (document.title !== pageTitle) document.title = pageTitle;
    }

    document.querySelectorAll('[aria-label], [id*="breadcrumb" i], [class*="breadcrumb" i]').forEach((element) => {
      if (element.closest('.vk-subapp-topbar, .vk-subapp-footer')) return;
      const label = element.getAttribute('aria-label') || '';
      if (/breadcrumb/i.test(label) || /breadcrumb/i.test(element.id) || /breadcrumb/i.test(element.className)) {
        element.remove();
      }
    });

    document.querySelectorAll('nav, ol, ul, div, span').forEach((element) => {
      if (element.closest('.vk-subapp-topbar, .vk-subapp-footer')) return;
      const text = element.textContent?.replace(/\s+/g, ' ').trim() || '';
      if (element.children.length <= 4 && text.length < 100 && /^BentoPDF\s*(?:›|>|→|\/|·|-)\s*.+$/i.test(text)) {
        element.remove();
      }
    });
  };

  updateChrome();
  const observer = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => mutation.type !== 'attributes')) updateChrome();
    mutations.forEach((mutation) => {
      if (mutation.type === 'attributes' && mutation.attributeName === 'href') restorePreservedPath(mutation.target);
    });
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['href'] });
})();
