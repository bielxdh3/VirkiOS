/** HTTP success status codes are the complete 2xx range. */
export function isSuccessfulHttpStatus(status: number) {
  return status >= 200 && status < 300;
}
