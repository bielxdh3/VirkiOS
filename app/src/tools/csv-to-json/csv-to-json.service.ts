import detectCSV from 'detect-csv';

export { getHeaders, convertCsvToArray };

function getHeaders(csv: string, delimiter: string): string[] {
  if (csv.trim() === '') {
    return [];
  }

  const firstLine = csv.split('\n')[0];
  return splitLine(firstLine, delimiter).map((header) => unquote(header.trim()));
}
// Splits on the delimiter, not within quotes.
function splitLine(line: string, delimiter: string): string[] {
  return line.split(new RegExp(`[${delimiter}](?=(?:(?:[^"]*"){2})*[^"]*$)`));
}

// A quoted cell loses its quotes, and a doubled quote inside it stands for one.
function unquote(value: string): string {
  return value.length > 1 && value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1).replace(/""/g, '"') : value;
}

function deserializeValue(value: string, tryParseValues: boolean): unknown {
  if (value === 'null') {
    return null;
  }

  if (value === '' || typeof value === 'undefined') {
    return undefined;
  }

  const valueAsString = value.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\"/g, '"');

  if (valueAsString.startsWith('"') && valueAsString.endsWith('"')) {
    return unquote(valueAsString);
  }

  if (!tryParseValues) {
    return valueAsString;
  }
  try {
    return JSON.parseBigNum(valueAsString);
  } catch (_) {
    return valueAsString;
  }
}

function convertCsvToArray(csv: string, tryParseValues: boolean = false): Record<string, unknown>[] {
  const delimiter = detectCSV(csv)?.delimiter || ',';
  const headers = getHeaders(csv, delimiter);

  return csv
    .split('\n')
    .slice(1)
    // A blank line, such as the one after the last row, is not a record.
    .filter((line) => line.replace(/\r$/, '') !== '')
    .map((line) => {
      const data = splitLine(line, delimiter).map((value) => value.trim());
      return headers.reduce(
        (obj, header, index) => {
          obj[header] = deserializeValue(data[index], tryParseValues);
          return obj;
        },
        {} as Record<string, unknown>,
      );
    });
}
