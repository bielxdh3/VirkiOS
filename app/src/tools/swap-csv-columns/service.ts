// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/swap-csv-columns/service.ts and types.ts

import { escapeCsvField, splitCsv } from '../_omni-utils/csv';

export type InitialValuesType = {
  fromPositionStatus: boolean;
  fromPosition: string | '';
  toPositionStatus: boolean;
  toPosition: string | '';
  fromHeader: string | '';
  toHeader: string | '';
  emptyValuesFilling: boolean;
  customFiller: string | '';
  deleteComment: boolean;
  commentCharacter: string | '';
  emptyLines: boolean;
};

function retrieveFromAndTo(
  headerRow: string[],
  options: InitialValuesType
): number[] {
  const from = options.fromPositionStatus
    ? Number(options.fromPosition)
    : headerRow.findIndex((header) => header === options.fromHeader) + 1;

  const to = options.toPositionStatus
    ? Number(options.toPosition)
    : headerRow.findIndex((header) => header === options.toHeader) + 1;

  // Virki: a position like 1.5 would erase a column, so only whole numbers pass.
  if (!Number.isInteger(from) || !Number.isInteger(to) || from <= 0 || to <= 0) {
    throw new Error('Invalid column positions. Check headers or positions.');
  }

  if (from > headerRow.length || to > headerRow.length) {
    throw new Error(`There are only ${headerRow.length} columns`);
  }

  return [from, to];
}

function swap(lines: string[][], from: number, to: number): string[][] {
  if (from <= 0 || to <= 0) {
    throw new Error('Columns position must be greater than zero ');
  }

  return lines.map((row) => {
    const newRow = [...row]; // Clone the row to avoid mutating the original
    [newRow[from - 1], newRow[to - 1]] = [newRow[to - 1], newRow[from - 1]]; // Swap values
    return newRow;
  });
}

export function csvColumnsSwap(input: string, options: InitialValuesType) {
  if (!input) {
    return '';
  }
  // split csv input and remove comments
  const rows = splitCsv(
    input,
    options.deleteComment,
    options.commentCharacter,
    options.emptyLines
  );

  // Virki: nothing left to swap (input with only comments).
  if (rows.length === 0) {
    return '';
  }

  const columnCount = Math.max(...rows.map((row) => row.length));
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < columnCount; j++) {
      if (!rows[i][j]) {
        rows[i][j] = options.emptyValuesFilling ? '' : options.customFiller;
      }
    }
  }

  const positions = retrieveFromAndTo(rows[0], options);

  const result = swap(rows, positions[0], positions[1]);
  // Virki: a cell with a comma or a quote goes back quoted, or it would turn into two columns.
  return result.map((row) => row.map((cell) => escapeCsvField(cell, ',')).join(',')).join('\n');
}
