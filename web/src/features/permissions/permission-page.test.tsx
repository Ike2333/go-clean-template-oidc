import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { LanguageToggle } from '../../components/language-toggle';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { ApiPermissionResp } from '../../lib/api-types';
import PermissionPage from './permission-page';

vi.mock('../../lib/api', () => ({
  listPermissions: vi.fn(),
}));

vi.mock('../../auth/auth-context', () => ({
  useAuth: () => ({ user: { id: 1, currentOrganization: { id: 12 }, privileged: true } }),
}));

const permissions: ApiPermissionResp[] = [
  {
    id: 2,
    code: 'user:query',
    name: '分页查询系统用户',
    scopeType: 'ROLE',
    endpoints: [
      { action: 'HTTP_GET', path: '/v1/user' },
      { action: 'HTTP_GET', path: '/v1/user/{id}' },
    ],
  },
  {
    id: 1,
    code: 'role:query',
    name: '分页查询系统角色',
    scopeType: 'ROLE',
    endpoints: [
      { action: 'HTTP_GET', path: '/v1/role' },
      { action: 'HTTP_GET', path: '/v1/role/{id}' },
    ],
  },
];

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <LanguageToggle />
      <PermissionPage />
    </QueryClientProvider>,
  );
}

describe('PermissionPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.listPermissions).mockResolvedValue(permissions);
  });

  it('filters translated permission names without changing the response or requesting it again', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByText('分页查询系统用户')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '选择语言' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'English' }));
    await user.type(screen.getByPlaceholderText('Search by name, code or endpoint'), 'view users');
    expect(screen.getByText('View users')).toBeInTheDocument();
    expect(screen.queryByText('View roles')).not.toBeInTheDocument();
    expect(permissions[0].name).toBe('分页查询系统用户');
    expect(api.listPermissions).toHaveBeenCalledTimes(1);
  });

  it('renders the unpaged permission list returned by the backend', async () => {
    renderPage();

    expect(await screen.findByText('分页查询系统用户')).toBeInTheDocument();
    expect(screen.getByText('分页查询系统角色')).toBeInTheDocument();
    expect(api.listPermissions).toHaveBeenCalledTimes(1);
  });


  it('displays privileged scope without showing editing controls', async () => {
    vi.mocked(api.listPermissions).mockResolvedValueOnce([
      { ...permissions[0]!, scopeType: 'PRIVILEGED' },
    ]);

    renderPage();
    expect(await screen.findByText('仅全局域特权用户')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '恢复默认值' })).not.toBeInTheDocument();
  });
});
