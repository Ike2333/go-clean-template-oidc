import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { ApiPermissionResp, PageResp, RolePageResp, RoleResp } from '../../lib/api-types';
import RolePage from './role-page';

vi.mock('../../lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...actual,
    listRoles: vi.fn(),
    getRole: vi.fn(),
    listRolePermissionOptions: vi.fn(),
    listOrganizations: vi.fn(),
    createRole: vi.fn(),
    updateRole: vi.fn(),
    deleteRoles: vi.fn(),
  };
});

const authUser = {
  superAdmin: true,
  privileged: true,
  permissions: ['role:query', 'role:add', 'role:modify', 'role:remove'],
  currentOrganization: { id: 1, code: 'acme', name: 'Acme', logo: null, status: 'ENABLED' as const },
  organizations: [],
};

vi.mock('../../auth/auth-context', () => ({
  useAuth: () => ({
    user: authUser,
    reloadUser: vi.fn(),
  }),
}));

const role: RolePageResp = {
  id: 7,
  name: '编辑者',
  code: 'role_editor',
  description: '可以维护内容',
  status: 'ENABLED',
  disabledByOrg: false,
  assignedToCurrentUser: false,
  organizationId: 1,
  organizationName: 'Acme',
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-02T00:00:00Z',
};

const roleDetail: RoleResp = {
  ...role,
  permissionIds: [1, 2],
};

const permissions: ApiPermissionResp[] = [
  {
    id: 1,
    code: 'user:query',
    name: '查看用户',
    scopeType: 'ROLE',
    endpoints: [{ action: 'HTTP_GET', path: '/api/user' }],
  },
  {
    id: 2,
    code: 'role:query',
    name: '查看角色',
    scopeType: 'ROLE',
    endpoints: [{ action: 'HTTP_GET', path: '/api/role' }],
  },
];

const rolePage: PageResp<RolePageResp> = {
  content: [role],
  page: { size: 10, number: 0, totalElements: 1, totalPages: 1 },
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RolePage />
    </QueryClientProvider>,
  );
}

describe('RolePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authUser.superAdmin = true;
    authUser.privileged = true;
    authUser.currentOrganization = { id: 1, code: 'acme', name: 'Acme', logo: null, status: 'ENABLED' };
    vi.mocked(api.listRoles).mockResolvedValue(rolePage);
    vi.mocked(api.getRole).mockResolvedValue(roleDetail);
    vi.mocked(api.listRolePermissionOptions).mockResolvedValue(permissions);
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
    vi.mocked(api.deleteRoles).mockResolvedValue(undefined);
  });

  it('shows a fixed organization prefix and submits only the entered short code', async () => {
    vi.mocked(api.createRole).mockResolvedValue({ ...roleDetail, code: 'acme.editor' });
    renderPage();
    await screen.findByText('编辑者');
    await userEvent.click(screen.getByRole('button', { name: '新增角色' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText('acme.')).toBeVisible();
    const code = dialog.getByRole('textbox', { name: /角色编码/ });
    expect(code).toHaveValue('');
    await userEvent.type(dialog.getByRole('textbox', { name: /角色名称/ }), '编辑');
    await userEvent.type(code, 'editor');
    await userEvent.click(dialog.getByRole('button', { name: '创建角色' }));
    await waitFor(() => expect(api.createRole).toHaveBeenCalledWith(expect.objectContaining({
      code: 'editor', organizationId: 1,
    })));
  });

  it('resolves role permission ids through the cached permission catalogue', async () => {
    renderPage();

    expect(await screen.findByText('编辑者')).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '编辑' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: /角色编码/ })).toHaveValue('role_editor');
    expect(within(dialog).queryByText('acme.')).not.toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByText('Acme')).toBeInTheDocument());
    expect(await screen.findByText('已选择 2 项 · 权限名称来自缓存中的权限清单')).toBeInTheDocument();
    // 权限名称来自 listRolePermissionOptions 的缓存结果, 而不是角色分页响应
    expect(screen.getAllByText('查看用户').length).toBeGreaterThan(0);
    expect(screen.getAllByText('查看角色').length).toBeGreaterThan(0);
    expect(api.listRolePermissionOptions).toHaveBeenCalledTimes(1);
  });

  it('switches role status through a full detail update without dropping permissions', async () => {
    vi.mocked(api.updateRole).mockResolvedValue({ ...roleDetail, status: 'DISABLED' });
    renderPage();

    const toggle = await screen.findByRole('switch', { name: '切换 编辑者 状态' });
    await userEvent.click(toggle);

    await waitFor(() =>
      expect(api.updateRole).toHaveBeenCalledWith(7, {
        name: '编辑者',
        description: '可以维护内容',
        status: 'DISABLED',
        organizationId: 1,
        permissionIds: [1, 2],
      }),
    );
  });

  it('disables editing, status changes and deletion for a role assigned to the current user', async () => {
    vi.mocked(api.listRoles).mockResolvedValue({
      ...rolePage,
      content: [{ ...role, assignedToCurrentUser: true, status: 'DISABLED' }],
    });
    renderPage();

    expect(await screen.findByRole('switch', { name: '切换 编辑者 状态' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '编辑' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '删除' })).toBeDisabled();
  });

  it('allows editing system role_admin name and description while locking status, permissions and deletion', async () => {
    authUser.currentOrganization = { id: 100, code: 'global', name: 'Global', logo: null, status: 'ENABLED' };
    const systemRoleRow: RolePageResp = {
      ...role,
      id: 1,
      name: 'Administrator',
      code: 'role_admin',
      description: 'root admin',
      assignedToCurrentUser: true,
      privileged: true,
      organizationId: 100,
      organizationName: 'Global',
    };
    const systemRoleDetail: RoleResp = {
      ...systemRoleRow,
      permissionIds: [1, 2],
    };
    vi.mocked(api.listRoles).mockResolvedValue({
      ...rolePage,
      content: [systemRoleRow],
    });
    vi.mocked(api.getRole).mockResolvedValue(systemRoleDetail);
    vi.mocked(api.updateRole).mockResolvedValue({
      ...systemRoleDetail,
      name: '系统管理员',
      description: '平台超级管理员',
    });

    renderPage();

    expect(await screen.findByRole('switch', { name: '切换 Administrator 状态' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '删除' })).toBeDisabled();
    const editButton = screen.getByRole('button', { name: '编辑' });
    expect(editButton).toBeEnabled();

    await userEvent.click(editButton);
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/系统内置角色仅支持修改名称和描述/)).toBeInTheDocument();
    expect(dialog.getByRole('button', { name: '全选' })).toBeDisabled();
    expect(dialog.getByRole('button', { name: '清空' })).toBeDisabled();
    for (const checkbox of dialog.getAllByRole('checkbox')) {
      expect(checkbox).toBeDisabled();
    }

    const nameInput = dialog.getByRole('textbox', { name: /角色名称/ });
    const descInput = dialog.getByRole('textbox', { name: /描述/ });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, '系统管理员');
    await userEvent.clear(descInput);
    await userEvent.type(descInput, '平台超级管理员');
    await userEvent.click(dialog.getByRole('button', { name: '保存角色' }));

    await waitFor(() =>
      expect(api.updateRole).toHaveBeenCalledWith(1, {
        name: '系统管理员',
        description: '平台超级管理员',
        status: 'ENABLED',
        organizationId: 100,
        permissionIds: [1, 2],
      }),
    );
  });
});
