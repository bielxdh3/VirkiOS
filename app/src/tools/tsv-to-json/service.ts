// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/tsv-to-json/service.ts and types.ts

export type InitialValuesType = {
  delimiter: string;
  quote: string;
  comment: string;
  useHeaders: boolean;
  skipEmptyLines: boolean;
  dynamicTypes: boolean;
  indentationType: 'tab' | 'space' | 'none';
  spacesCount: number;
};

const parseCsvLine = (line: string, options: InitialValuesType): string[] => {
  const values: string[] = [];
  let currentValue = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === options.quote) {
      inQuotes = !inQuotes;
    } else if (char === options.delimiter && !inQuotes) {
      values.push(currentValue.trim());
      currentValue = '';
    } else {
      currentValue += char;
    }
  }

  values.push(currentValue.trim());
  return values;
};

const parseValue = (value: string, dynamicTypes: boolean): any => {
  if (!dynamicTypes) {
    return value;
  }

  // Virki: Number('') is 0, so an empty cell has to stay empty.
  if (value === '') {
    return value;
  }
  if (value.toLowerCase() === 'true') {
    return true;
  }
  if (value.toLowerCase() === 'false') {
    return false;
  }
  if (value === 'null') {
    return null;
  }
  if (!isNaN(Number(value))) {
    return Number(value);
  }

  return value;
};

function containsOnlyCustomCharAndSpaces(str: string, customChar: string) {
  // Virki: escaped, so that \ ] ^ or - as the separator stay a plain character inside the class.
  const regex = new RegExp(`^[${customChar.replace(/[\\\]^-]/g, '\\$&')}\\s]*$`);
  return regex.test(str);
}

export function convertTsvToJson(
  input: string,
  options: InitialValuesType
): string {
  if (!input) {
    return '';
  }
  const lines = input.split('\n');
  const result: any[] = [];
  let headers: string[] = [];

  // Filter out comments and empty lines
  const validLines = lines.filter((line) => {
    const trimmedLine = line.trim();
    // An empty comment marker would match every line (every string starts with ''), so the check applies only when one is set.
    return (
      trimmedLine &&
      (!options.skipEmptyLines ||
        !containsOnlyCustomCharAndSpaces(trimmedLine, options.delimiter)) &&
      (!options.comment || !trimmedLine.startsWith(options.comment))
    );
  });

  if (validLines.length === 0) {
    return '[]';
  }

  // Parse headers if enabled
  if (options.useHeaders) {
    headers = parseCsvLine(validLines[0], options);
    validLines.shift();
  }

  // Parse data lines
  for (const line of validLines) {
    const values = parseCsvLine(line, options);

    if (options.useHeaders) {
      const obj: Record<string, any> = {};
      // Virki: a row shorter than the header leaves the missing keys out (the original crashed here).
      headers.slice(0, values.length).forEach((header, i) => {
        obj[header] = parseValue(values[i], options.dynamicTypes);
      });
      result.push(obj);
    } else {
      result.push(values.map((v) => parseValue(v, options.dynamicTypes)));
    }
  }

  // Virki: the original sends JSON.stringify(result) through its json minify/prettify services; same output.
  if (options.indentationType === 'none') {
    return JSON.stringify(result);
  }
  return JSON.stringify(result, null, options.indentationType === 'tab' ? '\t' : options.spacesCount);
}
