import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { OrganizationResp } from '../../lib/api-types';
import OrganizationPage from './organization-page';
import { OrganizationDialog } from './organization-dialog';

vi.mock('../../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  listOrganizations: vi.fn(),
  getOrganizationTree: vi.fn(),
  updateOrganization: vi.fn(),
  createOrganization: vi.fn(),
}));

const authState = {
  user: {
    superAdmin: false,
    privileged: false,
    currentOrganization: { id: 2, code: 'branch' },
    permissions: ['organization:query', 'organization:add', 'organization:modify', 'organization:remove'],
    privilegedGrants: [] as string[],
  },
  reloadUser: async () => {},
};

vi.mock('../../auth/auth-context', () => ({
  useAuth: () => authState,
}));

beforeEach(() => {
  vi.clearAllMocks();
  authState.user = {
    superAdmin: false,
    privileged: false,
    currentOrganization: { id: 2, code: 'branch' },
    permissions: ['organization:query', 'organization:add', 'organization:modify', 'organization:remove'],
    privilegedGrants: [],
  };
});

it('lets an ordinary editor change the current organization name without logo upload or hierarchy change', async () => {
  const parent: OrganizationResp = {
    id: 1, name: '总部', code: 'main', logo: null, description: null, parentId: null, status: 'ENABLED',
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
  const child = { ...parent, id: 2, name: '分部', code: 'branch', parentId: 1 };
  vi.mocked(api.listOrganizations).mockResolvedValue([child]);
  vi.mocked(api.updateOrganization).mockResolvedValue({ ...child, name: '新名称' });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><OrganizationPage /></QueryClientProvider>);

  const localRow = await screen.findByRole('row', { name: /分部/ });
  expect(screen.getByRole('button', { name: '新增组织' })).toBeEnabled();
  expect(within(localRow).getByRole('switch')).toBeEnabled();
  expect(within(localRow).getByRole('button', { name: '删除' })).toBeDisabled();
  await userEvent.click(within(localRow).getByRole('button', { name: '编辑' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.queryByLabelText('上级组织')).not.toBeInTheDocument();
  expect(dialog.queryByLabelText('组织 Logo 操作')).not.toBeInTheDocument();
  expect(api.getOrganizationTree).not.toHaveBeenCalled();
  const name = dialog.getByRole('textbox', { name: /组织名称/ });
  await userEvent.clear(name);
  await userEvent.type(name, '新名称');
  await userEvent.click(dialog.getByRole('button', { name: '保存组织' }));
  expect(api.updateOrganization).toHaveBeenCalledWith(2, { name: '新名称' });
});

it('creates an organization with only code, name and parent without logo upload', async () => {
  const created: OrganizationResp = {
    id: 5, name: '华东分部', code: 'east', logo: null, description: null, parentId: null, status: 'ENABLED',
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
  vi.mocked(api.getOrganizationTree).mockResolvedValue([]);
  vi.mocked(api.createOrganization).mockResolvedValue(created);
  const onClose = vi.fn();

  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <OrganizationDialog organization={null} canChooseParent parentScopeRoot={null} onClose={onClose} />
    </QueryClientProvider>,
  );

  expect(screen.queryByLabelText('组织 Logo 操作')).not.toBeInTheDocument();
  expect(screen.getByLabelText('上级组织')).toBeInTheDocument();
  await userEvent.type(screen.getByRole('textbox', { name: /组织名称/ }), '华东分部');
  await userEvent.type(screen.getByRole('textbox', { name: /组织编码/ }), 'east');
  await userEvent.click(screen.getByRole('button', { name: '创建组织' }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(api.createOrganization).toHaveBeenCalledWith({ name: '华东分部', code: 'east', parentId: null });
});

it('allows editing the system global organization name while keeping status and delete disabled', async () => {
  authState.user = {
    superAdmin: false,
    privileged: true,
    currentOrganization: { id: 1, code: 'global' },
    permissions: ['organization:query', 'organization:modify', 'organization:remove'],
    privilegedGrants: ['organization:query', 'organization:modify', 'organization:remove'],
  };
  const global: OrganizationResp = {
    id: 1, name: 'Global', code: 'global', logo: null, description: null, parentId: null, status: 'ENABLED',
    createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
  };
  vi.mocked(api.listOrganizations).mockResolvedValue([global]);
  vi.mocked(api.updateOrganization).mockResolvedValue({ ...global, name: '平台全局域' });

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><OrganizationPage /></QueryClientProvider>);

  const globalRow = await screen.findByRole('row', { name: /Global/ });
  expect(within(globalRow).getByRole('switch')).toBeDisabled();
  expect(within(globalRow).getByRole('button', { name: '删除' })).toBeDisabled();
  expect(within(globalRow).getByRole('button', { name: '编辑' })).toBeEnabled();

  await userEvent.click(within(globalRow).getByRole('button', { name: '编辑' }));
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.queryByLabelText('上级组织')).not.toBeInTheDocument();
  const name = dialog.getByRole('textbox', { name: /组织名称/ });
  await userEvent.clear(name);
  await userEvent.type(name, '平台全局域');
  await userEvent.click(dialog.getByRole('button', { name: '保存组织' }));
  expect(api.updateOrganization).toHaveBeenCalledWith(1, { name: '平台全局域' });
});
