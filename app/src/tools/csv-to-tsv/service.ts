// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/csv-to-tsv/service.ts

import { splitCsvLine } from '../_omni-utils/csv';

// From src/utils/string.ts
/**
 * unquote a string if properly quoted.
 * @param value - The string to unquote.
 * @param quoteCharacter - The character used for quoting (e.g., '"', "'").
 * @returns The unquoted string if it was quoted, otherwise the original string.
 */
function unquoteIfQuoted(value: string, quoteCharacter: string): string {
  if (
    quoteCharacter &&
    value.startsWith(quoteCharacter) &&
    value.endsWith(quoteCharacter)
  ) {
    return value.slice(1, -1); // Remove first and last character
  }
  return value;
}

/**
 * Splits one line into cells. A quoted field may hold the delimiter, so the shared
 * quote-aware parser reads the line. It does not trim, so the cells keep their spaces.
 * A line whose quotes do not close is not valid CSV: it keeps the plain split on the
 * delimiter, so its stray quote stays in the output as typed.
 * @param {string} line - One line of the input.
 * @param {string} delimiter - The separator of the input.
 * @param {string} quoteCharacter - The quote character of the input.
 * @returns {string[]} - The cells of the line.
 */
function splitLine(line: string, delimiter: string, quoteCharacter: string): string[] {
  // Each quote character toggles the quoted state, so an odd count ends inside a quoted field.
  const endsInsideQuotes = quoteCharacter !== '' && line.split(quoteCharacter).length % 2 === 0;
  if (endsInsideQuotes) {
    return line.split(delimiter).map((cell) => unquoteIfQuoted(cell, quoteCharacter));
  }
  return splitCsvLine(line, delimiter, quoteCharacter, false);
}

export function csvToTsv(
  input: string,
  delimiter: string,
  quoteCharacter: string,
  commentCharacter: string,
  header: boolean,
  emptyLines: boolean
): string {
  // edge case: if input is empty, return empty string
  if (!input) {
    return '';
  }
  const lines = input.split('\n');
  // is header is set to false, remove the first line
  if (!header) {
    lines.shift();
  }

  const tsvLines = lines.map((line) => {
    //  if comment character is set, remove the lines that start with it
    if (commentCharacter && line.startsWith(commentCharacter)) {
      return '';
    }
    return splitLine(line, delimiter, quoteCharacter).join('\t');
  });
  // if empty lines is set to true, remove the empty lines

  return !emptyLines
    ? tsvLines.join('\n')
    : tsvLines.filter((line) => line.trim() !== '').join('\n');
}
