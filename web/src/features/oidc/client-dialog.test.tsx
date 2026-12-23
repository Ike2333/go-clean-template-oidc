import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { saveOidcClient } from '../../lib/api';
import type { OidcClient } from '../../lib/api-types';
import { ClientDialog } from './client-dialog';

vi.mock('../../lib/api', () => ({ saveOidcClient: vi.fn(), ApiError: class extends Error {} }));

const client: OidcClient = {
  clientId: 'portal',
  redirectUris: ['https://app.example.org/callback', 'https://app.example.org/callback2'],
};

function change(label: RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('OIDC client editor', () => {
  beforeEach(() => { vi.mocked(saveOidcClient).mockReset().mockResolvedValue(client); });

  it('creates a client with only its ID, secret and a login callback', async () => {
    render(<ClientDialog client='new' onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/Client ID/, client.clientId);
    change(/Client Secret/, 'secret-example');
    change(/登录回调地址/, client.redirectUris[0]);
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(vi.mocked(saveOidcClient).mock.calls).toStrictEqual([[{
      clientId: client.clientId, clientSecret: 'secret-example', redirectUris: [client.redirectUris[0]],
    }, true]]);
  });

  it('validates and clears an existing post-logout callback independently', async () => {
    const existing = { ...client, postLogoutRedirectUris: ['https://app.example.org/login'] };
    render(<ClientDialog client={existing} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByLabelText(/退出回调地址/)).toHaveValue(existing.postLogoutRedirectUris[0]);
    change(/退出回调地址/, 'https://*.example.org/login');
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(saveOidcClient).not.toHaveBeenCalled();
    change(/退出回调地址/, '');
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(saveOidcClient).toHaveBeenCalledWith({ ...client, postLogoutRedirectUris: [] }, false);
  });

  it('allows multiple login callback URLs', async () => {
    const saved = vi.fn();
    render(<ClientDialog client='new' onClose={vi.fn()} onSaved={saved} />);
    change(/Client ID/, client.clientId);
    change(/Client Secret/, 'secret-example');
    change(/登录回调地址/, client.redirectUris.join('\n'));
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(saved).toHaveBeenCalledOnce());
    expect(saveOidcClient).toHaveBeenCalledWith({ ...client, clientSecret: 'secret-example' }, true);
  });

  it('blocks duplicate callback URLs', async () => {
    render(<ClientDialog client={client} onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/登录回调地址/, [client.redirectUris[0], client.redirectUris[0]].join('\n'));
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('回调地址不能重复');
    expect(saveOidcClient).not.toHaveBeenCalled();
  });

  it.each([
    'http://app.example.org/callback',
    'http://192.168.1.20:8080/callback',
    'http://notlocalhost/callback',
    'http://localhost.example.org/callback',
    'http://127.0.0.1.nip.io/callback',
    'https://app.example.org/callback#fragment',
    'https://app.example.org/*',
    'https://user@app.example.org/callback',
    'https://localhost:0/callback',
  ])('rejects a list containing an invalid callback %s', async (invalid) => {
    render(<ClientDialog client={client} onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/登录回调地址/, [client.redirectUris[0], invalid].join('\n'));
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTPS');
    expect(saveOidcClient).not.toHaveBeenCalled();
  });

  it('edits login callbacks without exposing or replacing the existing secret', async () => {
    render(<ClientDialog client={client} onClose={vi.fn()} onSaved={vi.fn()} />);
    expect(screen.getByLabelText(/Client ID/)).toBeDisabled();
    expect(screen.getByLabelText(/Client Secret/)).toHaveValue('');
    const redirectUris = [
      'http://localhost:8080/callback', 'http://app.docker.localhost:9001/callback',
      'http://127.1.2.3:8080/callback', 'http://[::1]:8080/callback',
    ];
    change(/登录回调地址/, redirectUris.join('\n'));
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(vi.mocked(saveOidcClient).mock.calls).toStrictEqual([[{ ...client, redirectUris }, false]]);
  });

  it('rejects HTTP logout callbacks on a private network by default', async () => {
    render(<ClientDialog client={client} onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/退出回调地址/, 'http://192.168.1.20:8080/login');
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('HTTPS');
    expect(saveOidcClient).not.toHaveBeenCalled();
  });

  it.each(['ftp://app.test/login', 'http:///login', 'http://*.test/login', 'http://user@app.test/login',
    'http://app.test/login#fragment', 'http://app.test:0/login'])('still rejects %s in development', async (invalid) => {
    render(<ClientDialog client={client} devMode onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/退出回调地址/, invalid);
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText(/请填写完整的 HTTP 或 HTTPS 地址/)).toBeInTheDocument();
    expect(saveOidcClient).not.toHaveBeenCalled();
  });

  it('submits the new secret only when changed and preserves the registered callbacks', async () => {
    render(<ClientDialog client={client} onClose={vi.fn()} onSaved={vi.fn()} />);
    change(/Client Secret/, 'new-secret');
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(saveOidcClient).toHaveBeenCalledWith({ ...client, clientSecret: 'new-secret' }, false);
  });

  it('generates a strong random secret and forwards the saved response to onSaved', async () => {
    const saved = vi.fn();
    vi.mocked(saveOidcClient).mockImplementation(async (req) => ({
      clientId: req.clientId,
      redirectUris: req.redirectUris,
      clientSecret: req.clientSecret,
    }));
    render(<ClientDialog client='new' onClose={vi.fn()} onSaved={saved} />);
    change(/Client ID/, 'rustfs-app');
    change(/登录回调地址/, 'https://app.example.org/callback');
    await userEvent.click(screen.getByRole('button', { name: '生成随机密钥' }));
    const secretInput = screen.getByLabelText(/Client Secret/) as HTMLInputElement;
    const generated = secretInput.value;
    expect(generated.length).toBe(48);
    expect(new TextEncoder().encode(generated).length).toBeLessThanOrEqual(72);
    expect(generated).toMatch(/[A-Z]/);
    expect(generated).toMatch(/[a-z]/);
    expect(generated).toMatch(/[0-9]/);
    expect(generated).toMatch(/[-_!@#%^*+=~]/);

    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(saved).toHaveBeenCalledWith({
      clientId: 'rustfs-app',
      redirectUris: ['https://app.example.org/callback'],
      clientSecret: generated,
    }));
  });
});
