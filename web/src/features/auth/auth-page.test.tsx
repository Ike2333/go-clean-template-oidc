import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { MeResp } from '../../lib/api-types';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import AuthPage from './auth-page';

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...actual,
    register: vi.fn(),
    checkUsernameAvailability: vi.fn(),
  };
});

const anonymousAuth: AuthContextValue = {
  status: 'anonymous',
  user: null,
  login: vi.fn(),
  logout: vi.fn(),
  refreshSession: vi.fn(),
  reloadUser: vi.fn(async () => ({}) as MeResp),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
  switchOrganization: vi.fn(),
};

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthContext.Provider value={anonymousAuth}>
        <AuthPage mode='register' />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
}

function ReturnUrl() {
  const { pathname, search } = useLocation();
  return <div>{pathname + search}</div>;
}

it('binds a password login to the original Hydra challenge and returns to it', async () => {
  const from = '/oidc/login?login_challenge=abc%2Bdef%3D';
  const login = vi.fn().mockResolvedValue(undefined);
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from, oidcClient: 'Portal' } }]}>
      <AuthContext.Provider value={{ ...anonymousAuth, login }}>
        <Routes>
          <Route path='/login' element={<AuthPage mode='login' />} />
          <Route path='/oidc/login' element={<ReturnUrl />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  expect(screen.getByText(/登录后将继续访问「Portal」/)).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: '用户名' }), 'alice');
  await user.type(screen.getByLabelText(/^密码/), 'password123');
  await user.click(screen.getByRole('button', { name: '登录并继续' }));
  expect(await screen.findByText(from)).toBeInTheDocument();
  expect(login).toHaveBeenCalledExactlyOnceWith({
    username: 'alice', password: 'password123', loginChallenge: 'abc+def=',
  });
});

describe('AuthPage register form', () => {
  beforeEach(() => {
    vi.mocked(api.register).mockReset();
    vi.mocked(api.register).mockResolvedValue(undefined);
    vi.mocked(api.checkUsernameAvailability).mockReset();
    vi.mocked(api.checkUsernameAvailability).mockResolvedValue({
      username: 'newuser',
      available: true,
    });
  });

  it('checks the username on blur and no longer renders nickname, email or organization fields', async () => {
    renderRegister();

    expect(screen.queryByLabelText('昵称（可选）')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('邮箱（可选）')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('组织 ID（可选）')).not.toBeInTheDocument();

    const username = screen.getByRole('textbox', { name: '用户名' });
    await userEvent.type(username, 'newuser');
    await userEvent.tab();

    await waitFor(() => expect(api.checkUsernameAvailability).toHaveBeenCalledWith('newuser'));
    expect(await screen.findByText('用户名可用。')).toBeInTheDocument();
    expect(username).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('marks the username field as invalid when the name is taken', async () => {
    vi.mocked(api.checkUsernameAvailability).mockResolvedValue({
      username: 'taken',
      available: false,
    });
    renderRegister();

    const username = screen.getByRole('textbox', { name: '用户名' });
    await userEvent.type(username, 'taken');
    await userEvent.tab();

    expect(await screen.findByText('用户名已被占用，请换一个。')).toBeInTheDocument();
    expect(username).toHaveAttribute('aria-invalid', 'true');
  });

  it('submits only username and password', async () => {
    const registerMock = vi.mocked(api.register);
    renderRegister();

    await userEvent.type(screen.getByRole('textbox', { name: '用户名' }), 'newuser');
    await userEvent.type(screen.getByLabelText(/^密码/), 'password123');
    await userEvent.type(screen.getByLabelText(/^确认密码/), 'password123');
    await userEvent.click(screen.getByRole('button', { name: '创建账号' }));

    await waitFor(() =>
      expect(registerMock).toHaveBeenCalledWith({ username: 'newuser', password: 'password123' }),
    );
    const payload = registerMock.mock.calls[0]?.[0];
    expect(payload).not.toHaveProperty('email');
    expect(payload).not.toHaveProperty('alias');
    expect(payload).not.toHaveProperty('organizationId');
  });
});
