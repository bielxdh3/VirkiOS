// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/repeat/service.ts and initialValues.ts

export type InitialValuesType = {
  textToRepeat: string;
  repeatAmount: string;
  delimiter: string;
};

export const initialValues: InitialValuesType = {
  textToRepeat: '',
  repeatAmount: '5',
  delimiter: ''
};

export function repeatText(options: InitialValuesType, text: string) {
  const { repeatAmount, delimiter } = options;

  const parsedAmount = parseInt(repeatAmount) || 0;

  return Array(parsedAmount).fill(text).join(delimiter);
}
