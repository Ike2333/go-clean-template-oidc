import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { saveProvider } from '../../lib/api';
import { ProviderForm } from './provider-form';

vi.mock('../../lib/api', () => ({ saveProvider: vi.fn() }));

it('keeps the secret on edits and validates openid before submitting', async () => {
  const user = userEvent.setup();
  const provider = {
    providerId: 'team', displayName: 'Team', clientId: 'console', secretConfigured: true,
    configurationUrl: 'https://login.example/.well-known/openid-configuration', enabled: true,
    scopes: ['openid'], otherAudiences: [], dynamicRedirect: true, redirectUri: '', revision: '1',
  };
  render(<ProviderForm provider={provider} editable onCancel={vi.fn()} onSaved={vi.fn()} />);
  expect(screen.getByLabelText(/提供方 ID/)).toBeDisabled();
  expect(screen.getByLabelText(/Client Secret/)).toHaveValue('');
  const scopes = screen.getByLabelText(/Scopes/);
  await user.clear(scopes);
  await user.type(scopes, 'profile');
  await user.click(screen.getByText('保存'));
  expect(saveProvider).not.toHaveBeenCalled();
  await user.type(scopes, ', openid, profile');
  await user.click(screen.getByText('启用登录入口'));
  await user.click(screen.getByText('保存'));
  await waitFor(() => expect(saveProvider).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    providerId: 'team', scopes: ['profile', 'openid'], enabled: false, revision: '1',
  }), ''));
});
