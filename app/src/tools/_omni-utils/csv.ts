// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/utils/csv.ts (splitCsvLine and splitCsv)

/**
 * Splits a CSV line into string[], handling quoted string.
 * @param {string} input - The CSV input string.
 * @param {string} delimiter - The character used to split csvlines.
 * @param {string} quoteChar - The character used to quotes csv values.
 * @param {boolean} trimCells - Trim the whitespace around each cell. Virki: csv-to-tsv turns it off so the cells keep their spaces.
 * @returns {string[][]} - The CSV line as a 1D array.
 */
export function splitCsvLine(
  line: string,
  delimiter: string = ',',
  quoteChar: string = '"',
  trimCells: boolean = true
): string[] {
  const cell = (text: string) => (trimCells ? text.trim() : text);
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    // Only a quote at the start of a cell (ignoring leading whitespace) starts quoting.
    // A quote embedded in an unquoted value is literal and must not hide later delimiters.
    if (char === quoteChar && quoteChar !== '') {
      if (inQuotes && nextChar === quoteChar) {
        current += quoteChar;
        i++; // Skip the escaped quote
      } else if (inQuotes) {
        inQuotes = false;
      } else if (current.trim() === '') {
        inQuotes = true;
      } else {
        current += char;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(cell(current));
      current = '';
    } else {
      current += char;
    }
  }
  result.push(cell(current));
  return result;
}

/**
 * Splits a CSV string into rows, skipping any blank lines.
 * @param {string} input - The CSV input string.
 * @param {string} commentCharacter - The character used to denote comments.
 * @returns {string[][]} - The CSV rows as a 2D array.
 */
export function splitCsv(
  input: string,
  deleteComment: boolean,
  commentCharacter: string,
  deleteEmptyLines: boolean,
  delimiter: string = ',',
  quoteChar: string = '"'
): string[][] {
  let rows = input
    .split('\n')
    .map((row) => splitCsvLine(row, delimiter, quoteChar));

  // Remove comments if deleteComment is true
  if (deleteComment && commentCharacter) {
    rows = rows.filter((row) => !row[0].trim().startsWith(commentCharacter));
  }

  // Remove empty lines if deleteEmptyLines is true
  if (deleteEmptyLines) {
    rows = rows.filter((row) => row.some((cell) => cell.trim() !== ''));
  }

  return rows;
}

/**
 * Quotes one output cell when it needs quotes, doubling any quote character inside it.
 * Virki: moved here from table-text-converter so every CSV tool writes cells the same way.
 * @param {string} field - The cell text.
 * @param {string} delimiter - The separator of the output.
 * @param {string} quoteChar - The quote to wrap the cell in. Empty means the cell cannot be quoted.
 * @param {boolean} alwaysQuote - Quote the cell even when it does not need it.
 * @returns {string} - The cell as it is written to the output.
 */
export function escapeCsvField(
  field: string,
  delimiter: string,
  quoteChar: string = '"',
  alwaysQuote: boolean = false
): string {
  const needsQuotes =
    alwaysQuote ||
    field.includes(delimiter) ||
    (quoteChar !== '' && field.includes(quoteChar)) ||
    /[\r\n]/.test(field) ||
    field !== field.trim();
  if (!needsQuotes || quoteChar === '') {
    return field;
  }
  return `${quoteChar}${field.split(quoteChar).join(quoteChar + quoteChar)}${quoteChar}`;
}
