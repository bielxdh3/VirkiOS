// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/randomize-case/service.ts

export function randomizeCase(input: string): string {
  return input
    .split('')
    .map((char) =>
      Math.random() < 0.5 ? char.toLowerCase() : char.toUpperCase()
    )
    .join('');
}
