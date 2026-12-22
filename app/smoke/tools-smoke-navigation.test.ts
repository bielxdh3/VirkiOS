import { describe, expect, it, vi } from 'vitest';
import type { Frame, Request } from '@playwright/test';
import {
  isMainDocumentNavigationRequest,
  isExpectedSmokeRouteRedirect,
  isSmokeToolContentReady,
  smokeToolRoot,
  smokeToolLabelTimeoutMs,
  smokeToolNavigationTimeoutMs,
  smokeToolNavigationWaitUntil,
} from './tools-smoke-navigation';

describe('tool content readiness', () => {
  it('waits for a lazy tool to mount before its controls are counted', () => {
    const page = (controls: number | undefined, readyState = 'complete') => vi.stubGlobal('document', {
      readyState,
      querySelector: () => controls === undefined ? null : { querySelector: () => controls ? {} : null },
    });

    page(0);
    expect(isSmokeToolContentReady(false)).toBe(false);
    page(1);
    expect(isSmokeToolContentReady(false)).toBe(true);
    page(undefined, 'interactive');
    expect(isSmokeToolContentReady(true)).toBe(false);
    page(undefined);
    expect(isSmokeToolContentReady(true)).toBe(true);
    // A native route that has not mounted yet still shows only the site shell and its search button.
    expect(isSmokeToolContentReady(false)).toBe(false);
    vi.unstubAllGlobals();
  });
});

describe('tool root', () => {
  it('prefers the tool content over main and falls back to the body', async () => {
    const page = (...present: string[]) => ({
      locator: (selector: string) => ({ count: async () => Number(present.includes(selector)), first: () => `first ${selector}`, selector }),
    }) as unknown as Parameters<typeof smokeToolRoot>[0];

    await expect(smokeToolRoot(page('main', '.tool-content'))).resolves.toBe('first .tool-content');
    await expect(smokeToolRoot(page('main'))).resolves.toBe('first main');
    await expect(smokeToolRoot(page())).resolves.toMatchObject({ selector: 'body' });
  });
});

describe('main document navigation tracking', () => {
  it('keeps the document and label waits within the route budget', () => {
    expect(smokeToolNavigationWaitUntil).toBe('domcontentloaded');
    expect(smokeToolNavigationTimeoutMs).toBe(15_000);
    expect(smokeToolLabelTimeoutMs).toBe(6_000);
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

  it('accepts only same-origin redirects declared by the Omni migration map', () => {
    expect(isExpectedSmokeRouteRedirect('/omni/video/change-speed', '/video-speed', true)).toBe(true);
    expect(isExpectedSmokeRouteRedirect('/omni/csv/csv-to-xml', '/csv-to-data', true)).toBe(true);
    expect(isExpectedSmokeRouteRedirect('/omni/video/change-speed', '/video-rotate', true)).toBe(false);
    expect(isExpectedSmokeRouteRedirect('/omni/video/change-speed', '/video-speed', false)).toBe(false);
    expect(isExpectedSmokeRouteRedirect('/tool-without-an-alias', '/video-speed', true)).toBe(false);
  });
});
