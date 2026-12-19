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
  const updateChrome = () => {
    const language = locale === 'pt' ? 'pt' : 'en';
    const languageTag = locale === 'pt' ? 'pt-BR' : 'en';
    if (document.documentElement.lang !== languageTag) document.documentElement.lang = languageTag;
    document.querySelectorAll('[data-vk-en][data-vk-pt]').forEach((element) => {
      const text = element.getAttribute(`data-vk-${language}`);
      if (text && element.textContent.trim() !== text) element.textContent = text;
      if (element.matches('a,button')) element.setAttribute('aria-label', text);
    });
    document.title = locale === 'pt' ? 'CyberChef | Virki OS' : 'CyberChef | Virki OS';
  };
  updateChrome();
  new MutationObserver(updateChrome).observe(document.documentElement, { subtree: true, childList: true, characterData: true });
})();
