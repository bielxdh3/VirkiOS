import { type Locator, type Page, expect, test } from '@playwright/test';
import { parse } from 'yaml';

const formItem = (scope: Page | Locator, label: string) => {
  // `filter({ has })` treats the inner selector as relative to the candidate, so a nested
  // locator's scope chain would never match inside the form item. Re-root it on the page.
  const page = typeof (scope as Locator).page === 'function' ? (scope as Locator).page() : (scope as Page);
  return scope
    .locator('.n-form-item')
    .filter({ has: page.locator('.n-form-item-label').getByText(label, { exact: true }) });
};

const card = (page: Page, title: string) =>
  page
    .locator('.n-card')
    .filter({ has: page.locator('.n-card-header__main', { hasText: title }) })
    .first();

const output = (page: Page) => page.locator('.n-tab-pane:visible').getByTestId('area-content');

async function outputYaml(page: Page) {
  const text = (await output(page).innerText()).replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();
  return parse(text);
}

async function tab(page: Page, label: string) {
  const tabs = card(page, 'Output YAML');
  await tabs.locator('.n-tabs-tab').getByText(label, { exact: true }).click();
  await expect(tabs.locator('.n-tabs-tab--active')).toContainText(label);
}

async function chooseMany(page: Page, formItemLocator: Locator, labels: string[]) {
  await formItemLocator.locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);

  for (const label of labels) {
    const entry = menu.locator('.n-base-select-option:visible').getByText(label, { exact: true });
    for (let step = 0; step < 40 && (await entry.count()) === 0; step++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(20);
    }
    await expect(entry).toHaveCount(1);
    await entry.click();
  }

  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
}

async function choose(page: Page, formItemLocator: Locator, label: string) {
  await formItemLocator.locator('.n-base-selection').click();
  const menu = page.locator('.n-base-select-menu:visible');
  await expect(menu).toHaveCount(1);
  const entry = menu.locator('.n-base-select-option:visible').getByText(label, { exact: true });
  await expect(entry).toHaveCount(1);
  await entry.click();
  await expect(menu).toBeHidden();
}

async function fillDynamicInputs(list: Locator, values: string[]) {
  const rows = list.locator('.n-dynamic-input-item');
  for (const [index, value] of values.entries()) {
    if (index === 0) {
      if ((await rows.count()) === 0) {
        await list.getByRole('button').click();
        await expect(rows).toHaveCount(1);
      }
    } else {
      await rows.nth(0).locator('.n-dynamic-input-item__action button').nth(1).click();
      await expect(rows).toHaveCount(index + 1);
    }
    const input = rows.nth(index).locator('input').first();
    await input.fill(value);
    await input.blur();
  }
}

const resources = [
  { label: 'pods (core)', value: 'pods' },
  { label: 'services (core)', value: 'services' },
  { label: 'configmaps (core)', value: 'configmaps' },
  { label: 'secrets (core)', value: 'secrets' },
  { label: 'endpoints (core)', value: 'endpoints' },
  { label: 'nodes (core)', value: 'nodes' },
  { label: 'namespaces (core)', value: 'namespaces' },
  { label: 'deployments (apps)', value: 'deployments' },
  { label: 'daemonsets (apps)', value: 'daemonsets' },
  { label: 'statefulsets (apps)', value: 'statefulsets' },
  { label: 'replicasets (apps)', value: 'replicasets' },
  { label: 'jobs (batch)', value: 'jobs' },
  { label: 'cronjobs (batch)', value: 'cronjobs' },
  { label: 'ingresses (networking.k8s.io)', value: 'ingresses' },
  { label: 'networkpolicies (networking.k8s.io)', value: 'networkpolicies' },
  { label: 'roles (rbac.authorization.k8s.io)', value: 'roles' },
  { label: 'rolebindings (rbac.authorization.k8s.io)', value: 'rolebindings' },
  { label: 'clusterroles (rbac.authorization.k8s.io)', value: 'clusterroles' },
  { label: 'clusterrolebindings (rbac.authorization.k8s.io)', value: 'clusterrolebindings' },
];

const defaultRole = {
  apiVersion: 'rbac.authorization.k8s.io/v1',
  kind: 'Role',
  metadata: { name: 'example-role', namespace: 'default' },
  rules: [{ apiGroups: ['*'], resources: ['*'], verbs: ['get', 'list'] }],
};

const defaultBinding = {
  apiVersion: 'rbac.authorization.k8s.io/v1',
  kind: 'RoleBinding',
  metadata: { name: 'example-role-binding', namespace: 'default' },
  subjects: [{ kind: 'User', name: 'alice' }],
  roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role', name: 'example-role' },
};

