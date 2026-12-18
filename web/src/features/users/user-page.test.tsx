import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { PageResp, RolePageResp, SysUserResp } from '../../lib/api-types';
import UserPage from './user-page';

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...actual,
    listUsers: vi.fn(),
    listRoles: vi.fn(),
    listOrganizations: vi.fn(),
    createUser: vi.fn(),
    updateUser: vi.fn(),
    deleteUsers: vi.fn(),
    checkUsernameAvailability: vi.fn(),
  };
});

vi.mock('../../auth/auth-context', () => ({
  useAuth: () => ({
    user: {
      id: 9,
      superAdmin: true,
      permissions: ['user:query', 'user:add', 'user:modify', 'user:remove'],
      currentOrganization: { id: 1, code: 'acme', name: 'Acme', logo: null, status: 'ENABLED' },
      organizations: [],
    },
    reloadUser: vi.fn(),
  }),
}));

const role: RolePageResp = {
  id: 7,
  name: '编辑者',
  code: 'role_editor',
  description: '',
  status: 'ENABLED',
  disabledByOrg: false,
  assignedToCurrentUser: false,
  organizationId: 1,
  organizationName: 'Acme',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

const user: SysUserResp = {
  id: 3,
  username: 'zhangsan',
  alias: '张三',
  profile: '负责内容运营',
  avatar: 'https://example.com/a.png',
  email: 'zhangsan@example.com',
  defaultPassword: false,
  status: 'ENABLED',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
  organizations: [{ id: 1, code: 'acme', name: 'Acme', logo: null, status: 'ENABLED' }],
  roles: [
    {
      id: 7,
      name: '编辑者',
      code: 'role_editor',
      status: 'ENABLED',
      disabledByOrg: false,
      organizationId: 1,
      organizationName: 'Acme',
    },
  ],
};

const userPage: PageResp<SysUserResp> = {
  content: [user],
  page: { size: 10, number: 0, totalElements: 1, totalPages: 1 },
};

const rolePage: PageResp<RolePageResp> = {
  content: [role],
  page: { size: 500, number: 0, totalElements: 1, totalPages: 1 },
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <UserPage />
    </QueryClientProvider>,
  );
}

describe('UserPage', () => {
  beforeEach(() => {
    vi.mocked(api.listUsers).mockResolvedValue(userPage);
    vi.mocked(api.listRoles).mockResolvedValue(rolePage);
    vi.mocked(api.listOrganizations).mockResolvedValue([
      {
        id: 1,
        code: 'acme',
        name: 'Acme',
        logo: null,
        status: 'ENABLED',
        parentId: null,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ]);
    vi.mocked(api.updateUser).mockReset();
    vi.mocked(api.deleteUsers).mockResolvedValue(undefined);
    vi.mocked(api.checkUsernameAvailability).mockReset();
    vi.mocked(api.checkUsernameAvailability).mockResolvedValue({
      username: 'newuser',
      available: true,
    });
  });

  it('renders the organization and current-domain role returned by the paged user API', async () => {
    renderPage();

    expect(await screen.findByText('编辑者')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByText('@zhangsan · zhangsan@example.com')).toBeInTheDocument();
  });

  it('switches user status without dropping profile or role bindings', async () => {
    vi.mocked(api.updateUser).mockResolvedValue({ ...user, status: 'DISABLED' });
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '切换 zhangsan 状态' });
    await userEvent.click(toggle);

    await waitFor(() =>
      expect(api.updateUser).toHaveBeenCalledWith(3, {
        alias: '张三',
        email: 'zhangsan@example.com',
        profile: '负责内容运营',
        status: 'DISABLED',
      }),
    );
  });

  it('checks a new username when the create dialog username loses focus', async () => {
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: '新增用户' }));
    const username = await screen.findByRole('textbox', { name: '用户名' });
    await userEvent.type(username, 'newuser');
    await userEvent.tab();

    await waitFor(() => expect(api.checkUsernameAvailability).toHaveBeenCalledWith('newuser'));
    expect(await screen.findByText('用户名可用。')).toBeInTheDocument();
  });

  it('shows a taken username as an error after blur', async () => {
    vi.mocked(api.checkUsernameAvailability).mockResolvedValue({
      username: 'taken',
      available: false,
    });
    renderPage();

    await userEvent.click(await screen.findByRole('button', { name: '新增用户' }));
    const username = await screen.findByRole('textbox', { name: '用户名' });
    await userEvent.type(username, 'taken');
    await userEvent.tab();

    expect(await screen.findByText('用户名已被占用，请换一个。')).toBeInTheDocument();
    expect(username).toHaveAttribute('aria-invalid', 'true');
  });
});
