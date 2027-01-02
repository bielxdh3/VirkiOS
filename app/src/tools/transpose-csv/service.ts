// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/transpose-csv/service.ts and types.ts

import { transpose, normalizeAndFill } from '../_omni-utils/array';
import { escapeCsvField, splitCsv } from '../_omni-utils/csv';

export type InitialValuesType = {
  separator: string;
  commentCharacter: string;
  customFill: boolean;
  customFillValue: string;
  quoteChar: string;
};

export function transposeCSV(
  input: string,
  options: InitialValuesType
): string {
  if (!input) {
    return '';
  }

  const rows = splitCsv(
    input,
    true,
    options.commentCharacter,
    true,
    options.separator,
    options.quoteChar
  );

  const normalizeAndFillRows = options.customFill
    ? normalizeAndFill(rows, options.customFillValue)
    : normalizeAndFill(rows, '');

  return transpose(normalizeAndFillRows)
    .map((row) => row.map((cell) => escapeCsvField(cell, options.separator, options.quoteChar)).join(options.separator))
    .join('\n');
}
