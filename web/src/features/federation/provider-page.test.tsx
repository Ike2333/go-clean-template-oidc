import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { ApiError, deleteProvider, listProviders, saveProvider } from '../../lib/api';
import type { OidcProvider } from '../../lib/api-types';
import { PERMISSIONS } from '../../lib/permissions';
import ProviderPage from './provider-page';

vi.mock('../../lib/api', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../lib/api')>(),
  listProviders: vi.fn(),
  saveProvider: vi.fn(),
  deleteProvider: vi.fn(),
}));

const { user } = vi.hoisted(() => ({ user: { permissions: [] as string[] } }));
vi.mock('../../auth/auth-context', () => ({ useAuth: () => ({ user }) }));

const provider: OidcProvider = {
  providerId: 'team', displayName: 'Team', clientId: 'console', secretConfigured: true,
  configurationUrl: 'https://login.example/.well-known/openid-configuration', enabled: true,
  scopes: ['openid'], otherAudiences: [], dynamicRedirect: true, revision: '1',
  redirectUri: 'https://console.example/oidc/callback/team',
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(listProviders).mockResolvedValue([provider]);
  user.permissions = [
    PERMISSIONS.oidcProviderQuery, PERMISSIONS.oidcProviderAdd,
    PERMISSIONS.oidcProviderModify, PERMISSIONS.oidcProviderRemove,
  ];
});

async function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ProviderPage /></QueryClientProvider>);
  await screen.findByRole('table', { name: '身份提供方列表' });
  return userEvent.setup();
}

function fill(field: HTMLElement, value: string) {
  fireEvent.change(field, { target: { value } });
}

it('opens a clean create dialog and submits normalized settings with the chosen redirect mode', async () => {
  const actor = await setup();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/Client Secret/)).not.toBeInTheDocument();
  const add = screen.getByRole('button', { name: '新增身份提供方' });
  await actor.click(add);
  fill(screen.getByLabelText(/显示名称/), 'Unsaved');
  await actor.click(screen.getByRole('button', { name: '取消' }));
  await actor.click(add);

  const dialog = within(screen.getByRole('dialog', { name: '新增身份提供方' }));
  expect(dialog.getByLabelText(/显示名称/)).toHaveValue('');
  expect(dialog.getByLabelText(/Scopes/)).toHaveValue('openid, profile');
  const redirect = dialog.getByLabelText(/Redirect URI/);
  expect(redirect).toHaveAttribute('readonly');
  await actor.click(dialog.getByText('使用动态回调地址'));
  fill(dialog.getByLabelText(/提供方 ID/), 'second');
  const callback = window.location.origin + '/oidc/callback/second';
  expect(redirect).toHaveValue(callback);
  fill(dialog.getByLabelText(/显示名称/), 'Second');
  fill(dialog.getByLabelText(/配置地址/), provider.configurationUrl);
  fill(dialog.getByLabelText(/Client ID/), 'demo');
  fill(dialog.getByLabelText(/Client Secret/), 'demo-secret');
  fill(dialog.getByLabelText(/其他受众/), 'one, two, one');
  await actor.click(dialog.getByRole('button', { name: '创建身份提供方' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(saveProvider).toHaveBeenCalledExactlyOnceWith({
    providerId: 'second', displayName: 'Second', enabled: true, clientId: 'demo',
    configurationUrl: provider.configurationUrl, scopes: ['openid', 'profile'], otherAudiences: ['one', 'two'],
    dynamicRedirect: false, redirectUri: callback, revision: undefined,
  }, 'demo-secret');
  expect(listProviders).toHaveBeenCalledTimes(2);
});

it('preserves the secret and revision on edit and validates scopes and client changes', async () => {
  const actor = await setup();
  await actor.click(screen.getByRole('button', { name: '编辑' }));
  const dialog = within(screen.getByRole('dialog', { name: '编辑身份提供方' }));
  expect(dialog.getByLabelText(/提供方 ID/)).toBeDisabled();
  expect(dialog.getByLabelText(/Client Secret/)).toHaveValue('');
  expect(dialog.getByLabelText(/Redirect URI/)).toHaveValue(provider.redirectUri);
  const scopes = dialog.getByLabelText(/Scopes/);
  const form = scopes.closest('form')!;
  fill(scopes, 'profile');
  fireEvent.submit(form);
  expect(dialog.getByRole('alert')).toHaveTextContent('Scopes 必须包含 openid');
  fill(scopes, 'profile, openid, profile');
  const clientId = dialog.getByLabelText(/Client ID/);
  fill(clientId, 'console2');
  fireEvent.submit(form);
  expect(dialog.getByRole('alert')).toHaveTextContent('请填写 Client Secret');
  expect(saveProvider).not.toHaveBeenCalled();
  fill(clientId, 'console');
  await actor.click(dialog.getByRole('combobox', { name: '状态' }));
  await actor.click(screen.getByRole('option', { name: '禁用' }));
  await actor.click(dialog.getByRole('button', { name: '保存身份提供方' }));
  await waitFor(() => expect(saveProvider).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    providerId: 'team', scopes: ['profile', 'openid'], enabled: false, revision: '1', redirectUri: '',
  }), ''));
});

