// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/number/arithmetic-sequence/service.ts

export function generateArithmeticSequence(
  firstTerm: number,
  commonDifference: number,
  numberOfTerms: number,
  separator: string
): string {
  const sequence: number[] = [];
  for (let i = 0; i < numberOfTerms; i++) {
    const term = firstTerm + i * commonDifference;
    sequence.push(term);
  }
  return sequence.join(separator);
}
