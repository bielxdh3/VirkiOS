import { describe, expect, it } from 'vitest';
import { isSuccessfulHttpStatus } from './api-tester.service';

describe('API tester response status', () => {
  it.each([200, 201, 202, 204, 299])('shows HTTP %i as a successful response', (status) => {
    expect(isSuccessfulHttpStatus(status)).toBe(true);
  });

  it.each([0, 199, 300, 404, 500])('does not show HTTP %i as a successful response', (status) => {
    expect(isSuccessfulHttpStatus(status)).toBe(false);
  });
});
