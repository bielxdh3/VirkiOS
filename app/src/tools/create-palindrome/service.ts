// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/create-palindrome/service.ts

import { reverseString } from '../reverse-text/service';

export function createPalindrome(
  input: string,
  lastChar: boolean // only checkbox is need here to handle it [instead of two combo boxes]
) {
  if (!input) {
    return '';
  }
  let result: string;
  let reversedString: string;

  // reverse the whole input if lastChar enabled
  reversedString = lastChar
    ? reverseString(input)
    : reverseString(input.slice(0, -1));
  result = input.concat(reversedString);
  return result;
}

export function createPalindromeList(
  input: string,
  lastChar: boolean,
  multiLine: boolean
): string {
  if (!input) {
    return '';
  }
  let array: string[];
  const result: string[] = [];

  if (!multiLine) {
    return createPalindrome(input, lastChar);
  }
  else {
    array = input.split('\n');
    for (const word of array) {
      result.push(createPalindrome(word, lastChar));
    }
  }
  return result.join('\n');
}
