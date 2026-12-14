import { describe, expect, it } from 'vitest';
import en from '../../../locales/en.yml';
import pt from '../../../locales/pt.yml';
import toolLayout from '../../layouts/tool.layout.vue?raw';
import { tools } from '../index';

describe('login-gated tools', () => {
  it('has exactly one tool that requires a Virki sign-in: the Calibre ebook converter', () => {
    expect(tools.filter((tool) => tool.requiresLogin).map((tool) => tool.path)).toEqual(['/ebook-converter']);
  });

  it('describes it in both languages', () => {
    for (const messages of [pt, en] as Record<string, any>[]) {
      const entry = messages.tools['ebook-converter'];
      for (const key of ['title', 'description', 'externalAccess']) {
        expect(entry[key]).toBeTruthy();
      }
      expect(entry.texts['coming-soon']).toBeTruthy();
      for (const key of ['checking', 'lockedTitle', 'lockedBody', 'signIn', 'unavailableTitle', 'unavailable', 'retry', 'denied', 'failed']) {
        expect(messages.virkiAuth[key], key).toBeTruthy();
      }
    }
  });

  it('is rendered behind the login gate by the tool layout, and only that way', () => {
    expect(toolLayout).toMatch(/<LoginGate v-if="route\.meta\.requiresLogin">\s*<Suspense>\s*<slot \/>\s*<\/Suspense>\s*<\/LoginGate>/);
    expect(toolLayout).toContain("import LoginGate from '@/virki/auth/LoginGate.vue'");
  });
});
