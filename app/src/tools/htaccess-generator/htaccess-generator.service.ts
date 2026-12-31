export const HTACCESS_DURATION_MULTIPLIERS = {
  seconds: '1',
  minutes: '60',
  hours: '3600',
  days: '86400',
  weeks: '604800',
  months: '2678400',
} as const;

export interface HtaccessRule {
  key: string;
  value: string;
}

export interface HtaccessFormData {
  domainName: string;
  redirects: HtaccessRule[];
  cacheExtensions: string;
  cacheDuration: number | null;
  cacheDurationMultiple: string;
  cacheType: string;
  mustRevalidate: boolean;
  protectedFile: string;
  htpasswdPath: string;
  referrer: string;
  hotlinkExtensions: string;
  nohotlinkImageHref: string;
  errorPages: HtaccessRule[];
  ipRules: HtaccessRule[];
  blockBots: boolean;
  defaultPage: string;
  preventDirectoryListing: boolean;
  preventViewingHtaccess: boolean;
}

export type HtaccessValidationError = 'invalid-domain-name' | 'invalid-cache-duration';

export function formatHtaccessExtensions(extensions: string) {
  return extensions
    .split(',')
    .map((extension) => extension.trim().replace(/^\./, ''))
    .filter((extension) => extension.length > 0)
    .join('|');
}

function isValidDomainName(domainName: string) {
  if (/^www\./i.test(domainName)) {
    return false;
  }
  return /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(domainName);
}

export function getHtaccessValidationErrors(formData: HtaccessFormData): HtaccessValidationError[] {
  const errors: HtaccessValidationError[] = [];
  const domainName = formData.domainName.trim();
  if (domainName && !isValidDomainName(domainName)) {
    errors.push('invalid-domain-name');
  }
  if (
    formatHtaccessExtensions(formData.cacheExtensions)
    && (formData.cacheDuration === null || formData.cacheDuration <= 0)
  ) {
    errors.push('invalid-cache-duration');
  }
  return errors;
}

