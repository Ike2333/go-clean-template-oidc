import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { FeedbackContext } from '../../components/feedback';
import type { ImageUpload } from '../../components/image-upload';
import * as api from '../../lib/api';
import type { MeResp, OrganizationBrief } from '../../lib/api-types';
import OrganizationInfoPage from './organization-info-page';

vi.mock('../../lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  updateOrganization: vi.fn(),
  uploadOrganizationLogo: vi.fn().mockResolvedValue(undefined),
  removeOrganizationLogo: vi.fn().mockResolvedValue(undefined),
}));

const jpeg = new Blob(['logo'], { type: 'image/jpeg' });
vi.mock('../../components/image-upload', () => ({
  ImageUpload: ({ onUpload, onRemove }: Parameters<typeof ImageUpload>[0]) => (
    <>
      <button type='button' onClick={() => void onUpload(jpeg)}>上传测试 Logo</button>
      <button type='button' onClick={() => void onRemove()}>移除测试 Logo</button>
    </>
  ),
}));

const acme: OrganizationBrief = {
  id: 2,
  code: 'acme',
  name: 'Acme 研发中心',
  logo: null,
  description: '负责核心平台研发与交付',
  status: 'ENABLED',
};

function makeUser(overrides: Partial<MeResp> = {}): MeResp {
  return {
    id: 1,
    username: 'alice',
    alias: 'Alice',
    profile: null,
    avatar: null,
    email: null,
    isDefaultPassword: false,
    superAdmin: false,
    privileged: false,
    privilegedGrants: [],
    currentOrganization: acme,
    organizations: [acme],
    permissions: [],
    ...overrides,
  };
}

function renderPage(user: MeResp) {
  const notify = vi.fn();
  const reloadUser = vi.fn(async () => user);
  const auth: AuthContextValue = {
    status: 'authenticated',
    user,
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(async () => false),
    reloadUser,
    updateProfile: vi.fn(async () => user),
    changePassword: vi.fn(),
    switchOrganization: vi.fn(async () => user),
  };
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return {
    notify,
    reloadUser,
    ...render(
      <QueryClientProvider client={queryClient}>
        <AuthContext.Provider value={auth}>
          <FeedbackContext.Provider value={notify}>
            <OrganizationInfoPage />
          </FeedbackContext.Provider>
        </AuthContext.Provider>
      </QueryClientProvider>,
    ),
  };
}

describe('OrganizationInfoPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows read-only organization info without editing controls when lacking organization:modify', () => {
    renderPage(makeUser({ permissions: ['organization:query'] }));

    expect(screen.getByText('acme')).toBeInTheDocument();
    expect(screen.getByText('Acme 研发中心')).toBeInTheDocument();
    expect(screen.getByText('负责核心平台研发与交付')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存信息' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '上传测试 Logo' })).not.toBeInTheDocument();
  });

  it('shows an empty state when the user does not belong to any organization', () => {
    renderPage(makeUser({ currentOrganization: null, organizations: [] }));

    expect(screen.getByText('尚未加入任何组织')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存信息' })).not.toBeInTheDocument();
  });

  it('allows users with organization:modify to edit name, description and logo', async () => {
    vi.mocked(api.updateOrganization).mockResolvedValue({
      id: 2,
      code: 'acme',
      name: 'Acme 创新实验室',
      logo: null,
      description: '更新后的组织简介',
      status: 'ENABLED',
      parentId: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    });

    const { reloadUser, notify } = renderPage(makeUser({ permissions: ['organization:modify'] }));

    const codeInput = screen.getByLabelText('组织编码');
    expect(codeInput).toBeDisabled();
    expect(codeInput).toHaveAttribute('tabindex', '-1');

    const nameInput = screen.getByRole('textbox', { name: /组织名称/ });
    const descInput = screen.getByRole('textbox', { name: /组织简介/ });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, 'Acme 创新实验室');
    await userEvent.clear(descInput);
    await userEvent.type(descInput, '更新后的组织简介');
    await userEvent.click(screen.getByRole('button', { name: '保存信息' }));

    await waitFor(() =>
      expect(api.updateOrganization).toHaveBeenCalledWith(2, {
        name: 'Acme 创新实验室',
        description: '更新后的组织简介',
      }),
    );
    expect(reloadUser).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('组织信息已保存。');

    await userEvent.click(screen.getByRole('button', { name: '上传测试 Logo' }));
    await waitFor(() => expect(api.uploadOrganizationLogo).toHaveBeenCalledWith(2, jpeg));
    await userEvent.click(screen.getByRole('button', { name: '移除测试 Logo' }));
    await waitFor(() => expect(api.removeOrganizationLogo).toHaveBeenCalledWith(2));
  });

  it('allows privileged global editors to update the system global organization', async () => {
    const global: OrganizationBrief = {
      id: 1,
      code: 'global',
      name: 'Global',
      logo: null,
      description: null,
      status: 'ENABLED',
    };
    vi.mocked(api.updateOrganization).mockResolvedValue({
      id: 1,
      code: 'global',
      name: '平台全局域',
      logo: null,
      description: '系统默认全局域',
      status: 'ENABLED',
      parentId: null,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-02T00:00:00Z',
    });

    renderPage(
      makeUser({
        privileged: true,
        privilegedGrants: ['organization:modify'],
        permissions: ['organization:modify'],
        currentOrganization: global,
        organizations: [global],
      }),
    );

    expect(screen.getByText('系统组织')).toBeInTheDocument();
    const nameInput = screen.getByRole('textbox', { name: /组织名称/ });
    const descInput = screen.getByRole('textbox', { name: /组织简介/ });
    await userEvent.clear(nameInput);
    await userEvent.type(nameInput, '平台全局域');
    await userEvent.type(descInput, '系统默认全局域');
    await userEvent.click(screen.getByRole('button', { name: '保存信息' }));

    await waitFor(() =>
      expect(api.updateOrganization).toHaveBeenCalledWith(1, {
        name: '平台全局域',
        description: '系统默认全局域',
      }),
    );
  });
});
