import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import './VirkiHeader.css';

const getPortalLanguage = () => {
  try {
    return (localStorage.getItem('locale') || '').toLowerCase().startsWith('pt') ? 'pt' : 'en';
  } catch {
    return navigator.language.toLowerCase().startsWith('pt') ? 'pt' : 'en';
  }
};

export default function VirkiHeader() {
  const { i18n } = useTranslation();
  const [language] = useState(getPortalLanguage);
  const portuguese = language === 'pt';
  const [toolName, setToolName] = useState(portuguese ? 'Ferramenta online' : 'Online tool');

  useEffect(() => {
    try {
      localStorage.setItem('lang', language);
    } catch {
      // The application can still use its browser language if storage is blocked.
    }
    void i18n.changeLanguage(language);

    const updateToolName = () => {
      const heading = Array.from(document.querySelectorAll('h1, h2, h3'))
        .find((element) => !element.closest('.vk-subapp-topbar'))
        ?.textContent
        ?.replace(/\s+/g, ' ')
        .trim();
      if (heading) setToolName(heading);
    };

    updateToolName();
    const observer = new MutationObserver(updateToolName);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [i18n, language]);

  return (
    <header id="vk-subapp-header" className="vk-subapp-topbar" aria-label={portuguese ? 'Cabeçalho da ferramenta Virki' : 'Virki tool header'}>
      <a className="vk-subapp-back" href="/">
        <span aria-hidden="true">←</span>
        <span>{portuguese ? 'Voltar ao Virki' : 'Back to Virki'}</span>
      </a>
      <h2 id="vk-subapp-current-tool" className="vk-subapp-current-tool">{toolName}</h2>
      <div className="vk-subapp-links">
        <a href="https://github.com/iib0011/omni-tools/tree/9244e02923d99cde143ddd5b8d761d9ed0997da4" target="_blank" rel="noopener noreferrer">{portuguese ? 'Código original' : 'Original code'}</a>
        <a href="https://github.com/bielxdh3/VirkiOS/tree/main/apps/omnitools" target="_blank" rel="noopener noreferrer">{portuguese ? 'Código do Virki' : 'Virki code'}</a>
        <a href="/omni/LICENSE" target="_blank" rel="noopener noreferrer">{portuguese ? 'Licença' : 'License'}</a>
      </div>
    </header>
  );
}
