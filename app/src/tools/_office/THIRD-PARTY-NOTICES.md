# Third-party notices

## officecrypto-tool

`decrypt-ooxml.ts` adapts the ECMA-376 Standard and Agile decryption routines from
[officecrypto-tool](https://github.com/zurmokeeper/officecrypto-tool), version
0.0.19 at commit `a9c18b89c58b95439d40a531fae6fcc0d5c77e4f`. The adaptation uses the
existing SheetJS CFB reader, browser WebCrypto for Agile key derivation, and the
project's Vite Node crypto polyfill for Standard encryption. The complete MIT
license text is in `officecrypto-tool-LICENSE.txt`.
