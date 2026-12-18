import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { LoginLogResp, MeResp } from '../../lib/api-types';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { PERMISSIONS } from '../../lib/permissions';
import LoginLogPage from './login-log-page';

vi.mock('../../lib/api', () => ({
  deleteLoginLogs: vi.fn(),
  listLoginLogs: vi.fn(),
}));

const user: MeResp = {
  id: 1,
  username: 'admin',
  alias: null,
  profile: null,
  avatar: null,
  email: null,
  isDefaultPassword: false,
  superAdmin: false,
  currentOrganization: null,
  organizations: [],
  permissions: [PERMISSIONS.loginLogQuery, PERMISSIONS.loginLogRemove],
};

const logs: LoginLogResp[] = [
  {
    id: 2,
    userId: 7,
    username: 'alice',
    loginMethod: 'LOGIN',
    loginAt: '2026-01-01T10:00:00Z',
    ip: '203.0.113.9',
    userAgent: 'Mozilla/5.0',
  },
  {
    id: 1,
    userId: 8,
    username: 'bob',
    loginMethod: 'REFRESH_TOKEN',
    loginAt: '2026-01-01T09:00:00Z',
    ip: '198.51.100.4',
    userAgent: 'curl/8',
  },
];

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const auth: AuthContextValue = {
    status: 'authenticated',
    user,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    reloadUser: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    switchOrganization: vi.fn(),
  };
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={client}>
        <LoginLogPage />
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe('LoginLogPage', () => {
  beforeEach(() => {
    vi.mocked(api.listLoginLogs).mockResolvedValue({
      content: logs,
      page: { size: 20, number: 0, totalElements: logs.length, totalPages: 1 },
    });
    vi.mocked(api.deleteLoginLogs).mockReset();
  });

  it('renders both login methods with user and source information', async () => {
    renderPage();

    expect(await screen.findByText('alice')).toBeInTheDocument();
    expect(screen.getByText('bob')).toBeInTheDocument();
    expect(screen.getAllByText('密码登录').length).toBeGreaterThan(0);
    expect(screen.getAllByText('令牌刷新').length).toBeGreaterThan(0);
    expect(screen.getByText('203.0.113.9')).toBeInTheDocument();
    expect(screen.getByText('2 条记录')).toBeInTheDocument();
  });

  it('deletes selected audits after confirmation', async () => {
    vi.mocked(api.deleteLoginLogs).mockResolvedValue(undefined);
    renderPage();

    await userEvent.click(await screen.findByRole('checkbox', { name: '选择 alice 的登录日志' }));
    await userEvent.click(screen.getByRole('button', { name: '删除所选' }));
    await userEvent.click(screen.getByRole('button', { name: '删除' }));

    await waitFor(() => expect(api.deleteLoginLogs).toHaveBeenCalledWith([2]));
  });
});
