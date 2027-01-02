import { describe, expect, it } from 'vitest';
import { getOption43Infos, hasValidIPs } from './option43-generator.service';

describe('option43-generator service', () => {
  it('validates that the textarea contains at least one IPv4 address', () => {
    expect(hasValidIPs('')).toBe(false);
    expect(hasValidIPs('not-an-ip')).toBe(false);
    expect(hasValidIPs('192.168.0.15')).toBe(true);
    expect(hasValidIPs('192.168.0.15\n10.0.0.1')).toBe(true);
  });

  it('returns no result instead of throwing when no address is valid', () => {
    expect(getOption43Infos('', 'cisco_01', 'genuine')).toBe('');
    expect(getOption43Infos('not-an-ip', 'cambium_01', 'genuine')).toBe('');
  });

  it('uses the full first address for the Cambium cnMaestro URL', () => {
    expect(getOption43Infos('192.168.0.15', 'cambium_01', 'genuine')).toContain(
      'Value: "https://192.168.0.15"',
    );
    expect(getOption43Infos('192.168.0.15\n10.0.0.1', 'cambium_01', 'genuine')).toContain(
      'Value: "https://192.168.0.15"',
    );
  });

  it('keeps the SmartCellGateway distinct from SmartZone with the same Ruckus value', () => {
    expect(getOption43Infos('192.168.0.15', 'ruckus_03', 'genuine')).toBe(
      getOption43Infos('192.168.0.15', 'ruckus_01', 'genuine'),
    );
    expect(getOption43Infos('192.168.0.15', 'ruckus_03', 'genuine')).toContain(
      'Value: 060c3139322e3136382e302e3135',
    );
  });
});