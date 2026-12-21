import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { PERMISSIONS as P } from '../../lib/permissions';
import TranslationPage from './translation-page';

function open(permissions: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const auth = { user: { id: 3, permissions } } as AuthContextValue;
  render(<AuthContext.Provider value={auth}>
    <QueryClientProvider client={client}><TranslationPage /></QueryClientProvider>
  </AuthContext.Provider>);
}

const row = { original: '你好', source: 'auto', destination: 'en', translation: 'Hello' };

describe('translation permissions and requests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('never submits text without translate permission', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ total: 1, history: [row] })));
    open([P.translationHistory]);
    await screen.findByText('Hello');
    expect(screen.queryByRole('button', { name: '翻译' })).toBeNull();
    expect(screen.queryByRole('button', { name: '复用原文' })).toBeNull();
  });

  it('translates without requesting history when it is not granted', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(row));
    vi.stubGlobal('fetch', fetch);
    open([P.translate]);
    fireEvent.change(screen.getByLabelText('原文'), { target: { value: row.original } });
    fireEvent.click(screen.getByRole('button', { name: '翻译' }));
    await screen.findByDisplayValue(row.translation);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe('/v1/translation/do-translate');
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ original: row.original, source: 'auto', destination: 'en' });
  });

  it('refreshes history after translation and restores the original', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ total: 0, history: [] }))
      .mockResolvedValueOnce(Response.json(row))
      .mockResolvedValueOnce(Response.json({ total: 1, history: [row] }));
    vi.stubGlobal('fetch', fetch);
    open([P.translate, P.translationHistory]);
    await screen.findByText('暂无翻译记录');
    fireEvent.change(screen.getByLabelText('原文'), { target: { value: row.original } });
    fireEvent.click(screen.getByRole('button', { name: '翻译' }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(3));
    fireEvent.click(await screen.findByRole('button', { name: '清空' }));
    fireEvent.click(await screen.findByRole('button', { name: '复用原文' }));
    expect(screen.getByLabelText('原文')).toHaveValue(row.original);
  });
});