test.describe('Tool - Kubernetes RBAC generator', () => {
  test('generates the default Role and RoleBinding YAML in both tabs', async ({ page }) => {
    await page.goto('/k8s-rbac-generator');

    await expect.poll(() => outputYaml(page)).toEqual(defaultRole);

    await tab(page, 'RoleBinding YAML');
    await expect.poll(() => outputYaml(page)).toEqual(defaultBinding);
  });

  test('uses the custom name and namespace and switches between namespaced and cluster resources', async ({ page }) => {
    await page.goto('/k8s-rbac-generator');

    await formItem(page, 'Role Name:').locator('input').fill('app-role');
    await formItem(page, 'Namespace').locator('input').fill('team-a');

    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      metadata: { name: 'app-role', namespace: 'team-a' },
    });

    await tab(page, 'RoleBinding YAML');
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultBinding,
      metadata: { name: 'app-role-binding', namespace: 'team-a' },
      roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role', name: 'app-role' },
    });

    await formItem(page, 'Role Type').locator('.n-switch').click();
    await expect(formItem(page, 'Namespace')).toHaveCount(0);

    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultBinding,
      kind: 'ClusterRoleBinding',
      metadata: { name: 'app-role-binding' },
      roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'ClusterRole', name: 'app-role' },
    });

    await tab(page, 'Role YAML');
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      kind: 'ClusterRole',
      metadata: { name: 'app-role' },
    });

    await formItem(page, 'Role Type').locator('.n-switch').click();
    await expect(formItem(page, 'Namespace').locator('input')).toHaveValue('team-a');
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      metadata: { name: 'app-role', namespace: 'team-a' },
    });
  });

  test('emits every resource, verb and subject option and supports adding and removing entries', async ({ page }) => {
    await page.goto('/k8s-rbac-generator');

    await formItem(page, 'Role Name:').locator('input').fill('all-access');
    await formItem(page, 'Namespace').locator('input').fill('prod');

    const rulesCard = card(page, 'Rules');
    const ruleCards = rulesCard.locator('.n-card');
    await expect(ruleCards).toHaveCount(1);
    const rule = ruleCards.first();

    await chooseMany(
      page,
      formItem(rule, 'Resources'),
      resources.map(resource => resource.label),
    );
    await fillDynamicInputs(formItem(rule, 'Resource Names (optional)').locator('.n-dynamic-input'), [
      'config-a',
      'secret-b',
    ]);
    await chooseMany(page, formItem(rule, 'Verbs'), [
      'watch',
      'create',
      'update',
      'patch',
      'delete',
      'deletecollection',
    ]);

    const allVerbsRule = {
      apiGroups: ['', 'apps', 'batch', 'networking.k8s.io', 'rbac.authorization.k8s.io'],
      resources: resources.map(resource => resource.value),
      resourceNames: ['config-a', 'secret-b'],
      verbs: ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete', 'deletecollection'],
    };

    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      metadata: { name: 'all-access', namespace: 'prod' },
      rules: [allVerbsRule],
    });

    await rulesCard.getByRole('button', { name: '+ Add Rule', exact: true }).click();
    await expect(ruleCards).toHaveCount(2);
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      metadata: { name: 'all-access', namespace: 'prod' },
      rules: [allVerbsRule, { apiGroups: ['*'], resources: ['*'], verbs: ['*'] }],
    });

    await ruleCards.nth(1).getByRole('button', { name: 'Remove Rule', exact: true }).click();
    await expect(ruleCards).toHaveCount(1);
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultRole,
      metadata: { name: 'all-access', namespace: 'prod' },
      rules: [allVerbsRule],
    });

    const subjectsCard = card(page, 'Subjects');
    const subjectCards = subjectsCard.locator('.n-card');
    await expect(subjectCards).toHaveCount(1);

    await subjectsCard.getByRole('button', { name: '+ Add Subject', exact: true }).click();
    await expect(subjectCards).toHaveCount(2);
    const groupSubject = subjectCards.nth(1);
    await choose(page, formItem(groupSubject, 'Kind'), 'Group');
    await formItem(groupSubject, 'Name').locator('input').fill('devs');

    await subjectsCard.getByRole('button', { name: '+ Add Subject', exact: true }).click();
    await expect(subjectCards).toHaveCount(3);
    const defaultNamespaceSubject = subjectCards.nth(2);
    await choose(page, formItem(defaultNamespaceSubject, 'Kind'), 'ServiceAccount');
    await formItem(defaultNamespaceSubject, 'Name').locator('input').fill('ci-bot');
    await expect(formItem(defaultNamespaceSubject, 'Namespace').locator('input')).toHaveValue('');

    await subjectsCard.getByRole('button', { name: '+ Add Subject', exact: true }).click();
    await expect(subjectCards).toHaveCount(4);
    const explicitNamespaceSubject = subjectCards.nth(3);
    await choose(page, formItem(explicitNamespaceSubject, 'Kind'), 'ServiceAccount');
    await formItem(explicitNamespaceSubject, 'Name').locator('input').fill('runner');
    await formItem(explicitNamespaceSubject, 'Namespace').locator('input').fill('ops');

    const subjects = [
      { kind: 'User', name: 'alice' },
      { kind: 'Group', name: 'devs' },
      { kind: 'ServiceAccount', name: 'ci-bot', namespace: 'prod' },
      { kind: 'ServiceAccount', name: 'runner', namespace: 'ops' },
    ];

    await tab(page, 'RoleBinding YAML');
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultBinding,
      metadata: { name: 'all-access-binding', namespace: 'prod' },
      subjects,
      roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role', name: 'all-access' },
    });

    await subjectsCard.getByRole('button', { name: '+ Add Subject', exact: true }).click();
    await expect(subjectCards).toHaveCount(5);
    await subjectCards.nth(4).getByRole('button', { name: 'Remove Subject', exact: true }).click();
    await expect(subjectCards).toHaveCount(4);
    await expect.poll(() => outputYaml(page)).toEqual({
      ...defaultBinding,
      metadata: { name: 'all-access-binding', namespace: 'prod' },
      subjects,
      roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role', name: 'all-access' },
    });
  });
});