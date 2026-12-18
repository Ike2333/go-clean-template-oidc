import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../lib/api';
import { queryClient } from '../lib/query-client';
import { sessionStore } from '../lib/session';
import { AuthProvider } from './auth-provider';
import { useAuth } from './auth-context';

vi.mock('../lib/api', () => ({
  changePassword: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  refreshAccessToken: vi.fn(),
  switchOrganization: vi.fn(),
  updateMe: vi.fn(),
}));

function Harness() {
  const { user, status, changePassword, logout } = useAuth();
  return (
    <>
      <span data-testid='default-password'>{String(user?.isDefaultPassword)}</span>
      <span data-testid='auth-status'>{status}</span>
      <button type='button' onClick={() => void changePassword({ originalPwd: 'old', newPwd: 'new' })}>
        修改密码
      </button>
      <button type='button' onClick={() => void logout()}>
        退出
      </button>
    </>
  );
}

describe('AuthProvider password change', () => {
  beforeEach(() => {
    vi.mocked(api.refreshAccessToken).mockResolvedValue(false);
    vi.mocked(api.changePassword).mockResolvedValue(undefined);
    vi.mocked(api.logout).mockResolvedValue(undefined);
  });

  it('clears the active session and cached data right after the password changes', async () => {
    sessionStore.set('active-token', 900);
    queryClient.setQueryData(['permissions'], [{ id: 1 }]);

    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: '修改密码' }));

    await waitFor(() => expect(api.changePassword).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(api.logout).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'));
    expect(sessionStore.get()).toBeNull();
    expect(queryClient.getQueryData(['permissions'])).toBeUndefined();
    expect(api.getMe).not.toHaveBeenCalled();
  });

  it('clears cached server data on logout', async () => {
    render(
      <AuthProvider>
        <Harness />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByTestId('auth-status')).toHaveTextContent('anonymous'));
    queryClient.setQueryData(['permissions'], [{ id: 1 }]);

    await userEvent.click(screen.getByRole('button', { name: '退出' }));

    await waitFor(() => expect(queryClient.getQueryData(['permissions'])).toBeUndefined());
    expect(api.logout).toHaveBeenCalledTimes(1);
  });
});
