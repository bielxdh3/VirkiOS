import { describe, expect, it } from 'vitest';
import { parseDmarcReportsFromXml } from 'dmarc-report-parser';

// dmarc-report-parser declares zod ^3, but the workspace forces the patched zod 4 and patches the parser to match.
function report(sourceIp: string) {
  return `<?xml version="1.0"?>
<feedback>
  <report_metadata>
    <org_name>example.net</org_name>
    <email>dmarc@example.net</email>
    <report_id>1</report_id>
    <date_range><begin>1700000000</begin><end>1700086400</end></date_range>
  </report_metadata>
  <policy_published><domain>example.com</domain><p>reject</p><pct>100</pct></policy_published>
  <record>
    <row>
      <source_ip>${sourceIp}</source_ip>
      <count>2</count>
      <policy_evaluated><disposition>reject</disposition><dkim>fail</dkim><spf>pass</spf></policy_evaluated>
    </row>
    <identifiers><header_from>example.com</header_from></identifiers>
    <auth_results><spf><domain>example.com</domain><result>pass</result></spf></auth_results>
  </record>
</feedback>`;
}

describe('dmarc-report-parser', () => {
  it.each(['192.0.2.1', '2001:db8::1', 'fe80::1%eth0'])('parses a report from %s', async (ip) => {
    const result = await parseDmarcReportsFromXml([report(ip)]);

    expect(result).toMatchObject({ totalReports: 1, totalFailures: 1, spfFailures: [] });
    expect(result.dkimFailures).toHaveLength(1);
    expect(result.reports[0].reportMetadata?.dateRange).toEqual({ begin: 1700000000, end: 1700086400 });
    expect(result.reports[0].policyPublished).toEqual({ domain: 'example.com', p: 'reject', pct: 100 });
    expect(result.reports[0].record[0].row).toMatchObject({ sourceIp: ip, count: 2 });
  });

  it.each(['not-an-ip', '2001:db8::1%eth0', 'fe80:zz%eth0'])('rejects the source address %s', async (ip) => {
    await expect(parseDmarcReportsFromXml([report(ip)])).rejects.toThrow('source_ip');
  });
});
