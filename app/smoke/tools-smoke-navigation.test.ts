import { describe, expect, it, vi } from 'vitest';
import type { Frame, Request } from '@playwright/test';
import {
  isMainDocumentNavigationRequest,
  smokeToolLabelTimeoutMs,
  smokeToolNavigationTimeoutMs,
  smokeToolNavigationWaitUntil,
  smokeToolReadySelector,
  smokeToolReadyTimeoutMs,
} from './tools-smoke-navigation';

describe('main document navigation tracking', () => {
  it('waits for response commit then a bounded visible tool root', () => {
    expect(smokeToolNavigationWaitUntil).toBe('commit');
    expect(smokeToolNavigationTimeoutMs).toBe(10_000);
    expect(smokeToolReadySelector).toBe('.tool-content, main');
    expect(smokeToolReadyTimeoutMs).toBe(8_000);
    expect(smokeToolLabelTimeoutMs).toBe(2_000);
  });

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

  it('accepts a document title when the page has no h1', async () => {
    const smokeNavigation = await import('./tools-smoke-navigation').catch(() => undefined);
    const hasSmokePageLabel = Reflect.get(smokeNavigation ?? {}, 'hasSmokePageLabel') as
      | ((title: string, headings: readonly string[]) => boolean)
      | undefined;
    expect(hasSmokePageLabel, 'hasSmokePageLabel should recognize title-only documents').toBeTypeOf('function');
    if (!hasSmokePageLabel) return;

    expect(hasSmokePageLabel(' Whisper ', [])).toBe(true);
    expect(hasSmokePageLabel('', ['  Tool title  '])).toBe(true);
    expect(hasSmokePageLabel('', [])).toBe(false);
  });
});
