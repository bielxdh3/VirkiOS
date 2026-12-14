import { describe, expect, it, vi } from 'vitest';
import { fetchSchemaCatalog, resolveSchemaCatalogUrl } from './schema-catalog';

describe('schema-catalog', () => {
  const mirror = { 'json-schemas': { 'catalog-url': ' https://intranet.example/schemastore/catalog.json ' } };

  // The owner left the schemastore.org catalog out of the portal (issue #56): no request to it unless a mirror is configured.
  it('uses no catalog when no mirror is configured', () => {
    expect(resolveSchemaCatalogUrl({})).to.equal('');
    expect(resolveSchemaCatalogUrl({ 'json-schemas': {} })).to.equal('');
  });

  it('uses the configured mirror', () => {
    expect(resolveSchemaCatalogUrl(mirror)).to.equal('https://intranet.example/schemastore/catalog.json');
  });

  it('does not fetch without a catalog URL', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    expect(await fetchSchemaCatalog('')).to.deep.equal([]);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
