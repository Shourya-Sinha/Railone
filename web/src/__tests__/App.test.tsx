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
    login: async () => undefined,
    register: async () => undefined,
    logout: async () => undefined,
    refresh: () => undefined,
    updateUser: () => undefined,
  }),
}));

describe('signed-out entry routing', () => {
  it('shows the welcome screen at the legacy /login entry URL', () => {
    render(<MemoryRouter initialEntries={['/login']}><App /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /new user registration/i })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /welcome back/i })).not.toBeInTheDocument();
  });

  it('keeps the email/password form on the explicit sign-in route', () => {
    render(<MemoryRouter initialEntries={['/sign-in']}><App /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
