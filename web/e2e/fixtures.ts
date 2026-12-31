import type { Page } from '@playwright/test';

export const DEMO = { phone: process.env.SEED_DEMO_PHONE ?? '9876543210', mpin: process.env.SEED_DEMO_MPIN ?? '123456' };
export const ADMIN = { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@railwayone.dev', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin@12345' };
export const ADMIN_STATE = 'test-results/.auth/admin.json';

export async function signInDemo(page: Page) {
  const phoneInput = page.getByLabel('Mobile number', { exact: true });
  if (await phoneInput.count()) await phoneInput.fill(DEMO.phone);
  await page.getByLabel('Six-digit mPIN', { exact: true }).fill(DEMO.mpin);
  await page.getByRole('button', { name: 'Sign in securely' }).click();
}

/** Opens a station field and picks a station by searching its code. */
export async function pickStation(page: Page, field: 'From' | 'To' | 'Station', code: string) {
  await page.getByRole('button', { name: new RegExp(`^${field}:`) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('combobox', { name: 'Search stations' }).fill(code);
  await dialog.getByRole('listbox', { name: 'Matching stations' }).getByRole('option').filter({ hasText: code }).first().click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
}
