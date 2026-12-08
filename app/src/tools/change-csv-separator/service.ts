// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/change-csv-separator/service.ts and types.ts

import { escapeCsvField, splitCsv } from '../_omni-utils/csv';

export type InitialValuesType = {
  inputSeparator: string;
  inputQuoteCharacter: string;
  commentCharacter: string;
  emptyLines: boolean;
  outputSeparator: string;
  outputQuoteAll: boolean;
  OutputQuoteCharacter: string;
};

export function changeCsvSeparator(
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
    options.emptyLines,
    options.inputSeparator,
    options.inputQuoteCharacter
  );

  return rows
    .map((row) => {
      return row
        .map((cell) =>
          escapeCsvField(
            cell,
            options.outputSeparator,
            options.OutputQuoteCharacter,
            options.outputQuoteAll
          )
        )
        .join(options.outputSeparator);
    })
    .join('\n');
}
