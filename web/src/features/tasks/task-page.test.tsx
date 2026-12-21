import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import { PERMISSIONS as P } from '../../lib/permissions';
import TaskPage from './task-page';

function open(permissions: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const auth = { user: { id: 3, permissions } } as AuthContextValue;
  render(<AuthContext.Provider value={auth}>
    <QueryClientProvider client={client}><TaskPage /></QueryClientProvider>
  </AuthContext.Provider>);
}

describe('tasks permissions and requests', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('allows create-only accounts to save without loading the list', async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ id: 'test-id' }));
    vi.stubGlobal('fetch', fetch);
    open([P.taskAdd]);
    fireEvent.click(screen.getByRole('button', { name: '新建任务' }));
    fireEvent.change(screen.getByLabelText(/任务标题/), { target: { value: '核对数据' } });
    fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await screen.findByDisplayValue('test-id');
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][0]).toBe('/v1/tasks/');
    expect(fetch.mock.calls[0][1].method).toBe('POST');
  });

  it('hides every mutation and detail button on a read-only task list', async () => {
    const task = { id: '1', title: '测试任务', status: 'todo', updated_at: '2026-01-01' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ tasks: [task], total: 1 })));
    open([P.taskList]);
    await screen.findByText(task.title);
    expect(screen.queryByRole('button', { name: /详情|删除|编辑|新建任务|开始任务/ })).toBeNull();
  });
});
