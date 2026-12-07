// Copied from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/rot13/service.ts

export function rot13(input: string): string {
  return input.replace(/[a-zA-Z]/g, (char) => {
    const charCode = char.charCodeAt(0);
    const baseCode = charCode >= 97 ? 97 : 65; // 'a' or 'A'
    return String.fromCharCode(((charCode - baseCode + 13) % 26) + baseCode);
  });
}
