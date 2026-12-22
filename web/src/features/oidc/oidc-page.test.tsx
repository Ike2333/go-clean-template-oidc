import { StrictMode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { apiFetch } from '../../lib/api';
import OidcPage from './oidc-page';

vi.mock('../../lib/api', () => ({ apiFetch: vi.fn(), ApiError: class extends Error {} }));

const consent = {
  redirectTo: null, clientName: 'Portal', scopes: ['openid', 'profile', 'email'], passwordRequired: false,
};

function renderPage(path: string, status: AuthContextValue['status'] = 'authenticated', login: AuthContextValue['login'] = vi.fn()) {
  const auth = { status, login, user: status === 'authenticated' ? { id: 7, username: 'alice' } : null } as AuthContextValue;
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AuthContext.Provider value={auth}>
          <Routes>
            <Route path='/oidc/:stage' element={<OidcPage />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </StrictMode>,
  );
}

describe('Hydra login and consent', () => {
  beforeEach(() => { vi.mocked(apiFetch).mockReset(); });

  it('waits for session bootstrap before attempting login', () => {
    renderPage('/oidc/login?login_challenge=abc', 'loading');
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('preserves the original challenge through an anonymous login', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ redirectTo: null, clientName: 'Portal' });
    const path = '/oidc/login?login_challenge=abc%2Bdef';
    const login = vi.fn().mockResolvedValue(undefined);
    renderPage(path, 'anonymous', login);
    expect(await screen.findByText('Portal')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '选择语言' })).toAppearBefore(
      screen.getByRole('button', { name: '切换明暗模式' }),
    );
    expect(screen.getAllByRole('form')).toHaveLength(1);
    expect(screen.queryByText('创建账号')).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('用户名'), 'alice');
    await user.type(screen.getByLabelText('密码'), 'password123');
    await user.click(screen.getByRole('button', { name: '登录并继续' }));
    expect(login).toHaveBeenCalledExactlyOnceWith({
      username: 'alice', password: 'password123', loginChallenge: 'abc+def',
    });
    expect(apiFetch).toHaveBeenCalledExactlyOnceWith('/auth/oidc/anonymous',
      { method: 'POST', body: { stage: 'LOGIN', challenge: 'abc+def' } }, false);
  });

  it('allows retry without retaining the rejected password or exposing backend details', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(consent);
    const login = vi.fn().mockRejectedValue(new Error('sensitive'));
    renderPage('/oidc/login?login_challenge=abc', 'anonymous', login);
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('用户名'), 'alice');
    await user.type(screen.getByLabelText('密码'), 'wrong{Enter}');
    expect(await screen.findByRole('alert')).not.toHaveTextContent('sensitive');
    expect(screen.getByLabelText('密码')).toHaveValue('');
    expect(screen.getByLabelText('用户名')).toHaveValue('alice');
  });

  it('cancels through Hydra without sending a password', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(consent).mockReturnValueOnce(new Promise(() => {}));
    renderPage('/oidc/login?login_challenge=abc', 'anonymous');
    await userEvent.click(await screen.findByRole('button', { name: '取消' }));
    expect(apiFetch).toHaveBeenLastCalledWith('/auth/oidc/anonymous',
      { method: 'POST', body: { stage: 'LOGIN', challenge: 'abc', allow: false } }, false);
  });

  it('displays no credential form for a logged-in user and rejects an off-site redirect', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ redirectTo: 'https://other.example/oauth2/auth' });
    renderPage('/oidc/login?login_challenge=abc');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByLabelText('密码')).not.toBeInTheDocument();
    expect(apiFetch).toHaveBeenCalledExactlyOnceWith('/me/oidc/login',
      { method: 'POST', body: { challenge: 'abc' } });
  });

  it('does not submit ambiguous challenges', () => {
    renderPage('/oidc/login?login_challenge=a&login_challenge=b');
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('only describes the scopes requested by the third-party client', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ ...consent, clientName: 'Portal', scopes: ['openid', 'email'] });
    renderPage('/oidc/consent?consent_challenge=abc');
    expect(await screen.findByText(/允许 Portal/)).toBeInTheDocument();
    expect(screen.getByText(/电子邮箱地址/)).toBeInTheDocument();
    expect(screen.queryByText('profile')).not.toBeInTheDocument();
    expect(screen.queryByText(/读取你的用户名/)).not.toBeInTheDocument();
  });

  it('reviews scopes once in StrictMode and posts only the decision', async () => {
    const user = userEvent.setup();
    vi.mocked(apiFetch).mockResolvedValueOnce(consent).mockReturnValueOnce(new Promise(() => {}));
    renderPage('/oidc/consent?consent_challenge=abc');
    expect(await screen.findByText(/允许 Portal/)).toBeInTheDocument();
    expect(screen.getByText(/alice/)).toBeInTheDocument();
    for (const scope of consent.scopes) expect(screen.getByText(scope)).toBeInTheDocument();
    expect(apiFetch).toHaveBeenCalledExactlyOnceWith('/me/oidc/consent', { method: 'POST', body: { challenge: 'abc' } });
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: '允许' }));
    expect(apiFetch).toHaveBeenLastCalledWith('/me/oidc/consent',
      { method: 'POST', body: { challenge: 'abc', allow: true, remember: true } });
    expect(screen.getByRole('button', { name: '拒绝' })).toBeDisabled();
  });

  it('supports denial and shows a safe error if Hydra expires the request', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce(consent).mockRejectedValueOnce(new Error('sensitive'));
    renderPage('/oidc/consent?consent_challenge=abc');
    await userEvent.click(await screen.findByRole('button', { name: '拒绝' }));
    expect(apiFetch).toHaveBeenLastCalledWith('/me/oidc/consent',
      { method: 'POST', body: { challenge: 'abc', allow: false, remember: false } });
    expect(await screen.findByRole('alert')).not.toHaveTextContent('sensitive');
  });

  it('never submits a password until reauthentication was requested', async () => {
    vi.mocked(apiFetch).mockResolvedValueOnce({ ...consent, passwordRequired: true });
    renderPage('/oidc/login?login_challenge=abc');
    await waitFor(() => expect(apiFetch).toHaveBeenCalledExactlyOnceWith('/me/oidc/login',
      { method: 'POST', body: { challenge: 'abc' } }));
    expect(await screen.findByText('确认登录身份')).toBeInTheDocument();
  });
});
