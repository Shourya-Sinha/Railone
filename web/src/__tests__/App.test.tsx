import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from '../App';

vi.mock('../hooks/useAuth', () => ({
  useAuth: () => ({
    user: null,
    loading: false,
    unread: 0,
    onlineAuthenticated: false,
    rememberedAccount: null,
    login: async () => undefined,
    loginMpin: async () => undefined,
    register: async () => undefined,
    requestPhoneOtp: async () => undefined,
    registerPhone: async () => undefined,
    resetMpin: async () => undefined,
    logout: async () => undefined,
    refresh: () => undefined,
    updateUser: () => undefined,
  }),
}));

describe('signed-out entry routing', () => {
  it('shows the phone-free screenshot-style mPIN screen at the legacy /login entry URL', () => {
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /login using mpin/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/six-digit mpin/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /different user/i })).not.toBeInTheDocument();
  });

  it('keeps the mPIN screen on /sign-in and preserves email/admin access separately', () => {
    const { unmount } = render(<MemoryRouter initialEntries={['/sign-in']}><App /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /login using mpin/i })).toBeInTheDocument();
    unmount();
    render(<MemoryRouter initialEntries={['/legacy-sign-in']}><App /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
