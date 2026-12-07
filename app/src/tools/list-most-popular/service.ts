// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/list/find-most-popular/service.ts, and itemCounter and specialCharMap from src/utils/string.ts.
// Changed by the Virki: the counter has no prototype, so items such as "constructor" or "__proto__" are counted;
// and the sorted items stay a list of pairs, as an object would move numbers such as "10" to the front.

const specialCharMap: { [key: string]: string } = {
  '': '␀',
  ' ': '␣',
  '\n': '↲',
  '\t': '⇥',
  '\r': '␍',
  '\f': '␌',
  '\v': '␋'
};

function itemCounter(
  array: string[],
  ignoreItemCase: boolean
): { [key: string]: number } {
  const dict: { [key: string]: number } = Object.create(null);
  for (const item of array) {
    let key = ignoreItemCase ? item.toLowerCase() : item;

    if (Object.hasOwn(specialCharMap, key)) {
      key = specialCharMap[key];
    }

    dict[key] = (dict[key] || 0) + 1;
  }
  return dict;
}

export type SplitOperatorType = 'symbol' | 'regex';
export type DisplayFormat = 'count' | 'percentage' | 'total';
export type SortingMethod = 'count' | 'alphabetic';

// Function that sorts the dict created with dictMaker based on the chosen sorting method
function dictSorter(
  dict: { [key: string]: number },
  sortingMethod: SortingMethod
): [string, number][] {
  let sortedArray: [string, number][];
  switch (sortingMethod) {
    case 'count':
      sortedArray = Object.entries(dict).sort(
        ([, countA], [, countB]) => countB - countA
      );
      break;
    case 'alphabetic':
      sortedArray = Object.entries(dict).sort(([keyA], [keyB]) => {
        return keyA.localeCompare(keyB);
      });
      break;
    default:
      sortedArray = Object.entries(dict);
      break;
  }
  return sortedArray;
}

// Function that prepares the output of dictSorter based on the chosen display format
function displayFormater(
  entries: [string, number][],
  displayFormat: DisplayFormat
): string[] {
  const formattedOutput: string[] = [];
  const total = entries.reduce((acc, [, val]) => acc + val, 0);

  switch (displayFormat) {
    case 'percentage':
      entries.forEach(([key, value]) => {
        formattedOutput.push(
          `${key}: ${value} (${((value / total) * 100).toFixed(2)}%)`
        );
      });
      break;
    case 'total':
      entries.forEach(([key, value]) => {
        formattedOutput.push(`${key}: ${value} (${value} / ${total})`);
      });
      break;
    case 'count':
      entries.forEach(([key, value]) => {
        formattedOutput.push(`${key}: ${value}`);
      });
      break;
  }
  return formattedOutput;
}

export function TopItemsList(
  splitOperatorType: SplitOperatorType,
  sortingMethod: SortingMethod,
  displayFormat: DisplayFormat,
  splitSeparator: string,
  input: string | string[],
  deleteEmptyItems: boolean,
  ignoreItemCase: boolean,
  trimItems: boolean
): string {
  if (!input) {
    return '';
  }

  let array: string[];
  if (typeof input === 'string') {
    switch (splitOperatorType) {
      case 'symbol':
        array = input.split(splitSeparator);
        break;
      case 'regex':
        array = input
          .split(new RegExp(splitSeparator))
          .filter((item) => item !== '');
        break;
    }
  } else {
    array = input;
  }

  // Trim items if required
  if (trimItems) {
    array = array.map((item) => item.trim());
  }

  // Delete empty items after initial split
  if (deleteEmptyItems) {
    array = array.filter((item) => item !== '');
  }

  // Transform the array into dict
  const unsortedDict = itemCounter(array, ignoreItemCase);

  // Sort the list if required
  const sortedEntries = dictSorter(unsortedDict, sortingMethod);

  // Format the output with desired format
  const formattedOutput = displayFormater(sortedEntries, displayFormat);

  return formattedOutput.join('\n');
}
