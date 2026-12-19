import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { tools } from '../tools';
import './VirkiHeader.css';

const normalizeLanguage = (value: string | null | undefined): 'pt' | 'en' | null => {
  const normalized = (value || '').toLowerCase();
  if (normalized.startsWith('pt')) return 'pt';
  if (normalized.startsWith('en')) return 'en';
  return null;
};

const getPortalLanguage = (): 'pt' | 'en' | null => {
  try {
    const portalLanguage = normalizeLanguage(localStorage.getItem('locale'));
    if (portalLanguage) return portalLanguage;
  } catch {
    // Keep browser-language detection when local storage is unavailable.
  }
  return null;
};

export default function VirkiHeader() {
  const { i18n } = useTranslation();
  const portalLanguage = getPortalLanguage();
  const language = portalLanguage
    || normalizeLanguage(i18n.resolvedLanguage)
    || normalizeLanguage(i18n.language)
    || normalizeLanguage(navigator.language)
    || 'en';
  const portuguese = language === 'pt';
  const [toolName, setToolName] = useState(portuguese ? 'Ferramenta online' : 'Online tool');

  useEffect(() => {
    if (portalLanguage) {
      try {
        localStorage.setItem('lang', portalLanguage);
      } catch {
        // The application can still use its browser language if storage is blocked.
      }
    }
    const updateToolName = () => {
      const basePath = new URL(import.meta.env.BASE_URL, window.location.origin).pathname;
      const routePath = window.location.pathname.slice(basePath.length).replace(/^\/+|\/+$/g, '');
      const activeTool = tools.find((tool) => tool.path === routePath);
      const routeName = activeTool ? i18n.t(activeTool.name) : '';
      const heading = Array.from(document.querySelectorAll('main h1, h1, h2, h3'))
        .find((element) => !element.closest('.vk-subapp-topbar'))
        ?.textContent
        ?.replace(/\s+/g, ' ')
        .trim();
      const name = routeName && routeName !== activeTool?.name
        ? routeName
        : heading || (portuguese ? 'Ferramenta online' : 'Online tool');
      setToolName((current) => current === name ? current : name);
    };

    updateToolName();
    if (portalLanguage) void i18n.changeLanguage(portalLanguage).then(updateToolName);
    const observer = new MutationObserver(updateToolName);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [i18n, language, portalLanguage]);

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
