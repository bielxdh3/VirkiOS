export const PGP_RSA_BITS_MIN = 2048;
export const PGP_RSA_BITS_MAX = 16384;

export function isValidPgpRsaBits(value: number) {
  return Number.isInteger(value) && value >= PGP_RSA_BITS_MIN && value <= PGP_RSA_BITS_MAX && value % 8 === 0;
}