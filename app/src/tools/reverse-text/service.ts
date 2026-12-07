// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/reverse/service.ts and reverseString from src/utils/string.ts

export function reverseString(input: string): string {
  return input.split('').reverse().join('');
}

export function stringReverser(
  input: string,
  multiLine: boolean,
  emptyItems: boolean,
  trim: boolean,
) {
  let array: string[] = [];
  let result: string[] = [];

  // split the input in multiLine mode
  if (multiLine) {
    array = input.split('\n');
  } else {
    array.push(input);
  }

  // handle empty items
  if (emptyItems) {
    array = array.filter(Boolean);
  }
  // Handle trim
  if (trim) {
    array = array.map((line) => line.trim());
  }

  result = array.map((element) => reverseString(element));
  return result.join('\n');
}
