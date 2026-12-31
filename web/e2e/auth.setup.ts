import { test as setup, expect } from '@playwright/test';
import { ADMIN, ADMIN_STATE } from './fixtures';

setup('sign in as administrator', async ({ page }) => {
  await page.goto('/legacy-sign-in');
  await page.getByLabel('Email', { exact: true }).fill(ADMIN.email);
  await page.getByLabel('Password', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.context().storageState({ path: ADMIN_STATE });
});
