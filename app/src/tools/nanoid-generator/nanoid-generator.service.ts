import { customAlphabet, nanoid } from 'nanoid';
import { lowercase, nolookalikes, numbers, uppercase } from 'nanoid-dictionary';

const symbols = '-_';

export function createNanoid({
  length = 21,
  withLowercase = true,
  withUppercase = true,
  withNumbers = true,
  withSymbols = true,
  excludeLookalikes = false,
}: {
  length?: number;
  withLowercase?: boolean;
  withUppercase?: boolean;
  withNumbers?: boolean;
  withSymbols?: boolean;
  excludeLookalikes?: boolean;
}) {
  let alphabet = '';

  if (!withLowercase && !withUppercase && !withNumbers && !withSymbols) {
    if (excludeLookalikes) {
      return customAlphabet(nolookalikes, length);
    }
    return () => nanoid(length);
  }

  alphabet = [
    withLowercase ? lowercase : '',
    withUppercase ? uppercase : '',
    withNumbers ? numbers : '',
    withSymbols ? symbols : '',
  ].join('');

  if (excludeLookalikes) {
    const allowed = `${nolookalikes}${withSymbols ? symbols : ''}`;
    alphabet = alphabet.split('').filter((char) => allowed.includes(char)).join('');
  }

  return customAlphabet(alphabet, length);
}
