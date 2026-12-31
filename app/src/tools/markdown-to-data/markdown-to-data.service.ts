import { JsonLayout, MarkdownTable2Json } from 'mdt2json';
import '@/utils/json5-bignum';

export type MarkdownTableErrorCode = 'no-table' | 'multiple-tables' | 'no-data-rows';

export class MarkdownTableError extends Error {
  constructor(readonly code: MarkdownTableErrorCode) {
    super(code);
    this.name = 'MarkdownTableError';
  }
}

function parseTypedValue(value: unknown): unknown {
  if (typeof value !== 'string' || value === '') {
    return value;
  }

  try {
    return JSON.parseBigNum(value);
  } catch {
    return value;
  }
}

export function convertMarkdownTableToData(
  markdown: string,
  options: { typedValues?: boolean } = {},
): Record<string, unknown>[] {
  const transpiler = new MarkdownTable2Json({
    markdownString: markdown,
    layout: JsonLayout.AoS,
    minify: true,
  });
  const output = transpiler.transform();
  const jsonBlocks = output?.match(/```json/g) ?? [];

  if (jsonBlocks.length === 0) {
    throw new MarkdownTableError('no-table');
  }

  if (jsonBlocks.length > 1) {
    throw new MarkdownTableError('multiple-tables');
  }

  const jsonBlock = output.match(/```json\n(.*?)\n```/s)?.[1];
  if (jsonBlock === undefined) {
    throw new MarkdownTableError('no-table');
  }

  let data: unknown;
  try {
    data = JSON.parseBigNum(jsonBlock);
  } catch {
    throw new MarkdownTableError('no-table');
  }

  if (!Array.isArray(data)) {
    throw new MarkdownTableError('no-table');
  }

  if (data.length === 0) {
    throw new MarkdownTableError('no-data-rows');
  }

  if (!options.typedValues) {
    return data as Record<string, unknown>[];
  }

  return data.map(row =>
    Object.fromEntries(
      Object.entries(row as Record<string, unknown>).map(([key, value]) => [key, parseTypedValue(value)]),
    ),
  );
}