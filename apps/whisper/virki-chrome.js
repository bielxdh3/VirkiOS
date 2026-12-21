(() => {
  const getLocale = () => {
    try {
      const locale = (localStorage.getItem('locale') || '').toLowerCase();
      if (locale.startsWith('pt')) return 'pt';
      if (locale.startsWith('en')) return 'en';
    } catch {
      // Keep the tool usable when browser storage is unavailable.
    }
    return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
  };

  const language = getLocale();
  const portuguese = language === 'pt';
  document.documentElement.lang = portuguese ? 'pt-BR' : 'en';
  document.querySelectorAll('[data-vk-en][data-vk-pt]').forEach((element) => {
    const text = element.getAttribute(`data-vk-${language}`);
    if (text) element.textContent = text;
    if (element.matches('a,button,input[type="file"]')) element.setAttribute('aria-label', text);
  });
  const backLink = document.querySelector('#vk-subapp-header .vk-subapp-back');
  const backLabel = backLink?.querySelector('[data-vk-en][data-vk-pt]');
  const backText = backLabel?.getAttribute(`data-vk-${language}`);
  if (backLink && backText && backLink.getAttribute('aria-label') !== backText) {
    backLink.setAttribute('aria-label', backText);
  }
  document.querySelectorAll('[data-vk-file-picker]').forEach((picker) => {
    const input = picker.querySelector('input[type="file"]');
    const filename = picker.querySelector('.vk-file-picker-name');
    if (!input || !filename) return;
    const updatePickerVisibility = () => {
      picker.hidden = window.getComputedStyle(input).display === 'none';
    };
    updatePickerVisibility();
    const pickerObserver = new MutationObserver(updatePickerVisibility);
    pickerObserver.observe(input, { attributes: true, attributeFilter: ['style', 'class', 'hidden'] });
    const emptyLabel = filename.getAttribute(`data-vk-${language}`) || filename.textContent;
    const updateFilename = () => {
      const selectedName = input.files?.[0]?.name || emptyLabel;
      if (filename.textContent !== selectedName) filename.textContent = selectedName;
    };
    updateFilename();
    input.addEventListener('change', updateFilename);
  });
  document.querySelectorAll('[data-vk-locale]').forEach((element) => {
    const blockLocale = element.getAttribute('data-vk-locale');
    element.hidden = blockLocale !== language;
    element.setAttribute('lang', blockLocale === 'pt' ? 'pt-BR' : 'en');
  });
  if (language === 'pt') {
    const languageNames = new Intl.DisplayNames(['pt-BR'], { type: 'language' });
    document.querySelectorAll('#language option').forEach((option) => {
      const translated = languageNames.of(option.value);
      if (translated) option.textContent = translated;
    });
  }
  const title = document.querySelector('.vk-subapp-current-tool')?.textContent?.trim() || 'Audio transcription';
  document.title = `${title} | Virki OS`;
})();
