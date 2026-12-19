import { describe, expect, it, vi } from 'vitest';
import type { Frame, Request } from '@playwright/test';
import { isMainDocumentNavigationRequest } from './tools-smoke-navigation';

describe('main document navigation tracking', () => {
  it('counts top-level document requests', () => {
    const mainFrame = {} as Frame;
    const request = {
      isNavigationRequest: vi.fn(() => true),
      frame: vi.fn(() => mainFrame),
    } as unknown as Request;

    expect(isMainDocumentNavigationRequest(request, mainFrame)).toBe(true);
  });

  it('ignores same-page history changes and non-navigation requests', () => {
    const mainFrame = {} as Frame;
    const resourceRequest = {
      isNavigationRequest: vi.fn(() => false),
      frame: vi.fn(() => mainFrame),
    } as unknown as Request;
    const childFrame = {} as Frame;
    const childNavigationRequest = {
      isNavigationRequest: vi.fn(() => true),
      frame: vi.fn(() => childFrame),
    } as unknown as Request;

    expect(isMainDocumentNavigationRequest(resourceRequest, mainFrame)).toBe(false);
    expect(isMainDocumentNavigationRequest(childNavigationRequest, mainFrame)).toBe(false);
  });
});
