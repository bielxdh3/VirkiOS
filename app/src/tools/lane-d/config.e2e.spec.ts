import { type Page, expect, test } from '@playwright/test';

const formItem = (page: Page, label: string) =>
  page.locator('.n-form-item').filter({ has: page.getByText(label, { exact: true }) });

test.describe('Tool - tcpdump generator', () => {
  const choose = async (page: Page, label: string, option: string) => {
    await formItem(page, label).locator('.n-base-selection').click();
    await page.locator('.n-base-select-option:visible').filter({ hasText: option }).click();
  };

  test('builds the command from every filter and checkbox', async ({ page }) => {
    await page.goto('/tcpdump-generator');
    const generated = page.getByTestId('area-content');
    await expect(generated).toHaveText('tcpdump');

    await page.getByPlaceholder('e.g., eth0', { exact: true }).fill('eth0');
    await page.getByPlaceholder('e.g., 192.168.1.1', { exact: true }).fill('10.0.0.1');
    await page.getByPlaceholder('e.g., 192.168.1.2', { exact: true }).fill('10.0.0.2');
    await page.getByPlaceholder('e.g., 443', { exact: true }).fill('443');
    await page.getByPlaceholder('e.g., 80', { exact: true }).fill('80');
    await page.getByPlaceholder('e.g., 100', { exact: true }).fill('100');
    await page.getByPlaceholder('e.g., capture.pcap', { exact: true }).fill('capture.pcap');
    await page.getByPlaceholder('e.g., src port 443 and dst 10.0.0.1', { exact: true }).fill('tcp[tcpflags] & tcp-syn != 0');

    await formItem(page, 'Disable DNS Resolution:').locator('.n-checkbox').click();
    await formItem(page, 'Print Link-Level Header:').locator('.n-checkbox').click();
    await formItem(page, 'Quick Print:').locator('.n-checkbox').click();
    await expect(generated).toHaveText(
      'tcpdump -i eth0 src host 10.0.0.1 dst host 10.0.0.2 src port 443 dst port 80 -c 100 -n -e -q -w capture.pcap tcp[tcpflags] & tcp-syn != 0',
    );

    for (const [label, flag] of [
      ['Minimal verbosity (-v)', '-v'],
      ['Increased verbosity (-vv)', '-vv'],
      ['Maximum verbosity (-vvv)', '-vvv'],
      ['Normal', ''],
    ] as const) {
      await choose(page, 'Verbosity Level:', label);
      await expect(generated).toHaveText(
        `tcpdump -i eth0 src host 10.0.0.1 dst host 10.0.0.2 src port 443 dst port 80 -c 100 -n -e -q${flag ? ` ${flag}` : ''} -w capture.pcap tcp[tcpflags] & tcp-syn != 0`,
      );
    }

    await formItem(page, 'Disable DNS Resolution:').locator('.n-checkbox').click();
    await expect(generated).not.toContainText('-n');
  });

  test('writes every timestamp flag', async ({ page }) => {
    await page.goto('/tcpdump-generator');
    const generated = page.getByTestId('area-content');

    for (const [label, flag] of [
      ['Current time (HH:MM:SS.microsecond)', ''],
      ['No timestamp (-t)', '-t'],
      ['Timestamp as seconds since Jan 1, 1970 (-tt)', '-tt'],
      ['Delta (micro-second resolution) between current and previous line (-ttt)', '-ttt'],
      ['Current time with date (YYYY-MM-DD HH:MM:SS.microsecond) (-tttt)', '-tttt'],
      ['Delta (micro-second resolution) between current and first line (-ttttt)', '-ttttt'],
    ] as const) {
      await choose(page, 'Time Format:', label);
      await expect(generated).toHaveText(`tcpdump${flag ? ` ${flag}` : ''}`);
    }
  });
});

