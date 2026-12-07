// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/truncate/service.ts
// Changed by the Virki: asking for more last items than the list has keeps all of them (the original dropped some).

export type SplitOperatorType = 'symbol' | 'regex';

export function truncateList(
  splitOperatorType: SplitOperatorType,
  input: string,
  splitSeparator: string,
  joinSeparator: string,
  end: boolean,
  length?: number
): string {
  let array: string[];
  let truncatedArray: string[];
  switch (splitOperatorType) {
    case 'symbol':
      array = input.split(splitSeparator);
      break;
    case 'regex':
      array = input.split(new RegExp(splitSeparator));
      break;
  }
  if (length !== undefined) {
    if (length < 0) {
      throw new Error('Length value must be a positive number.');
    }
    truncatedArray = end
      ? array.slice(0, length)
      : array.slice(Math.max(0, array.length - length), array.length);
    return truncatedArray.join(joinSeparator);
  }
  throw new Error("Length value isn't a value number.");
}
