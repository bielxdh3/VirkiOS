export class ServiceError extends Error {
  constructor(code, message, statusCode = 400) {
    super(message);
    this.name = 'ServiceError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

export const invalidInput = (message = 'Check the request fields and try again.') =>
  new ServiceError('INVALID_INPUT', message, 400);

export const invalidUrl = (message = 'Enter a valid HTTP or HTTPS URL.') =>
  new ServiceError('INVALID_URL', message, 400);

export const blockedAddress = () =>
  new ServiceError('SSRF_BLOCKED', 'Requests to private or reserved addresses are blocked.', 403);

export const upstreamFailure = () =>
  new ServiceError('UPSTREAM_ERROR', 'The destination could not be reached.', 502);

export const timeoutFailure = () => new ServiceError('TIMEOUT', 'The request timed out.', 504);
