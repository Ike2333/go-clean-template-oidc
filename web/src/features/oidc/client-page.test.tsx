import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { FeedbackContext } from '../../components/feedback';
import { deleteOidcClient, listOidcClients, saveOidcClient } from '../../lib/api';
import type { OidcClient } from '../../lib/api-types';
import { PERMISSIONS } from '../../lib/permissions';
import ClientPage from './client-page';
import { generateClientSecret, maskClientSecret } from './secret-utils';

vi.mock('../../lib/api', () => ({
  listOidcClients: vi.fn(),
  saveOidcClient: vi.fn(),
  deleteOidcClient: vi.fn(),
  ApiError: class extends Error {},
}));

function renderClientPage(notify = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const auth = {
    status: 'authenticated',
    user: {
      id: 1,
      username: 'admin',
      superAdmin: true,
      privileged: true,
      permissions: [
        PERMISSIONS.oidcClientQuery,
        PERMISSIONS.oidcClientAdd,
        PERMISSIONS.oidcClientModify,
        PERMISSIONS.oidcClientRemove,
      ],
    },
  } as unknown as AuthContextValue;

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <FeedbackContext.Provider value={notify}>
          <ClientPage />
        </FeedbackContext.Provider>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

describe('OIDC client page secret echo and copy', () => {
  const writeText = vi.fn();

  beforeEach(() => {
    vi.mocked(listOidcClients).mockReset();
    vi.mocked(saveOidcClient).mockReset();
    vi.mocked(deleteOidcClient).mockReset();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
  });

  it('generates distinct high-entropy secrets and masks them without revealing the middle', () => {
    const a = generateClientSecret();
    const b = generateClientSecret();
    expect(a).not.toBe(b);
    expect(a).toHaveLength(48);
    expect(maskClientSecret(a)).toBe(`${a.slice(0, 4)}••••••••${a.slice(-4)}`);
    expect(maskClientSecret('123456')).toBe('1••••6');
  });

  it('displays masked secret returned on create and copies full secret on click', async () => {
    const existing: OidcClient = {
      clientId: 'existing-app',
      redirectUris: ['https://old.example.org/cb'],
    };
    const clients: OidcClient[] = [existing];
    vi.mocked(listOidcClients).mockImplementation(async () => ({
      issuer: 'https://web.127.0.0.1.nip.io:5173',
      devMode: false,
      clients: [...clients],
      nextPageToken: null,
    }));
    const fullSecret = 'AbCd1234!@#SuperSecretValue9876XyZw';
    vi.mocked(saveOidcClient).mockImplementation(async (req) => {
      const saved: OidcClient = {
        clientId: req.clientId,
        redirectUris: req.redirectUris,
        clientSecret: fullSecret,
      };
      clients.push({ clientId: saved.clientId, redirectUris: saved.redirectUris });
      return saved;
    });

    const notify = vi.fn();
    renderClientPage(notify);

    expect(await screen.findByText('existing-app')).toBeInTheDocument();
    expect(screen.getByText('••••••••（仅新增或重置后可复制）')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '新增接入方' }));
    fireEvent.change(screen.getByLabelText(/Client ID/), { target: { value: 'rustfs-client' } });
    await userEvent.click(screen.getByRole('button', { name: '生成随机密钥' }));
    fireEvent.change(screen.getByLabelText(/登录回调地址/), { target: { value: 'https://rustfs.example.org/cb' } });
    await userEvent.click(screen.getByRole('button', { name: '保存' }));

    const masked = maskClientSecret(fullSecret);
    await waitFor(() => expect(screen.getAllByRole('button', { name: '复制 rustfs-client 的 Client Secret' })).toHaveLength(2));
    expect(screen.queryByText(fullSecret)).not.toBeInTheDocument();

    const copyButtons = screen.getAllByRole('button', { name: '复制 rustfs-client 的 Client Secret' });
    expect(copyButtons[0]).toHaveTextContent(masked);
    expect(copyButtons[1]).toHaveTextContent(masked);

    await userEvent.click(copyButtons[1]!);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(fullSecret);
    expect(notify).toHaveBeenCalledWith('已复制 Client Secret 到剪贴板。');
  });

  it('uses the server development policy for HTTP login and logout callbacks', async () => {
    const client = { clientId: 'portal', redirectUris: ['https://portal.example.org/cb'] };
    vi.mocked(listOidcClients).mockResolvedValue({
      issuer: 'https://web.127.0.0.1.nip.io:5173', devMode: true, clients: [client], nextPageToken: null,
    });
    vi.mocked(saveOidcClient).mockResolvedValue(client);
    renderClientPage();
    await userEvent.click(await screen.findByRole('button', { name: '编辑' }));
    expect(screen.getByText(/Hydra 开发模式已开启/)).toBeInTheDocument();
    const redirectUris = ['http://192.168.1.20:8080/cb', 'http://portal.example.org/cb'];
    const postLogoutRedirectUris = ['http://192.168.1.20:8080/login'];
    fireEvent.change(screen.getByLabelText(/登录回调地址/), { target: { value: redirectUris.join('\n') } });
    fireEvent.change(screen.getByLabelText(/退出回调地址/), { target: { value: postLogoutRedirectUris[0] } });
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(saveOidcClient).toHaveBeenCalledWith({ clientId: 'portal', redirectUris, postLogoutRedirectUris }, false);
  });
});
