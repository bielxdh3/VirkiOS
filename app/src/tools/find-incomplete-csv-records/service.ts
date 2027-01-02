// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/csv/find-incomplete-csv-records/service.ts and types.ts

import { splitCsv } from '../_omni-utils/csv';
import { translate } from '@/plugins/i18n.plugin';

export type InitialValuesType = {
  csvSeparator: string;
  quoteCharacter: string;
  commentCharacter: string;
  emptyLines: boolean;
  emptyValues: boolean;
  messageLimit: boolean;
  messageNumber: number;
};

// Virki: the report's words come from the locales, in the language of the screen.
function t(key: string, values: Record<string, unknown> = {}): string {
  return translate(`tools.find-incomplete-csv-records.report.${key}`, values);
}

function generateMessage(
  row: string[],
  lineIndex: number,
  maxLength: number,
  emptyLines: boolean,
  emptyValues: boolean
) {
  const lineNumber = lineIndex + 1;
  // check if empty lines are allowed
  if (!emptyLines && row.length === 1 && row[0] === '') {
    return { title: t('emptyLineTitle'), message: t('emptyLine', { line: lineNumber }) };
  }

  // if row legth is less than maxLength it means that there are missing columns
  if (row.length < maxLength) {
    return {
      title: t('columnsTitle', { line: lineNumber }),
      message: t('columns', { line: lineNumber, count: maxLength - row.length })
    };
  }

  // if row length is equal to maxLength we should check if there are empty values
  if (row.length == maxLength && emptyValues) {
    const columns = row.flatMap((cell, index) => (cell.trim() === '' ? [t('column', { column: index + 1 })] : []));
    if (columns.length > 0) {
      return {
        title: t('valuesTitle', { line: lineNumber }),
        message: t('values', { line: lineNumber, columns: columns.join(', ') })
      };
    }
  }

  return null;
}
export function findIncompleteCsvRecords(
  input: string,
  options: InitialValuesType
): string {
  if (!input) {
    return '';
  }

  if (options.messageLimit && options.messageNumber <= 0) {
    throw new Error('Message number must be greater than 0');
  }

  // Virki: each row keeps its line number in the input, so removed lines do not shift the report.
  const records = input.split('\n').flatMap((text, lineIndex) =>
    splitCsv(
      text,
      true,
      options.commentCharacter,
      options.emptyLines,
      options.csvSeparator,
      options.quoteCharacter
    ).map((row) => ({ row, lineIndex }))
  );
  const maxLength = Math.max(...records.map(({ row }) => row.length));
  const messages = records
    .map(({ row, lineIndex }) =>
      generateMessage(
        row,
        lineIndex,
        maxLength,
        options.emptyLines,
        options.emptyValues
      )
    )
    .filter(Boolean)
    .map((msg) => t('entry', { title: msg!.title, message: msg!.message }));

  return messages.length > 0
    ? options.messageLimit
      ? messages.slice(0, options.messageNumber).join('\n\n')
      : messages.join('\n\n')
    : t('complete');
}
