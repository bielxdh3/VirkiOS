import { describe, expect, it } from 'vitest';
import { getOption43Infos, hasValidIPs, isValidOption43Input } from './option43-generator.service';

describe('option43-generator.service', () => {
  it('validates every non-empty line as an IPv4 address', () => {
    expect(isValidOption43Input('192.168.0.15')).toBe(true);
    expect(isValidOption43Input(' 192.168.0.15 \n10.0.0.5')).toBe(true);
    expect(isValidOption43Input('192.168.0.15\n\n')).toBe(true);

    expect(isValidOption43Input('')).toBe(false);
    expect(isValidOption43Input('  \n')).toBe(false);
    expect(isValidOption43Input('256.0.0.1')).toBe(false);
    expect(isValidOption43Input('192.168.0.15\nnot-an-ip')).toBe(false);

    expect(hasValidIPs('')).toBe(false);
    expect(hasValidIPs('not-an-ip')).toBe(false);
    expect(hasValidIPs('192.168.0.15')).toBe(true);
    expect(hasValidIPs('192.168.0.15\n10.0.0.1')).toBe(true);
  });

  it('returns no result instead of throwing when no address is valid', () => {
    expect(getOption43Infos('', 'cisco_01', 'genuine')).toBe('');
    expect(getOption43Infos('not-an-ip', 'cambium_01', 'genuine')).toBe('');
  });

  it('uses the complete IP address for Cambium and normalizes multiple Aruba addresses', () => {
    expect(getOption43Infos('10.0.0.5', 'cambium_01', 'genuine')).toContain('Value: "https://10.0.0.5"');
    expect(getOption43Infos('192.168.0.15\n10.0.0.1', 'cambium_01', 'genuine')).toContain(
      'Value: "https://192.168.0.15"',
    );
    expect(getOption43Infos('10.0.0.5\n192.168.1.2', 'aruba_01', 'cisco_01')).toContain(
      'option 43 ip 10.0.0.5 192.168.1.2',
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

  it('renders a Linux DHCPD result with the selected Wi-Fi option values', () => {
    const aruba = getOption43Infos('192.168.0.15', 'aruba_01', 'linux_01');
    expect(aruba).toBe(
      'Linux:<br />Option 43 (IP-address): 192.168.0.15<br /> You also <b>need</b>:<br />Option 60 (String): "ArubaAP".',
    );
    const cisco = getOption43Infos('192.168.0.15', 'cisco_01', 'linux_01');
    expect(cisco).toBe('Linux:<br />Option 43 (Hexadecimal): f104c0a8000f');
  });
});