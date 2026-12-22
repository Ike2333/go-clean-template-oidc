import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { MeResp } from '../../lib/api-types';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { AppearanceProvider } from '../../theme/appearance-provider';
import AuthPage from './auth-page';

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...actual,
    register: vi.fn(),
    checkUsernameAvailability: vi.fn(),
    providerLinks: vi.fn().mockResolvedValue([]),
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

it('switches the sign-in language in place and remembers it on the next page', async () => {
  const user = userEvent.setup();
  const view = render(
    <MemoryRouter>
      <AuthContext.Provider value={anonymousAuth}>
        <AuthPage mode='login' />
      </AuthContext.Provider>
    </MemoryRouter>,
  );
  const toggle = screen.getByRole('button', { name: '选择语言' });
  expect(toggle).toHaveTextContent(/^$/);
  expect(screen.getByTestId('LanguageIcon')).toBeInTheDocument();
  expect(screen.getByText('这是标题')).toBeInTheDocument();
  expect(screen.getByText(/这是示例文字/)).toBeInTheDocument();
  await user.type(screen.getByRole('textbox', { name: '用户名' }), 'alice');
  await user.click(screen.getByRole('button', { name: '登录控制台' }));
  expect(screen.getByText('请输入密码。')).toBeInTheDocument();
  await user.click(toggle);
  expect(screen.getByRole('menuitemradio', { name: '中文', checked: true })).toBeInTheDocument();
  await user.click(screen.getByRole('menuitemradio', { name: 'English', checked: false }));
  expect(await screen.findByRole('textbox', { name: 'Username' })).toHaveValue('alice');
  expect(screen.getByText('Enter your password.')).toBeInTheDocument();
  expect(screen.getByText(/Lorem ipsum/)).toBeInTheDocument();
  expect(screen.getByText('Sign in')).toBeInTheDocument();
  view.unmount();

  renderRegister();
  expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Choose language' }));
  expect(screen.getByRole('menuitemradio', { name: 'English', checked: true })).toBeInTheDocument();
  await user.click(screen.getByRole('menuitemradio', { name: '中文', checked: false }));
  expect(await screen.findByRole('button', { name: '创建账号' })).toBeInTheDocument();
});

it('switches color mode beside the language menu without resetting the sign-in form', async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <AppearanceProvider>
        <AuthContext.Provider value={anonymousAuth}>
          <AuthPage mode='login' />
        </AuthContext.Provider>
      </AppearanceProvider>
    </MemoryRouter>,
  );
  const toggle = screen.getByRole('button', { name: '切换明暗模式', pressed: false });
  expect(screen.getByRole('button', { name: '选择语言' })).toAppearBefore(toggle);
  await user.type(screen.getByRole('textbox', { name: '用户名' }), 'alice');
  await user.click(toggle);
  expect(document.body).toHaveAttribute('data-bms-mode', 'dark');
  expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(JSON.parse(localStorage.getItem('bms:appearance')!)).toMatchObject({ mode: 'dark' });
  expect(screen.getByRole('textbox', { name: '用户名' })).toHaveValue('alice');
  await user.click(toggle);
  expect(document.body).toHaveAttribute('data-bms-mode', 'light');
});

it('returns ordinary sign-ins to the requested console route', async () => {
  const from = '/roles?page=2';
  const login = vi.fn().mockResolvedValue(undefined);
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
      <AuthContext.Provider value={{ ...anonymousAuth, login }}>
        <Routes>
          <Route path='/login' element={<AuthPage mode='login' />} />
          <Route path='/roles' element={<ReturnUrl />} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox', { name: '用户名' }), 'alice');
  await user.type(screen.getByLabelText(/^密码/), 'password123');
  await user.click(screen.getByRole('button', { name: '登录控制台' }));
  expect(await screen.findByText(from)).toBeInTheDocument();
  expect(login).toHaveBeenCalledExactlyOnceWith({
    username: 'alice', password: 'password123',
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
