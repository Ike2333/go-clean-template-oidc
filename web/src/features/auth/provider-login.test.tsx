import { act, StrictMode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import * as api from '../../lib/api';
import { ProviderButtons } from './provider-buttons';
import ProviderCallback from './provider-callback';

vi.mock('../../lib/api', async (load) => ({
  ...await load<typeof import('../../lib/api')>(),
  checkUsernameAvailability: vi.fn(),
  providerLinks: vi.fn(),
}));

it('refreshes login links on returning to the login page', async () => {
  vi.mocked(api.providerLinks).mockResolvedValueOnce([]).mockResolvedValueOnce([{ providerId: 'qa', displayName: 'Test' }]).mockResolvedValue([]);
  render(<ProviderButtons from='/' />);
  expect(screen.queryByText('其他登录方式')).toBeNull();
  fireEvent.focus(window);
  expect(await screen.findByRole('button', { name: '使用 Test 登录' })).toBeVisible();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByText('其他登录方式')).toBeNull());
});

function callback(login: AuthContextValue['login']) {
  sessionStorage.setItem('oidc.return.checked', '/profile');
  render(
    <StrictMode>
      <MemoryRouter initialEntries={['/oidc/callback/qa?state=checked&code=once']}>
        <AuthContext.Provider value={{ status: 'anonymous', login } as AuthContextValue}>
          <Routes>
            <Route path='/oidc/callback/:providerId' element={<ProviderCallback />} />
            <Route path='/profile' element={<span>Profile</span>} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </StrictMode>,
  );
}

it('exchanges one code and waits for a unique name before continuing', async () => {
  const user = userEvent.setup();
  const login = vi.fn().mockResolvedValueOnce({ usernameRequired: true, expiresIn: 120 }).mockRejectedValueOnce(new api.ApiError('taken', 409)).mockResolvedValue(undefined);
  vi.mocked(api.checkUsernameAvailability).mockImplementation(async (username) => ({ username, available: username !== 'admin' }));
  callback(login);
  const input = await screen.findByRole('textbox', { name: '用户名' });
  expect(login).toHaveBeenCalledExactlyOnceWith({ providerId: 'qa', state: 'checked', code: 'once' });
  const submit = screen.getByRole('button', { name: '创建账号并登录' });
  await user.type(input, 'admin');
  await user.click(submit);
  expect(login).toHaveBeenCalledTimes(1);
  await user.clear(input);
  await user.type(input, 'concurrent');
  await user.click(submit);
  expect(await screen.findByText('用户名已被占用，请换一个。')).toBeVisible();
  await user.clear(input);
  await user.type(input, 'available');
  await user.click(submit);
  expect(login).toHaveBeenLastCalledWith({ providerId: 'qa', state: 'checked', username: 'available' });
  expect(await screen.findByText('Profile')).toBeVisible();
});

it('returns a known identity to its original page without asking for a name', async () => {
  const login = vi.fn().mockResolvedValue(undefined);
  callback(login);
  expect(await screen.findByText('Profile')).toBeVisible();
  expect(login).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('expires the enrollment prompt on the remaining server lifetime', async () => {
  vi.useFakeTimers();
  try {
    const login = vi.fn().mockResolvedValueOnce({ usernameRequired: true, expiresIn: 3 });
    await act(async () => callback(login));
    expect(screen.getByRole('button', { name: '创建账号并登录' })).toBeEnabled();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: '创建账号并登录' })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('请返回登录页重新授权');
    expect(screen.getByRole('link', { name: '返回登录页' })).toHaveAttribute('href', '/login');
    expect(login).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
