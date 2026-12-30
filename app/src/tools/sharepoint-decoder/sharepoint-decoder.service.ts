import { translate as t } from '@/plugins/i18n.plugin';

export function decodeSharePointsURL(sharePointsUrl: string) {
  if (!sharePointsUrl.match(/\.sharepoint\.com/)) {
    throw new Error(t('tools.sharepoint-decoder.text.invalid-sharepoint-url-provided'));
  }

  const url = new URL(sharePointsUrl);
  // A sharing link names the document in `id`; without it there is nothing to decode.
  const id = url.searchParams.get('id');
  if (!id) {
    throw new Error(t('tools.sharepoint-decoder.text.invalid-sharepoint-url-provided'));
  }
  return `${url.protocol}//${url.hostname}${id}`;
}
