import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ComponentProps } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { MeResp, MonitorHistoryResp, MonitorOverviewResp } from '../../lib/api-types';
import { PERMISSIONS } from '../../lib/permissions';
import { AuthContext } from '../../auth/auth-context';
import type { AuthContextValue } from '../../auth/auth-context';
import MonitorPage from './monitor-page';

vi.mock('../../lib/api', () => ({
  getMonitorHistory: vi.fn(),
  getMonitorOverview: vi.fn(),
  getApiFrequency: vi.fn(),
  getApiHotspots: vi.fn(),
}));

vi.mock('recharts', async (importOriginal) => {
  const charts = await importOriginal<typeof import('recharts')>();
  return {
    ...charts,
    ResponsiveContainer: (props: ComponentProps<typeof charts.ResponsiveContainer>) => (
      <charts.ResponsiveContainer {...props} width={600} height={300} />
    ),
  };
});

const user: MeResp = {
  id: 1,
  username: 'admin',
  alias: null,
  profile: null,
  avatar: null,
  email: null,
  isDefaultPassword: false,
  superAdmin: false,
  currentOrganization: null,
  organizations: [],
  permissions: [PERMISSIONS.monitorQuery, PERMISSIONS.monitorHistory],
};

const overview: MonitorOverviewResp = {
  visitors: { totalVisitors: 1234, last24HoursVisitors: 56 },
  requests: { totalRequests: 9876, todayRequests: 120, trackedApis: 9 },
  runtime: {
    processCpuUsage: 0.12,
    systemCpuUsage: 0.25,
    systemLoadAverage: 0.8,
    heapUsedBytes: 128 * 1024 * 1024,
    heapGoalBytes: 512 * 1024 * 1024,
    stackBytes: 64 * 1024 * 1024,
    goroutines: 42,
    gcCycles: 123,
    uptimeSeconds: 3600,
    availableProcessors: 8,
    capturedAt: '2026-01-01T10:00:00Z',
  },
  redis: {
    version: '8.8.4',
    startedAt: '2026-01-01T08:00:00Z',
    uptimeSeconds: 7200,
    usedMemoryBytes: 16 * 1024 * 1024,
    peakMemoryBytes: 32 * 1024 * 1024,
    maxMemoryBytes: 0,
    connectedClients: 3,
    opsPerSecond: 0,
  },
  capturedAt: '2026-01-01T10:00:00Z',
};

const history: MonitorHistoryResp = {
  visitorHistory: [
    {
      bucketStart: '2026-01-01T09:00:00Z',
      visits: 40,
      totalVisitors: 1200,
    },
    {
      bucketStart: '2026-01-01T10:00:00Z',
      visits: 16,
      totalVisitors: 1234,
    },
  ],
  from: '2026-01-01T00:00:00Z',
  to: '2026-01-02T00:00:00Z',
};

function renderPage(permissions = user.permissions) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: { ...user, permissions },
    login: vi.fn(),
    logout: vi.fn(),
    refreshSession: vi.fn(),
    reloadUser: vi.fn(),
    updateProfile: vi.fn(),
    changePassword: vi.fn(),
    switchOrganization: vi.fn(),
  };
  return render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={client}>
        <MonitorPage />
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
}

