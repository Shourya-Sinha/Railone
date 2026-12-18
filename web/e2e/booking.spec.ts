import { test, expect } from '@playwright/test';
import { DEMO_STATE, pickStation } from './fixtures';

test.use({ storageState: DEMO_STATE });

test('unreserved: journey → train type → passengers → review → simulated UPI payment → DEMO ticket → cancel', async ({ page }) => {
  await page.goto('/unreserved');
  await expect(page.getByRole('heading', { name: /unreserved/i })).toBeVisible();

  // Validation: cannot continue without stations
  await page.getByRole('button', { name: 'Proceed to book' }).click();
  await expect(page.getByText('Select a departure station')).toBeVisible();

  await pickStation(page, 'From', 'PNBE');
  await pickStation(page, 'To', 'ARA');
  await page.getByRole('button', { name: 'Proceed to book' }).click();

  // Unreserved bookings select a category, not a specific train/service.
  await expect(page.getByRole('radiogroup', { name: 'Train type' })).toBeVisible();
  await expect(page.getByText('No individual train selected')).toBeVisible();
  await page.getByRole('radio', { name: /Ordinary/ }).click();

  // Passengers: invalid combo is blocked, then fixed
  await page.getByRole('button', { name: 'Decrease Adult' }).click();
  await expect(page.getByText('Add at least one passenger')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Review booking' })).toBeDisabled();
  await page.getByRole('button', { name: 'Increase Adult' }).click();
  await page.getByRole('button', { name: 'Increase Child' }).click();
  await expect(page.getByText(/DEMO-FARE/).filter({ visible: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Review booking' }).click();

  // Review requires demo acknowledgement
  await expect(page.getByText('Demo acknowledgement')).toBeVisible();
  await page.getByRole('button', { name: /Confirm & proceed to pay/ }).click();
  await expect(page.getByRole('alert').filter({ hasText: /confirm|acknowledge|tick/i })).toBeVisible();
  await page.getByLabel('I understand this prototype creates a simulated journey booking.').check();
  await page.getByRole('button', { name: /Confirm & proceed to pay/ }).click();

  // Checkout: failed then successful sandbox UPI payment
  await expect(page).toHaveURL(/\/checkout\//);
  await page.getByRole('radio', { name: /Demo UPI/ }).click();
  await page.getByLabel('UPI ID (sandbox)').fill('fail@demoupi');
  await page.getByRole('button', { name: /\(simulated\)$/ }).click();
  await expect(page.getByText('Payment not completed')).toBeVisible();
  await page.getByLabel('UPI ID (sandbox)').fill('success@demoupi');
  await page.getByRole('button', { name: /\(simulated\)$/ }).click();

  // Ticket
  await expect(page).toHaveURL(/\/tickets\/[^/?]+\?new=1/);
  await expect(page.getByText(/^Thank you,/)).toBeVisible();
  await expect(page.getByText('DEMO ONLY — NOT VALID FOR TRAVEL')).toBeHidden();
  await expect(page.getByText('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL')).toBeVisible();
  await expect(page.getByText('Dynamic preview will close in')).toBeVisible();
  await expect(page.getByText('INDIAN RAILWAY')).toBeVisible();
  await expect(page.getByText('भारतीय रेल')).toBeVisible();
  await expect(page.getByText('RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL')).toBeVisible();
  await expect(page.getByText('Ticket Booking Date & Time')).toBeVisible();
  await expect(page.getByText(/^R\d{5}$/)).toBeVisible();
  await expect(page.getByText('Ticket is Non-Transferable')).toBeVisible();
  await expect(page.getByText('Registered passenger mobile')).toBeVisible();
  await expect(page.getByText('Payment reference')).toBeVisible();
  await expect(page.getByText(/^DTXN/)).toBeVisible();
  await expect(page.getByText(/^X[2-9A-Z]{9}$/)).toBeVisible();
  await expect(page.getByText('Persisted booking reference')).toBeVisible();
  await expect(page.getByText('ACTIVE', { exact: true })).toBeVisible();
  await expect(page.getByText('CONFIRMED', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/DEMO-UTS-/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'Demo ticket QR code' })).toBeVisible();

  // Cancellation simulation with refund preview
  await page.getByRole('button', { name: /Cancel ticket \(simulation\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this demo ticket?' });
  await expect(dialog.getByText(/refund/i).filter({ visible: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel ticket' }).click();
  await expect(page.getByText(/cancelled/i).filter({ visible: true }).first()).toBeVisible();
});

test('platform ticket: declined test card then wallet payment', async ({ page }) => {
  await page.goto('/platform?station=PNBE');
  await expect(page.getByRole('button', { name: /^Station: .*PNBE/ })).toBeVisible();
  await page.getByLabel(/I understand/).check();
  await page.getByRole('button', { name: /proceed to pay|continue|book/i }).last().click();
  await expect(page).toHaveURL(/\/checkout\//);

  await page.getByRole('radio', { name: /Demo card/ }).click();
  await page.getByLabel('Card number (test)').fill('4000 0000 0000 0002');
  await page.getByLabel('Expiry (MM/YY)').fill('1230');
  await page.getByLabel('CVV').fill('123');
  await page.getByRole('button', { name: /\(simulated\)$/ }).click();
  await expect(page.getByText('Payment not completed')).toBeVisible();

  await page.getByRole('radio', { name: /Demo wallet/ }).click();
  await page.getByRole('button', { name: /\(simulated\)$/ }).click();
  await expect(page.getByText('DEMO ONLY — NOT VALID FOR TRAVEL')).toBeHidden();
  await expect(page.getByText(/DEMO-PF-/).filter({ visible: true }).first()).toBeVisible();
});