it('keeps a pending edit open, guards duplicate submits and surfaces revision conflicts', async () => {
  const actor = await setup();
  let rejectSave!: (error: Error) => void;
  vi.mocked(saveProvider).mockReturnValueOnce(new Promise<void>((_, reject) => { rejectSave = reject; }));
  await actor.click(screen.getByRole('button', { name: '编辑' }));
  const name = screen.getByLabelText(/显示名称/);
  fill(name, 'Team updated');
  fireEvent.submit(name.closest('form')!);
  fireEvent.submit(name.closest('form')!);
  await waitFor(() => expect(screen.getByRole('button', { name: '取消' })).toBeDisabled());
  await actor.keyboard('{Escape}');
  expect(saveProvider).toHaveBeenCalledTimes(1);
  rejectSave(new ApiError('conflict', 409));
  expect(await screen.findByRole('alert')).toHaveTextContent('配置已变更');
  expect(name).toHaveValue('Team updated');
});

it('restricts read-only users to details and filters the list by status and client ID', async () => {
  user.permissions = [PERMISSIONS.oidcProviderQuery];
  vi.mocked(listProviders).mockResolvedValue([provider, {
    ...provider, providerId: 'alt', clientId: 'external', displayName: 'Other', enabled: false,
  }]);
  const actor = await setup();
  await actor.click(screen.getByRole('tab', { name: '已禁用' }));
  expect(screen.queryByText('Team')).not.toBeInTheDocument();
  await actor.click(screen.getByRole('tab', { name: '全部' }));
  await actor.type(screen.getByRole('textbox', { name: /搜索名称/ }), 'EXTERNAL');
  expect(screen.queryByText('Team')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: '新增身份提供方' })).toBeDisabled();
  expect(screen.getByLabelText('切换 Other 状态')).toBeDisabled();
  expect(screen.getByRole('button', { name: '删除' })).toBeDisabled();
  await actor.click(screen.getByRole('button', { name: '详情' }));
  const dialog = within(screen.getByRole('dialog', { name: '身份提供方详情' }));
  expect(dialog.getByLabelText(/显示名称/)).toBeDisabled();
  expect(dialog.queryByRole('button', { name: '保存身份提供方' })).not.toBeInTheDocument();
  fireEvent.submit(dialog.getByLabelText(/显示名称/).closest('form')!);
  expect(saveProvider).not.toHaveBeenCalled();
});

it('toggles and deletes the intended row without disclosing secrets or skipping confirmation', async () => {
  const actor = await setup();
  await actor.click(screen.getByLabelText('切换 Team 状态'));
  await waitFor(() => expect(listProviders).toHaveBeenCalledTimes(2));
  expect(saveProvider).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    providerId: 'team', revision: '1', enabled: false, redirectUri: '',
  }), '');
  expect(vi.mocked(saveProvider).mock.calls[0][0]).not.toHaveProperty('secretConfigured');
  await actor.click(screen.getByRole('button', { name: '删除' }));
  const confirm = within(screen.getByRole('dialog', { name: '删除身份提供方？' }));
  expect(deleteProvider).not.toHaveBeenCalled();
  await actor.click(confirm.getByRole('button', { name: '删除' }));
  await waitFor(() => expect(deleteProvider).toHaveBeenCalledTimes(1));
  expect(vi.mocked(deleteProvider).mock.calls[0][0]).toBe('team');
});
