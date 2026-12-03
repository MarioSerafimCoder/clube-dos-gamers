import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
for (const scenario of ['success', 'failure', 'new-notice']) test(`abrir notificações · ${scenario}`, async ({ page }) => {
  let seen = 0, writes = 0, newer = false;
  const fails = scenario === 'failure';
  await page.route('**/api/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/me') return route.fulfill({ json: { id: 'notice-test', name: 'Teste', status: 'active', role: 'member' } });
    if (path === '/api/notifications') {
      const notice = { id: 1, kind: 'admin', ref: '', message: 'Novidade de teste', created: 1796300000, seen };
      return route.fulfill({ json: newer ? [{ ...notice, id: 2, message: 'Aviso recém-chegado', seen: 0 }, notice] : [notice] });
    }
    if (path === '/api/notifications/read-through') {
      writes++;
      expect(route.request().postDataJSON()).toEqual({ through: 1 });
      if (fails) return route.fulfill({ status: 503, json: { error: 'Falha ao marcar leitura' } });
      newer = scenario === 'new-notice';
      seen = 1;
      return route.fulfill({ json: { changes: 1 } });
    }
    if (path === '/api/posts') return route.fulfill({ json: { items: [], next: null, revision: 0 } });
    return route.fulfill({ status: 404, json: { error: 'Indisponível no teste' } });
  });
  await page.goto('/#/notificacoes');
  await expect(page.getByText('Novidade de teste', { exact: !fails }).first()).toBeVisible();
  if (fails) {
    await expect(page.getByRole('alert').filter({ hasText: 'Falha ao marcar leitura' })).toBeVisible();
    await expect(page.locator('.notification-dot')).toBeVisible();
  } else if (scenario === 'new-notice') {
    await expect(page.locator('.notice-row.unread')).toHaveText(/Aviso recém-chegado/);
    await expect(page.locator('.notification-dot')).toBeVisible();
  } else {
    await expect(page.locator('.notification-dot')).toHaveCount(0);
    await expect(page.locator('.notice-row.unread')).toHaveCount(0);
  }
  expect(writes).toBe(1);
});
