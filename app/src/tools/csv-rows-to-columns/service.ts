// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/csv-rows-to-columns/service.ts

import { escapeCsvField, splitCsvLine } from '../_omni-utils/csv';

function compute(rows: string[][], columnCount: number): string[][] {
  const result: string[][] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (let j = 0; j < columnCount; j++) {
      if (!result[j]) {
        result[j] = [];
      }
      result[j][i] = row[j];
    }
  }
  return result;
}
export function csvRowsToColumns(
  input: string,
  emptyValuesFilling: boolean,
  customFiller: string,
  commentCharacter: string
): string {
  if (!input) {
    return '';
  }

  const rows = input
    .split('\n')
    // Virki: quote-aware, so a comma inside quotes stays in its cell.
    .map((row) => splitCsvLine(row, ',', '"', false))
    .filter(
      (row) =>
        !(row.length === 1 && row[0].trim() === '') &&
        !row[0].trim().startsWith(commentCharacter)
    );
  const columnCount = Math.max(...rows.map((row) => row.length));
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < columnCount; j++) {
      if (!rows[i][j]) {
        rows[i][j] = emptyValuesFilling ? '' : customFiller;
      }
    }
  }
  const result = compute(rows, columnCount);
  return result
    .map((row) => row.map((cell) => (/[",]/.test(cell) ? escapeCsvField(cell, ',') : cell)).join(','))
    .join('\n');
}
