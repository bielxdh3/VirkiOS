import { type ToolsSettings, getToolsSettingString } from '@/utils/tools-settings';

export interface SchemaStore {
  name: string;
  description: string;
  url: string;
  fileMatch: string[];
  versions?: string[];
}

/**
 * The schema catalog to list in the schema picker: `"json-schemas": { "catalog-url": "..." }` from tools-settings.json
 * (e.g. an intranet mirror of schemastore.org), else none. There is no default third-party catalog: the portal does
 * not call schemastore.org on its own (owner's decision, issue #56), so only custom or user-entered schemas are offered.
 */
export function resolveSchemaCatalogUrl(settings: ToolsSettings): string {
  return getToolsSettingString(settings, 'json-schemas', 'catalog-url') || '';
}

export async function fetchSchemaCatalog(catalogUrl: string): Promise<SchemaStore[]> {
  if (!catalogUrl) {
    return [];
  }
  const catalog = await fetch(catalogUrl);
  const catalogJson: { $schemaUrl: string; schemas: SchemaStore[]; version: number } = await catalog.json();
  return catalogJson.schemas;
}
