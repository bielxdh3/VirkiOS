// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/csv-rows-to-columns/service.ts

import { escapeCsvField } from '../_omni-utils/csv';

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    const next = line[index + 1];

    if (character === '"') {
      if (inQuotes) {
        if (next === '"') {
          cell += '"';
          index++;
        } else {
          inQuotes = false;
        }
      } else if (cell.trim() === '') {
        inQuotes = true;
      } else {
        cell += character;
      }
    } else if (character === ',' && !inQuotes) {
      cells.push(cell);
      cell = '';
    } else {
      cell += character;
    }
  }

  // Keep malformed unmatched quotes as plain cell data, matching the old fallback.
  if (inQuotes) {
    return line.split(',');
  }
  cells.push(cell);
  return cells;
}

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

  // Virki: an empty comment prefix removes nothing, and a quoted cell may hold a comma.
  const rows = input
    .split('\n')
    .filter((line) => line.trim() !== '' && !(commentCharacter && line.trim().startsWith(commentCharacter)))
    // A quote only starts a CSV cell at its beginning; elsewhere it stays literal (for inch marks).
    .map(splitCsvLine);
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
    .map((row) => row.map((cell) => (/[",]/.test(cell ?? '') ? escapeCsvField(cell, ',') : cell)).join(','))
    .join('\n');
}
