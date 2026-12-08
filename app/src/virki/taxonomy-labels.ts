import { useI18n } from 'vue-i18n';
import { type CategoryId, slugify } from './taxonomy';

// Taxonomy ids and subcategory names stay stable (they build /c/:category/:sub routes);
// only what is shown on screen goes through the locale files.
export function useTaxonomyLabels() {
  const { t } = useI18n();
  return {
    categoryLabel: (id: CategoryId) => t(`taxonomy.category.${id}`),
    subLabel: (subcategory: string) => t(`taxonomy.sub.${slugify(subcategory)}`),
  };
}
