// The smallest thing that is a wasm file: the magic bytes and the version. Tests that stand in for a downloaded engine
// hand this over, because loadEngine refuses a wasm engine that does not start with these bytes.
export const WASM_HEADER = new Uint8Array([0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00]);
