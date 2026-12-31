import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { GuestPreviewPage, WelcomePage } from '../Welcome';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    rememberedAccount: null,
    loginMpin: vi.fn(),
    requestPhoneOtp: vi.fn(),
    resetMpin: vi.fn(),
  }),
}));

describe('welcome and guest entry pages', () => {
  it('starts on the phone-free RailOne mPIN screen with registration and read-only guest choices', () => {
    render(<MemoryRouter><WelcomePage /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /login using mpin/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/six-digit mpin/i)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Mobile number' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /register with phone/i })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: /guest preview.*read only/i })).toHaveAttribute('href', '/guest');
    expect(screen.getByRole('switch', { name: /enable biometric login on this device/i })).toBeDisabled();
  });

  it('preserves a safe post-auth destination through registration', () => {
    render(<MemoryRouter initialEntries={['/welcome?next=%2Ftickets%2Fdemo-id']}><WelcomePage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /register with phone/i })).toHaveAttribute('href', '/register?next=%2Ftickets%2Fdemo-id');
  });

  it('keeps guest access informational and read-only', () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['guest-stations'], { results: [{ code: 'PNBE', name: 'Patna Junction', city: 'Patna' }] });
    render(<QueryClientProvider client={queryClient}><MemoryRouter><GuestPreviewPage /></MemoryRouter></QueryClientProvider>);
    expect(screen.getByRole('heading', { name: /explore the prototype/i })).toBeInTheDocument();
    expect(screen.getByText(/does not create bookings or tickets/i)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /browse sample stations/i })).toBeInTheDocument();
    expect(screen.getByText('PNBE')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /sign in/i })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByRole('link', { name: /back to welcome/i })).toHaveAttribute('href', '/welcome');
  });
});
