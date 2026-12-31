import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../Login';

const auth = vi.hoisted(() => ({
  rememberedAccount: null as { phone: string; name: string } | null,
  loginMpin: vi.fn(async () => undefined),
  requestPhoneOtp: vi.fn(async () => undefined),
  resetMpin: vi.fn(async () => undefined),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

describe('phone mPIN sign-in', () => {
  beforeEach(() => {
    auth.rememberedAccount = null;
    auth.loginMpin.mockReset();
    auth.requestPhoneOtp.mockReset();
    auth.resetMpin.mockReset();
  });

  it('greets the remembered user and offers a different-user phone entry', async () => {
    auth.rememberedAccount = { phone: '9876543210', name: 'Aarav Sharma' };
    const user = userEvent.setup();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    expect(screen.getByText('Welcome Aarav Sharma!')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Different User?' }));
    expect(screen.getByRole('textbox', { name: 'Mobile number' })).toBeInTheDocument();
  });

  it('sends a phone and six-digit mPIN to the server', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await user.type(screen.getByRole('textbox', { name: 'Mobile number' }), '9876543210');
    await user.type(screen.getByLabelText('Six-digit mPIN'), '246810');
    await user.click(screen.getByRole('button', { name: 'Sign in securely' }));
    await waitFor(() => expect(auth.loginMpin).toHaveBeenCalledWith('9876543210', '246810'));
  });

  it('requests a demo reset OTP, then submits the verified code and new mPIN', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Reset mPIN?' }));
    await user.type(screen.getByRole('textbox', { name: 'Mobile number' }), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Send demo OTP' }));
    await waitFor(() => expect(auth.requestPhoneOtp).toHaveBeenCalledWith('9876543210', 'RESET_MPIN'));
    expect(screen.getByText(/check the api server terminal/i)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Six-digit OTP' }), '123456');
    await user.type(screen.getByLabelText('New six-digit mPIN'), '654321');
    await user.type(screen.getByLabelText('Confirm new mPIN'), '654321');
    await user.click(screen.getByRole('button', { name: 'Save new mPIN' }));
    await waitFor(() => expect(auth.resetMpin).toHaveBeenCalledWith({ phone: '9876543210', otp: '123456', mpin: '654321' }));
  });

  it('explains that web biometrics do not pretend to authenticate', () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    const biometricSwitch = screen.getByRole('switch', { name: /enable biometric login on this device/i });
    expect(biometricSwitch).toBeDisabled();
    expect(screen.getByText(/web biometric verification is not configured/i)).toBeInTheDocument();
  });
});
