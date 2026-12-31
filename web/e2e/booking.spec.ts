import { test, expect } from '@playwright/test';
import { pickStation, signInDemo } from './fixtures';

test('unreserved: direct journey booking → simulated UPI payment → DEMO ticket → cancel', async ({ page }) => {
  await page.goto('/');
  await signInDemo(page);
  await page.goto('/unreserved');
  await expect(page.getByRole('heading', { name: /unreserved/i })).toBeVisible();

  // Validation: cannot continue without stations
  await page.getByRole('button', { name: 'Proceed to book' }).click();
  await expect(page.getByText('Select a departure station')).toBeVisible();

  await pickStation(page, 'From', 'PNBE');
  await pickStation(page, 'To', 'ARA');
  await page.getByRole('button', { name: 'Proceed to book' }).click();

  // Book Now requires an explicit prototype-only acknowledgement before creating a server booking.
  await expect(page.getByRole('button', { name: 'Book Now' })).toBeDisabled();
  await page.getByLabel('I understand this prototype creates a simulated journey booking.').check();
  await page.getByRole('button', { name: 'Book Now' }).click();

  // Checkout: failed then successful sandbox UPI payment
  await expect(page).toHaveURL(/\/checkout\//);
  await expect(page.getByRole('heading', { name: 'Make Payment' })).toBeVisible();
  await page.getByRole('radio', { name: 'UPI' }).click();
  await page.getByRole('button', { name: 'Pay Using UPI' }).click();
  await page.getByLabel('UPI ID (sandbox)').fill('fail@demoupi');
  await page.getByRole('button', { name: /Confirm simulated payment/ }).click();
  await expect(page.getByText('Payment not completed')).toBeVisible();
  await page.getByRole('button', { name: 'Pay Using UPI' }).click();
  await page.getByLabel('UPI ID (sandbox)').fill('success@demoupi');
  await page.getByRole('button', { name: /Confirm simulated payment/ }).click();

  // Ticket
  await expect(page).toHaveURL(/\/tickets\/[^/?]+\?new=1/);
  await expect(page.getByText(/^Thank you,/)).toBeVisible();
  await expect(page.getByText('DEMO ONLY — NOT VALID FOR TRAVEL')).toBeHidden();
  await expect(page.getByText('DEMO TICKET - NOT VALID FOR ACTUAL RAILWAY TRAVEL')).toBeVisible();
  await expect(page.getByText('Dynamic preview will close in')).toBeVisible();
  await expect(page.getByText('INDIAN RAILWAYS')).toBeVisible();
  await expect(page.getByText('भारतीय रेल')).toBeVisible();
  await expect(page.getByText('RAILWAYONE PRO · SIMULATED DEMO · NOT OFFICIAL')).toBeVisible();
  await expect(page.getByText('Ticket Booking Date & Time')).toBeVisible();
  await expect(page.getByText(/^R\d{5}$/)).toBeVisible();
  await expect(page.getByText('Ticket is Non-Transferable')).toBeVisible();
  await expect(page.getByText(/^X[2-9A-Z]{9}$/)).toBeVisible();
  await expect(page.getByText(/Booking reference · DEMO-UTS-/)).toBeVisible();
  await expect(page.getByText('ACTIVE', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Booking status: CONFIRMED')).toBeVisible();
  await expect(page.getByText(/DEMO-UTS-/).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'Demo ticket QR code' })).toHaveCount(0);

  // Cancellation simulation with refund preview
  await page.getByRole('button', { name: /Cancel ticket \(simulation\)/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Cancel this demo ticket?' });
  await expect(dialog.getByText(/refund/i).filter({ visible: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel ticket' }).click();
  await expect(page.getByText(/cancelled/i).filter({ visible: true }).first()).toBeVisible();
});

test('platform ticket: declined test card then wallet payment', async ({ page }) => {
  await page.goto('/');
  await signInDemo(page);
  await page.goto('/platform?station=PNBE');
  await expect(page.getByRole('button', { name: /^Station: .*PNBE/ })).toBeVisible();
  await page.getByLabel(/I understand/).check();
  await page.getByRole('button', { name: /proceed to pay|continue|book/i }).last().click();
  await expect(page).toHaveURL(/\/checkout\//);

  await page.getByRole('radio', { name: 'Other Payment Methods' }).click();
  await page.getByRole('button', { name: 'Pay Using Other Payment Methods' }).click();
  await page.getByLabel('Card number (test)').fill('4000 0000 0000 0002');
  await page.getByLabel('Expiry (MM/YY)').fill('1230');
  await page.getByLabel('CVV').fill('123');
  await page.getByRole('button', { name: /Confirm simulated payment/ }).click();
  await expect(page.getByText('Payment not completed')).toBeVisible();

  await page.getByRole('radio', { name: /R-Wallet/ }).click();
  await page.getByRole('button', { name: 'Pay Using R-Wallet' }).click();
  await expect(page.getByText('DEMO ONLY — NOT VALID FOR TRAVEL')).toBeHidden();
  await expect(page.getByText(/DEMO-PF-/).filter({ visible: true }).first()).toBeVisible();
});
