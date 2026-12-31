import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { RegisterPage } from '../Register';

const auth = vi.hoisted(() => ({
  requestPhoneOtp: vi.fn(async () => undefined),
  registerPhone: vi.fn(async () => undefined),
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => auth }));

describe('phone registration', () => {
  beforeEach(() => {
    auth.requestPhoneOtp.mockReset();
    auth.registerPhone.mockReset();
  });

  it('requests a demo OTP and registers only after the six-digit code and mPIN are entered', async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><RegisterPage /></MemoryRouter>);
    await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Priya Verma');
    await user.type(screen.getByRole('textbox', { name: 'Mobile number' }), '9876543210');
    await user.click(screen.getByRole('button', { name: 'Send demo OTP' }));
    await waitFor(() => expect(auth.requestPhoneOtp).toHaveBeenCalledWith('9876543210', 'REGISTER'));
    expect(screen.getByText(/check the api server terminal/i)).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Six-digit OTP' }), '123456');
    await user.type(screen.getByLabelText('Create six-digit mPIN'), '246810');
    await user.type(screen.getByLabelText('Confirm mPIN'), '246810');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /verify otp.*create account/i }));
    await waitFor(() => expect(auth.registerPhone).toHaveBeenCalledWith({ name: 'Priya Verma', phone: '9876543210', otp: '123456', mpin: '246810' }));
  });
});
