import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { AuthLayout } from '../AuthLayout';

const WARNING = 'Demo prototype · mock data · not affiliated with Indian Railways';

describe('AuthLayout demo warning', () => {
  it('shows the warning only when the login screen opts in', () => {
    const { unmount } = render(<AuthLayout title="Welcome back" subtitle="Sign in" showDemoWarning>Form</AuthLayout>);
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    unmount();

    render(<AuthLayout title="Create account" subtitle="Register">Form</AuthLayout>);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });
});