test.describe('Tool - Traefik Docker Compose maker', () => {
  const card = (page: Page) => page.locator('.n-card').filter({ hasText: 'Generated Compose Entry' }).last();
  const lines = async (page: Page) =>
    (await card(page).getByTestId('area-content').innerText())
      .trim()
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

  async function fillRequired(page: Page) {
    await page.getByPlaceholder('Enter service name', { exact: true }).fill('webapp');
    await page.getByPlaceholder('Enter image name', { exact: true }).fill('nginx:latest');
    await page.getByPlaceholder('Enter service hostname', { exact: true }).fill('example.com');
    await page.getByPlaceholder('Enter cert resolver name', { exact: true }).fill('letsencrypt');
    await page.getByPlaceholder('Enter email', { exact: true }).fill('admin@example.com');
  }

  test('generates the base Compose file and every optional block', async ({ page }) => {
    await page.goto('/traefik-compose-maker');
    await expect(page.getByText('Generated Compose Entry', { exact: true })).toHaveCount(0);

    await fillRequired(page);
    await expect(card(page)).toBeVisible();
    expect(await lines(page)).toEqual([
      'version: "3.3"',
      'services:',
      'traefik:',
      'image: "traefik:v2.11"',
      'container_name: "traefik"',
      'command:',
      '- "--api=true"',
      '- "--providers.docker=true"',
      '- "--providers.docker.exposedbydefault=false"',
      '- "--entrypoints.web.address=:80"',
      '- "--entrypoints.websecure.address=:443"',
      '- "--certificatesresolvers.letsencrypt.acme.httpchallenge=true"',
      '- "--certificatesresolvers.letsencrypt.acme.httpchallenge.entrypoint=web"',
      '- "--certificatesresolvers.letsencrypt.acme.email=admin@example.com"',
      '- "--certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json"',
      'labels:',
      'ports:',
      '- "80:80"',
      '- "443:443"',
      'volumes:',
      '- "./letsencrypt:/letsencrypt"',
      '- "/var/run/docker.sock:/var/run/docker.sock:ro"',
      'webapp:',
      'image: nginx:latest',
      'labels:',
      '- "traefik.enable=true"',
      '- "traefik.http.middlewares.webapp-redirect.redirectscheme.scheme=https"',
      '- "traefik.http.middlewares.webapp-redirect.redirectscheme.permanent=true"',
      '- "traefik.http.routers.webapp.rule=Host(`example.com`)"',
      '- "traefik.http.routers.webapp.entrypoints=web"',
      '- "traefik.http.routers.webapp-secure.rule=Host(`example.com`)"',
      '- "traefik.http.routers.webapp-secure.entrypoints=websecure"',
      '- "traefik.http.routers.webapp-secure.tls=true"',
      '- "traefik.http.routers.webapp-secure.tls.certresolver=letsencrypt"',
    ]);

    await formItem(page, 'Log Level (DEBUG)').getByRole('switch').click();
    await formItem(page, "Let's Encrypt Test Mode").getByRole('switch').click();
    await formItem(page, 'Enable Dashboard').getByRole('switch').click();
    await page.getByPlaceholder('Enter dashboard host name', { exact: true }).fill('dash.example.com');
    await page.getByPlaceholder('User:Password', { exact: true }).fill('user:pass');
    const port = formItem(page, 'Proxied Service Load Balancer Port:').locator('.n-input-number input');
    await port.fill('8080');
    await port.press('Tab');
    await formItem(page, 'Enable Load Balancer').getByRole('switch').click();

    expect(await lines(page)).toEqual([
      'version: "3.3"',
      'services:',
      'traefik:',
      'image: "traefik:v2.11"',
      'container_name: "traefik"',
      'command:',
      '- "--log.level=DEBUG"',
      '- "--api=true"',
      '- "--providers.docker=true"',
      '- "--providers.docker.exposedbydefault=false"',
      '- "--entrypoints.web.address=:80"',
      '- "--entrypoints.websecure.address=:443"',
      '- "--certificatesresolvers.letsencrypt.acme.httpchallenge=true"',
      '- "--certificatesresolvers.letsencrypt.acme.httpchallenge.entrypoint=web"',
      '- "--certificatesresolvers.letsencrypt.acme.caserver=https://acme-staging-v02.api.letsencrypt.org/directory"',
      '- "--certificatesresolvers.letsencrypt.acme.email=admin@example.com"',
      '- "--certificatesresolvers.letsencrypt.acme.storage=/letsencrypt/acme.json"',
      'labels:',
      '- "traefik.http.routers.dashboard.rule=Host(`dash.example.com`) && (PathPrefix(\'/api\') || PathPrefix(\'/dashboard\'))"',
      '- "traefik.http.routers.dashboard.service=api@internal"',
      '- "traefik.http.routers.dashboard.middlewares=auth"',
      '- "traefik.http.middlewares.auth.basicauth.users=user:pass"',
      'ports:',
      '- "80:80"',
      '- "443:443"',
      'volumes:',
      '- "./letsencrypt:/letsencrypt"',
      '- "/var/run/docker.sock:/var/run/docker.sock:ro"',
      'webapp:',
      'image: nginx:latest',
      'labels:',
      '- "traefik.enable=true"',
      '- "traefik.http.middlewares.webapp-redirect.redirectscheme.scheme=https"',
      '- "traefik.http.middlewares.webapp-redirect.redirectscheme.permanent=true"',
      '- "traefik.http.services.webapp.loadbalancer.server.port=8080"',
      '- "traefik.http.routers.webapp.rule=Host(`example.com`)"',
      '- "traefik.http.routers.webapp.entrypoints=web"',
      '- "traefik.http.routers.webapp-secure.rule=Host(`example.com`)"',
      '- "traefik.http.routers.webapp-secure.entrypoints=websecure"',
      '- "traefik.http.routers.webapp-secure.tls=true"',
      '- "traefik.http.routers.webapp-secure.tls.certresolver=letsencrypt"',
    ]);

    await page.getByPlaceholder('Enter service name', { exact: true }).fill('');
    await expect(page.getByText('Generated Compose Entry', { exact: true })).toHaveCount(0);
  });
});