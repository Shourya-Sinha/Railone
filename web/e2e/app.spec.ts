import { test, expect } from '@playwright/test';
import { ADMIN_STATE, signInDemo } from './fixtures';

test.describe('guest and mPIN entry', () => {
  test('unauthenticated startup shows the RailOne mPIN screen and a read-only guest preview', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/welcome\?next=%2F$/);
    await expect(page.getByRole('heading', { name: /login using mpin/i })).toBeVisible();
    await expect(page.getByLabel('Mobile number', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /register with phone/i })).toBeVisible();
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /login using mpin/i })).toBeVisible();
    await expect(page.getByRole('switch', { name: /enable biometric login on this device/i })).toBeDisabled();
    await page.getByRole('link', { name: /guest preview.*read only/i }).click();
    await expect(page).toHaveURL(/\/guest$/);
    await expect(page.getByRole('heading', { name: /explore the prototype/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /browse sample stations/i })).toBeVisible();
  });

  test('protected pages redirect to mPIN entry and reject an incorrect mPIN', async ({ page }) => {
    await page.goto('/wallet');
    await expect(page).toHaveURL(/\/welcome\?next=%2Fwallet/);
    await page.getByLabel('Mobile number', { exact: true }).fill('9876543210');
    await page.getByLabel('Six-digit mPIN', { exact: true }).fill('000000');
    await page.getByRole('button', { name: 'Sign in securely' }).click();
    await expect(page.getByRole('alert').filter({ hasText: /incorrect mobile number or mpin/i })).toBeVisible();
  });
});

test.describe('mPIN session lifecycle', () => {
  test('remembers the phone, but requires a fresh mPIN on the next visit', async ({ page }) => {
    await page.goto('/sign-in?next=%2Fprofile');
    await signInDemo(page);
    await expect(page).toHaveURL(/\/profile$/);

    await page.reload();
    await expect(page).toHaveURL(/\/welcome\?next=%2Fprofile/);
    await expect(page.getByText(/welcome aarav sharma/i)).toBeVisible();
    await expect(page.getByLabel('Mobile number', { exact: true })).toBeHidden();
    await signInDemo(page);
    await expect(page).toHaveURL(/\/profile$/);

    await page.getByRole('button', { name: 'Sign out' }).last().click();
    await expect(page).toHaveURL(/\/welcome/);
    await expect(page.getByRole('heading', { name: /login using mpin/i })).toBeVisible();
  });
});

test.describe('demo user', () => {
  test('home shows booking card, shortcuts and demo labelling', async ({ page }) => {
    await page.goto('/');
    await signInDemo(page);
    await expect(page.getByText(/demo/i).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /^From:/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /PNR/i }).filter({ visible: true }).first()).toBeVisible();
  });

  test('PNR and running status use clearly-labelled mock data', async ({ page }) => {
    await page.goto('/');
    await signInDemo(page);
    await page.goto('/pnr?pnr=2451837690');
    await expect(page.getByText('2451837690').first()).toBeVisible();
    await expect(page.getByText(/mock|simulated|demo/i).filter({ visible: true }).first()).toBeVisible();
    await page.goto('/running-status?train=12345');
    await expect(page.getByText(/simulated|mock/i).filter({ visible: true }).first()).toBeVisible();
  });

  test('non-admins cannot open the admin console', async ({ page }) => {
    await page.goto('/');
    await signInDemo(page);
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/$/);
    const res = await page.request.get('/api/admin/stats');
    expect(res.status()).toBe(403);
  });
});

test.describe('admin', () => {
  test.use({ storageState: ADMIN_STATE });

  test('admin console: overview, stations search and logs', async ({ page }) => {
    await page.goto('/admin');
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expect(page.getByText('Users', { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await page.goto('/admin/stations?q=patna');
    await expect(page.getByRole('cell', { name: /PNBE/ })).toBeVisible();
    await page.goto('/admin/health');
    await expect(page.getByText(/operational|degraded/i)).toBeVisible();
    await page.goto('/admin/logs?tab=audit');
    await expect(page.getByRole('cell', { name: /LOGIN/ }).first()).toBeVisible();
  });
});
