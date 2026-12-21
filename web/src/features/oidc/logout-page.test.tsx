import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { apiFetch } from '../../lib/api';
import LogoutPage from './logout-page';

vi.mock('../../lib/api', () => ({ apiFetch: vi.fn() }));

function renderLogout(path: string, status: AuthContextValue['status'] = 'authenticated', logout = vi.fn().mockResolvedValue(undefined)) {
  const auth = {
    status,
    user: status === 'authenticated' ? { id: 7, username: 'alice' } : null,
    logout,
  } as unknown as AuthContextValue;
  const page = (session: AuthContextValue) => (
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={session}>
          <Routes>
            <Route path='/oidc/logout' element={<LogoutPage />} />
            <Route path='/' element={<div>平台首页</div>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </StrictMode>
  );
  const { rerender } = render(page(auth));
  return () => rerender(page({ ...auth, status: 'anonymous', user: null }));
}

describe('Hydra RP-initiated logout', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
  });

  it('waits for session bootstrap before checking the logout challenge', () => {
    renderLogout('/oidc/logout?logout_challenge=abc', 'loading');
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('rejects missing or duplicate logout challenges without calling the backend', () => {
    renderLogout('/oidc/logout?logout_challenge=a&logout_challenge=b');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('previews once in StrictMode and accepts authenticated logout before local sign-out', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const replace = vi.fn();
    vi.stubGlobal('location', { ...window.location, replace });
    vi.mocked(apiFetch)
      .mockResolvedValue({ redirectTo: null, clientName: null })
      .mockResolvedValueOnce({ redirectTo: null, clientName: 'Portal' })
      .mockResolvedValueOnce({ redirectTo: 'https://127.0.0.1:5173/oauth2/sessions/logout?logout_verifier=v1', clientName: null });

    try {
      const signOut = renderLogout('/oidc/logout?logout_challenge=ch%2B1', 'authenticated', logout);
      expect(await screen.findByText(/Portal/)).toBeInTheDocument();
      expect(screen.getByText(/alice/)).toBeInTheDocument();
      expect(apiFetch).toHaveBeenCalledExactlyOnceWith(
        '/me/oidc/logout',
        { method: 'POST', body: { challenge: 'ch+1' } },
        true,
      );

      await userEvent.click(screen.getByRole('button', { name: '确认退出' }));
      await waitFor(() => expect(replace).toHaveBeenCalledWith('https://127.0.0.1:5173/oauth2/sessions/logout?logout_verifier=v1'));
      expect(apiFetch).toHaveBeenLastCalledWith(
        '/me/oidc/logout',
        { method: 'POST', body: { challenge: 'ch+1', allow: true } },
        true,
      );
      expect(logout).toHaveBeenCalledTimes(1);
      signOut();
      expect(apiFetch).toHaveBeenCalledTimes(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('supports anonymous logout cancellation and navigates back home without calling logout', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    vi.mocked(apiFetch)
      .mockResolvedValueOnce({ redirectTo: null, clientName: null })
      .mockResolvedValueOnce({ redirectTo: null, clientName: null });

    renderLogout('/oidc/logout?logout_challenge=abc', 'anonymous', logout);
    expect(await screen.findByText(/确认退出登录/)).toBeInTheDocument();
    expect(apiFetch).toHaveBeenCalledExactlyOnceWith(
      '/auth/oidc/logout',
      { method: 'POST', body: { challenge: 'abc' } },
      false,
    );

    await userEvent.click(screen.getByRole('button', { name: '取消' }));
    expect(await screen.findByText('平台首页')).toBeInTheDocument();
    expect(apiFetch).toHaveBeenLastCalledWith(
      '/auth/oidc/logout',
      { method: 'POST', body: { challenge: 'abc', allow: false } },
      false,
    );
    expect(logout).not.toHaveBeenCalled();
  });

  it('shows a safe error when the logout challenge is expired or mismatched', async () => {
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error('sensitive-backend-error'));
    renderLogout('/oidc/logout?logout_challenge=expired');
    const alert = await screen.findByRole('alert');
    expect(alert).toBeInTheDocument();
    expect(alert).not.toHaveTextContent('sensitive-backend-error');
  });
});