describe('MonitorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getMonitorOverview).mockResolvedValue(overview);
    vi.mocked(api.getMonitorHistory).mockResolvedValue(history);
    vi.mocked(api.getApiFrequency).mockResolvedValue([
      { bucketStart: '2026-01-01T09:30:00Z', requests: 4 },
      { bucketStart: '2026-01-01T09:45:00Z', requests: 0 },
      {
        bucketStart: '2026-01-01T10:00:00Z',
        requests: 7,
        failures: { estimatedRoutes: 1, hotspots: [{ endpoint: 'GET /v1/me', estimatedRequests: 2 }] },
      },
    ]);
    vi.mocked(api.getApiHotspots).mockImplementation(async (start) => start === '2026-01-01T10:00:00Z'
      ? [{ method: 'GET', path: '/v1/me', requests: 7, p50Ms: 1.25, p95Ms: 3.5, p99Ms: 4 }]
      : []);
  });

  it('loads only history when the account has only the history permission', async () => {
    renderPage([PERMISSIONS.monitorHistory]);
    expect(await screen.findByText('访客趋势')).toBeInTheDocument();
    expect(api.getMonitorOverview).not.toHaveBeenCalled();
    expect(api.getApiFrequency).not.toHaveBeenCalled();
    expect(screen.queryByText('后端运行时')).not.toBeInTheDocument();
  });

  it('opens the dashboard without making unauthorized requests', () => {
    renderPage([]);
    expect(screen.getByText('仪表盘')).toBeInTheDocument();
    expect(api.getMonitorOverview).not.toHaveBeenCalled();
    expect(api.getApiFrequency).not.toHaveBeenCalled();
    expect(api.getMonitorHistory).not.toHaveBeenCalled();
  });

  it('renders live visitor, API and runtime metrics', async () => {
    renderPage();

    expect(await screen.findByText('1,234')).toBeInTheDocument();
    expect(screen.getByText('24小时访客数')).toBeInTheDocument();
    expect((await screen.findAllByText('56')).length).toBeGreaterThan(0);
    expect(screen.getByText('9,876')).toBeInTheDocument();
    expect(screen.getAllByText('12.0%').length).toBeGreaterThan(0);
    expect(screen.getByText('Goroutine 数')).toBeInTheDocument();
    expect(screen.getByText('GC 次数')).toBeInTheDocument();
    expect(screen.getByText('128 MB')).toBeInTheDocument();
    expect(screen.getByText('Redis 运行状态')).toAppearBefore(screen.getByText('API 访问频次'));
    expect(screen.getByText('16.0 MB')).toBeInTheDocument();
    expect(screen.getByText('8.8.4')).toBeInTheDocument();
    expect(screen.getByText('未配置')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: '监控数据刷新间隔' })).toBeInTheDocument();
  });

  it('shows Redis metrics as unavailable while keeping the application metrics', async () => {
    vi.mocked(api.getMonitorOverview).mockResolvedValue({ ...overview, redis: null });
    renderPage();
    expect(await screen.findByText('暂时无法读取 Redis 运行指标。')).toBeInTheDocument();
    expect(screen.getByText('Goroutine 数')).toBeInTheDocument();
    expect(screen.getByText('GC 次数')).toBeInTheDocument();
    expect(screen.getByText('128 MB')).toBeInTheDocument();
  });

  it('queries the hovered API interval only when clicking its visible cursor, not the plot or axes', async () => {
    renderPage();
    const container = await screen.findByRole('group', { name: '每 15 分钟 API 请求总量' });
    const point = await within(container).findByRole('button', { name: /7 次请求/ });
    expect(container.querySelector('.recharts-area-curve')).toHaveAttribute('d', expect.stringContaining('C'));
    const wrapper = container.querySelector('.recharts-wrapper')!;
    const surface = wrapper.querySelector('.recharts-surface')!;
    expect(surface).not.toHaveAttribute('tabindex');
    expect(surface).toHaveStyle('pointer-events: none');
    expect(point).toHaveStyle('pointer-events: auto');
    vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 300));
    Object.defineProperties(wrapper, { offsetWidth: { value: 600 }, offsetHeight: { value: 300 } });

    const cursor = () => container.querySelector('.api-bucket-cursor');
    expect(cursor()).not.toBeInTheDocument();
    fireEvent.mouseMove(wrapper, { clientX: 500, clientY: 200 });
    await waitFor(() => expect(container.querySelector('.recharts-tooltip-cursor')).toBeInTheDocument());
    expect(cursor()).toHaveAttribute('x1', point.querySelector('circle')!.getAttribute('cx'));
    fireEvent.click(wrapper, { clientX: 500, clientY: 200 });
    fireEvent.click(surface.querySelector('.recharts-area-area')!);
    fireEvent.click(surface.querySelector('.recharts-cartesian-axis-tick-value')!);
    expect(api.getApiHotspots).not.toHaveBeenCalled();
    expect(container.querySelector('[aria-pressed="true"]')).not.toBeInTheDocument();

    fireEvent.click(cursor()!);
    await waitFor(() => expect(api.getApiHotspots).toHaveBeenCalledWith('2026-01-01T10:00:00Z'));
    expect(point).toHaveAttribute('aria-pressed', 'true');

    fireEvent.mouseMove(wrapper, { clientX: 310, clientY: 40 });
    const middle = within(container).getByRole('button', { name: /0 次请求/ });
    await waitFor(() => expect(cursor()).toHaveAttribute('x1', middle.querySelector('circle')!.getAttribute('cx')));
    fireEvent.click(cursor()!);
    await waitFor(() => expect(api.getApiHotspots).toHaveBeenLastCalledWith('2026-01-01T09:45:00Z'));
    fireEvent.mouseLeave(wrapper);
    await waitFor(() => expect(cursor()).not.toBeInTheDocument());
  });

  it('selects API time buckets by clicking a data point or using the keyboard', async () => {
    renderPage();
    const chart = within(await screen.findByRole('group', { name: '每 15 分钟 API 请求总量' }));
    expect(screen.queryByRole('combobox', { name: '接口' })).not.toBeInTheDocument();
    fireEvent.click(await chart.findByRole('button', { name: /7 次请求/ }));
    const table = within(await screen.findByRole('table', { name: '所选时段调用量前 10 的接口' }));
    const errors = within(screen.getByRole('region', { name: '错误请求估算' }));
    expect(errors.getByText('约 1 个接口返回过 HTTP 4xx 或 5xx')).toBeInTheDocument();
    expect(errors.getByText('GET /v1/me')).toBeInTheDocument();
    expect(errors.getByText('约 2 次错误')).toBeInTheDocument();
    expect(table.getByRole('rowheader', { name: 'GET /v1/me' })).toBeInTheDocument();
    expect(table.getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['7', '1.25', '3.5', '4']);
    expect(api.getApiHotspots).toHaveBeenLastCalledWith('2026-01-01T10:00:00Z');
    fireEvent.keyDown(chart.getByRole('button', { name: /0 次请求/ }), { key: 'Enter' });
    expect(await screen.findByText('该时段没有 API 调用。')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '错误请求估算' })).not.toBeInTheDocument();
    expect(api.getApiHotspots).toHaveBeenLastCalledWith('2026-01-01T09:45:00Z');
  });

  it('switches the visitor window and keeps the chart mounted with zero data', async () => {
    vi.mocked(api.getMonitorHistory).mockResolvedValue({
      ...history,
      visitorHistory: Array.from({ length: 12 }, (_, index) => ({
        bucketStart: new Date(Date.UTC(2026, 0, 1, index * 2)).toISOString(),
        visits: 0,
        totalVisitors: 0,
      })),
    });
    renderPage();

    expect(await screen.findByRole('group', { name: '访客趋势时间窗口' })).toBeInTheDocument();
    expect(screen.getByText('Redis')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '5天' }));

    await waitFor(() => expect(api.getMonitorHistory).toHaveBeenCalledWith(120));
    expect(screen.getByText('PostgreSQL')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: '历史访客趋势图，包含每时段访客数与累计访客人次两条曲线' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1个月' }));
    await waitFor(() => expect(api.getMonitorHistory).toHaveBeenCalledWith(731));
    expect(
      screen.getByRole('img', { name: '历史访客趋势图，包含每时段访客数与累计访客人次两条曲线' }),
    ).toBeInTheDocument();
  });
});
