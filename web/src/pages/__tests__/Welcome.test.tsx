import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { GuestPreviewPage, WelcomePage } from '../Welcome';

describe('welcome and guest entry pages', () => {
  it('offers sign-in, email/password registration, and a read-only guest preview', () => {
    render(<MemoryRouter><WelcomePage /></MemoryRouter>);
    expect(screen.getByRole('heading', { name: /new user registration/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /registered user.*login here/i })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByRole('link', { name: /create a demo account with name, email, and password/i })).toHaveAttribute('href', '/register');
    expect(screen.getByRole('link', { name: /continue as guest, read-only preview/i })).toHaveAttribute('href', '/guest');
    expect(screen.getByText(/independent demo prototype/i)).toBeInTheDocument();
  });

  it('preserves a safe post-auth destination through sign-in and registration links', () => {
    render(<MemoryRouter initialEntries={['/welcome?next=%2Ftickets%2Fdemo-id']}><WelcomePage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: /registered user.*login here/i })).toHaveAttribute('href', '/sign-in?next=%2Ftickets%2Fdemo-id');
    expect(screen.getByRole('link', { name: /create a demo account with name, email, and password/i })).toHaveAttribute('href', '/register?next=%2Ftickets%2Fdemo-id');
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
