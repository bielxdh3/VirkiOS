import { translate as t } from '@/plugins/i18n.plugin';

export function decodeSharePointsURL(sharePointsUrl: string) {
  if (!sharePointsUrl.match(/\.sharepoint\.com/)) {
    throw new Error(t('tools.sharepoint-decoder.text.invalid-sharepoint-url-provided'));
  }

  const url = new URL(sharePointsUrl);
  const id = url.searchParams.get('id');
  // Only links that carry the file path in "id" can be decoded; others used to end in "null".
  if (!id) {
    throw new Error(t('tools.sharepoint-decoder.text.invalid-sharepoint-url-provided'));
  }
  return `${url.protocol}//${url.hostname}${id}`;
}