export function generateHtaccess(formData: HtaccessFormData): string {
  let content = '';
  let hasRewriteEngine = false;
  const enableRewriteEngine = () => {
    if (!hasRewriteEngine) {
      content += 'RewriteEngine On\n';
      hasRewriteEngine = true;
    }
  };

  const domainName = formData.domainName.trim();
  if (domainName) {
    content += 'Options +FollowSymLinks\n';
    enableRewriteEngine();
    content += `RewriteCond %{HTTP_HOST} ^${domainName}[nc]\nRewriteRule ^(.*)$ https://www.${domainName}/$1 [R=301,nc]\n\n`;
  }

  formData.redirects.forEach(({ key, value }) => {
    if (!key || !value) {
      return;
    }
    content += `Redirect 301 ${key} ${value}\n`;
  });

  const cacheExtensions = formatHtaccessExtensions(formData.cacheExtensions);
  if (cacheExtensions) {
    content += `<FilesMatch "\\.(${cacheExtensions})$">\nHeader set Cache-Control "${formData.cacheType}${formData.mustRevalidate ? ', proxy-revalidate' : ''}, max-age=${Number(formData.cacheDuration) * Number(formData.cacheDurationMultiple)}"\n</FilesMatch>\n\n`;
  }

  if (formData.protectedFile && formData.htpasswdPath) {
    content += `<Files "${formData.protectedFile}">\nAuthType Basic\nAuthName "Restricted"\nAuthUserFile ${formData.htpasswdPath}\nRequire valid-user\n</Files>\n\n`;
  }

  const hotlinkExtensions = formatHtaccessExtensions(formData.hotlinkExtensions);
  if (formData.referrer && hotlinkExtensions && formData.nohotlinkImageHref) {
    enableRewriteEngine();
    content += `RewriteCond %{HTTP_REFERER} !^$\nRewriteCond %{HTTP_REFERER} !^https?://(www\\.)?${formData.referrer}/.*$ [NC]\nRewriteRule \\.(${hotlinkExtensions})$ ${formData.nohotlinkImageHref} [R=302,L]\n\n`;
  }

  formData.errorPages.forEach(({ key, value }) => {
    if (!key || !value) {
      return;
    }
    content += `ErrorDocument ${key} ${value}\n`;
  });

  formData.ipRules.forEach(({ key, value }) => {
    if (!key || !value) {
      return;
    }
    content += `${key === 'Block' ? 'Deny' : 'Allow'} from ${value}\n`;
  });

  if (formData.blockBots) {
    enableRewriteEngine();
    content += `# Block bad bots
RewriteCond %{HTTP_USER_AGENT} ^BlackWidow [OR]
RewriteCond %{HTTP_USER_AGENT} ^Bot\\ mailto:craftbot@yahoo.com [OR]
RewriteCond %{HTTP_USER_AGENT} ^ChinaClaw [OR]
RewriteCond %{HTTP_USER_AGENT} ^Custo [OR]
RewriteCond %{HTTP_USER_AGENT} ^DISCo [OR]
RewriteCond %{HTTP_USER_AGENT} ^Download\\ Demon [OR]
RewriteCond %{HTTP_USER_AGENT} ^eCatch [OR]
RewriteCond %{HTTP_USER_AGENT} ^EirGrabber [OR]
RewriteCond %{HTTP_USER_AGENT} ^EmailSiphon [OR]
RewriteCond %{HTTP_USER_AGENT} ^EmailWolf [OR]
RewriteCond %{HTTP_USER_AGENT} ^Express\\ WebPictures [OR]
RewriteCond %{HTTP_USER_AGENT} ^ExtractorPro [OR]
RewriteCond %{HTTP_USER_AGENT} ^EyeNetIE [OR]
RewriteCond %{HTTP_USER_AGENT} ^FlashGet [OR]
RewriteCond %{HTTP_USER_AGENT} ^GetRight [OR]
RewriteCond %{HTTP_USER_AGENT} ^GetWeb! [OR]
RewriteCond %{HTTP_USER_AGENT} ^Go!Zilla [OR]
RewriteCond %{HTTP_USER_AGENT} ^Go-Ahead-Got-It [OR]
RewriteCond %{HTTP_USER_AGENT} ^GrabNet [OR]
RewriteCond %{HTTP_USER_AGENT} ^Grafula [OR]
RewriteCond %{HTTP_USER_AGENT} ^HMView [OR]
RewriteCond %{HTTP_USER_AGENT} HTTrack [NC,OR]
RewriteCond %{HTTP_USER_AGENT} ^Image\\ Stripper [OR]
RewriteCond %{HTTP_USER_AGENT} ^Image\\ Sucker [OR]
RewriteCond %{HTTP_USER_AGENT} Indy\\ Library [NC,OR]
RewriteCond %{HTTP_USER_AGENT} ^InterGET [OR]
RewriteCond %{HTTP_USER_AGENT} ^Internet\\ Ninja [OR]
RewriteCond %{HTTP_USER_AGENT} ^JetCar [OR]
RewriteCond %{HTTP_USER_AGENT} ^JOC\\ Web\\ Spider [OR]
RewriteCond %{HTTP_USER_AGENT} ^larbin [OR]
RewriteCond %{HTTP_USER_AGENT} ^LeechFTP [OR]
RewriteCond %{HTTP_USER_AGENT} ^Mass\\ Downloader [OR]
RewriteCond %{HTTP_USER_AGENT} ^MIDown\\ tool [OR]
RewriteCond %{HTTP_USER_AGENT} ^Mister\\ PiX [OR]
RewriteCond %{HTTP_USER_AGENT} ^Navroad [OR]
RewriteCond %{HTTP_USER_AGENT} ^NearSite [OR]
RewriteCond %{HTTP_USER_AGENT} ^NetAnts [OR]
RewriteCond %{HTTP_USER_AGENT} ^NetSpider [OR]
RewriteCond %{HTTP_USER_AGENT} ^Net\\ Vampire [OR]
RewriteCond %{HTTP_USER_AGENT} ^NetZIP [OR]
RewriteCond %{HTTP_USER_AGENT} ^Octopus [OR]
RewriteCond %{HTTP_USER_AGENT} ^Offline\\ Explorer [OR]
RewriteCond %{HTTP_USER_AGENT} ^Offline\\ Navigator [OR]
RewriteCond %{HTTP_USER_AGENT} ^PageGrabber [OR]
RewriteCond %{HTTP_USER_AGENT} ^Papa\\ Foto [OR]
RewriteCond %{HTTP_USER_AGENT} ^pavuk [OR]
RewriteCond %{HTTP_USER_AGENT} ^pcBrowser [OR]
RewriteCond %{HTTP_USER_AGENT} ^RealDownload [OR]
RewriteCond %{HTTP_USER_AGENT} ^ReGet [OR]
RewriteCond %{HTTP_USER_AGENT} ^SiteSnagger [OR]
RewriteCond %{HTTP_USER_AGENT} ^SmartDownload [OR]
RewriteCond %{HTTP_USER_AGENT} ^SuperBot [OR]
RewriteCond %{HTTP_USER_AGENT} ^SuperHTTP [OR]
RewriteCond %{HTTP_USER_AGENT} ^Surfbot [OR]
RewriteCond %{HTTP_USER_AGENT} ^tAkeOut [OR]
RewriteCond %{HTTP_USER_AGENT} ^Teleport\\ Pro [OR]
RewriteCond %{HTTP_USER_AGENT} ^VoidEYE [OR]
RewriteCond %{HTTP_USER_AGENT} ^Web\\ Image\\ Collector [OR]
RewriteCond %{HTTP_USER_AGENT} ^Web\\ Sucker [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebAuto [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebCopier [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebFetch [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebGo\\ IS [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebLeacher [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebReaper [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebSauger [OR]
RewriteCond %{HTTP_USER_AGENT} ^Website\\ eXtractor [OR]
RewriteCond %{HTTP_USER_AGENT} ^Website\\ Quester [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebStripper [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebWhacker [OR]
RewriteCond %{HTTP_USER_AGENT} ^WebZIP [OR]
RewriteCond %{HTTP_USER_AGENT} ^Wget [OR]
RewriteCond %{HTTP_USER_AGENT} ^Widow [OR]
RewriteCond %{HTTP_USER_AGENT} ^WWWOFFLE [OR]
RewriteCond %{HTTP_USER_AGENT} ^Xaldon\\ WebSpider [OR]
RewriteCond %{HTTP_USER_AGENT} ^Zeus
RewriteRule ^.* - [F,L]\n\n`;
  }

  if (formData.defaultPage) {
    content += `DirectoryIndex ${formData.defaultPage}\n\n`;
  }

  if (formData.preventDirectoryListing) {
    content += 'Options All -Indexes\n\n';
  }

  if (formData.preventViewingHtaccess) {
    content += `<Files .htaccess>
order allow,deny
deny from all
</Files>\n\n`;
  }

  return content;
}