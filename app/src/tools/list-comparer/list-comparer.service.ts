import intersect from 'fast_array_intersect';
import diff from 'arr-diff';

export function compareLists({
  list1,
  list2,
  ignoreCase = false,
  trimItems = true,
  separator = '',
}: {
  list1: string;
  list2: string;
  separator?: string;
  ignoreCase?: boolean;
  trimItems?: boolean;
}) {
  const prepareList = (list: string) => {
    const text = ignoreCase ? (list ?? '').toLowerCase() : (list ?? '');
    // The separator is literal text, not a regular expression.
    const items = text.split('\n').flatMap((line) => (separator ? line.split(separator) : [line]));
    return items.map((item) => (trimItems ? item.trim() : item));
  };
  const list1Arr = prepareList(list1);
  const list2Arr = prepareList(list2);

  return {
    same: [...new Set(intersect([list1Arr, list2Arr]))],
    list2Not1: [...new Set(diff(list2Arr, list1Arr))],
    list1Not2: [...new Set(diff(list1Arr, list2Arr))],
  };
}
