import { useAuth } from '../../auth/auth-context';
import { can, PERMISSIONS } from '../../lib/permissions';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Chip,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import PeopleAltOutlined from '@mui/icons-material/PeopleAltOutlined';
import ScheduleOutlined from '@mui/icons-material/ScheduleOutlined';
import DnsOutlined from '@mui/icons-material/DnsOutlined';
import SpeedOutlined from '@mui/icons-material/SpeedOutlined';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import { PageHeader } from '../../components/page-header';
import { MetricCard } from '../../components/metric-card';
import { SectionCard } from '../../components/section-card';
import { ActionButton } from '../../components/action-button';
import { useLocalStorage } from '../../hooks/use-local-storage';
import { getApiFrequency, getMonitorHistory, getMonitorOverview } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import { formatDateTime } from '../../lib/format';
import { VisitorHistoryChart } from './visitor-history-chart';
import { VisitorWindowSelector } from './visitor-window-selector';
import { DEFAULT_VISITOR_WINDOW, visitorWindowOption } from './visitor-window';
import type { VisitorWindow } from './visitor-window';
import { ApiFrequencyChart } from './api-frequency-chart';
import { RuntimePanel } from './runtime-panel';
import { RedisRuntimePanel } from './redis-runtime-panel';
import { formatBytes, formatCount, formatPercent } from './monitor-format';

const REFRESH_OPTIONS = [
  { value: 5_000, label: '每 5 秒' },
  { value: 15_000, label: '每 15 秒' },
  { value: 30_000, label: '每 30 秒' },
  { value: 60_000, label: '每 60 秒' },
  { value: 0, label: '手动刷新' },
];

export default function MonitorPage() {
  const { user } = useAuth();
  const showOverview = can(user, PERMISSIONS.monitorQuery);
  const showHistory = can(user, PERMISSIONS.monitorHistory);
  const [refreshMs, setRefreshMs] = useLocalStorage<number>('bms:monitor:refresh-ms', 15_000);
  const [storedVisitorWindow, setVisitorWindow] = useLocalStorage<VisitorWindow>(
    'bms:monitor:visitor-window',
    DEFAULT_VISITOR_WINDOW,
  );
  const activeVisitorWindow = visitorWindowOption(storedVisitorWindow);
  const refreshInterval = refreshMs > 0 ? refreshMs : false;

  const overview = useQuery({
    queryKey: ['monitor', 'overview'],
    queryFn: getMonitorOverview,
    enabled: showOverview,
    refetchInterval: refreshInterval,
    refetchIntervalInBackground: false,
  });

  const history = useQuery({
    queryKey: ['monitor', 'history', activeVisitorWindow.value],
    enabled: showHistory,
    queryFn: () => getMonitorHistory(activeVisitorWindow.hours),
    refetchInterval: refreshMs > 0 ? Math.max(refreshMs, 60_000) : false,
    refetchIntervalInBackground: false,
    placeholderData: keepPreviousData,
  });

  const visitors = overview.data?.visitors;
  const requests = overview.data?.requests;
  const runtime = overview.data?.runtime;
  const frequency = useQuery({
    queryKey: ['monitor', 'api-frequency'],
    queryFn: getApiFrequency,
    enabled: showOverview,
    refetchInterval: refreshInterval,
    refetchIntervalInBackground: false,
  });
  const historyPoints = history.data?.visitorHistory ?? [];
  const lastUpdated = overview.data?.capturedAt;

  const refreshAll = () => Promise.all([showOverview && overview.refetch(), showOverview && frequency.refetch(), showHistory && history.refetch()]);

  if (!showOverview && !showHistory) return <PageHeader title="仪表盘" description="当前账号暂无可查看的监控数据。" />;

  return (
    <>
      <PageHeader
        eyebrow='Observability'
        title='仪表盘'
        description='查看已授权的系统运行指标和访客趋势。'
        action={
          <>
            <TextField
              select
              size='small'
              value={refreshMs}
              onChange={(event) => setRefreshMs(Number(event.target.value))}
              slotProps={{ select: { 'aria-label': '监控数据刷新间隔' } }}
              sx={{ minWidth: 132 }}
            >
              {REFRESH_OPTIONS.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </TextField>
            <ActionButton
              variant='contained'
              icon={<RefreshRounded />}
              refresh
              onClick={refreshAll}
            >
              立即刷新
            </ActionButton>
          </>
        }
      />

      {showOverview && overview.isError && (
        <Alert
          severity='error'
          sx={{ mb: 3 }}
          action={
            <ActionButton
              color='inherit'
              size='small'
              icon={<RefreshRounded sx={{ fontSize: 16 }} />}
              refresh
              onClick={() => overview.refetch()}
            >
              重试
            </ActionButton>
          }
        >
          {describeApiError(overview.error, '监控数据加载失败。')}
        </Alert>
      )}

      {showOverview && <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(5, 1fr)' },
          gap: 2,
          mb: 3,
        }}
      >
        <MetricCard
          label='累计访客人次'
          value={visitors ? formatCount(visitors.totalVisitors) : '—'}
          caption='成功登录与令牌刷新次数'
          icon={<PeopleAltOutlined />}
          tone='info'
        />
        <MetricCard
          label='24小时访客数'
          value={visitors ? formatCount(visitors.last24HoursVisitors) : '—'}
          caption='近 24 小时成功登录与令牌刷新次数'
          icon={<ScheduleOutlined />}
          tone='success'
        />
        <MetricCard
          label='API 请求总数'
          value={requests ? formatCount(requests.totalRequests) : '—'}
          caption={requests ? `${requests.trackedApis} 个受监控接口` : '累计调用次数'}
          icon={<DnsOutlined />}
          tone='default'
        />
        <MetricCard
          label='进程 CPU'
          value={runtime ? formatPercent(runtime.processCpuUsage) : '—'}
          caption={runtime ? `系统 ${formatPercent(runtime.systemCpuUsage)}` : 'Actuator 运行时指标'}
          icon={<SpeedOutlined />}
          tone={runtime && runtime.processCpuUsage > 0.8 ? 'error' : 'success'}
        />
        <MetricCard
          label='堆内存'
          value={runtime ? formatBytes(runtime.heapUsedBytes) : '—'}
          caption={runtime ? `上限 ${formatBytes(runtime.heapMaxBytes)}` : 'JVM 运行时'}
          icon={<MemoryOutlined />}
          tone='warning'
        />
      </Box>}

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 1.65fr) minmax(300px, 1fr)' },
          gap: 2.5,
          mb: 2.5,
        }}
      >
        {showHistory && <SectionCard
          title='访客趋势'
          description={
            activeVisitorWindow.source === 'redis'
              ? `${activeVisitorWindow.label}内按小时统计的访客数（近 24 小时直接读取 Redis）`
              : `${activeVisitorWindow.label}内按小时归档聚合的访客数（每小时从 Redis 归档到 PostgreSQL）`
          }
          action={
            <Chip
              label={activeVisitorWindow.source === 'redis' ? 'Redis' : 'PostgreSQL'}
              size='small'
              variant='outlined'
              sx={{ color: 'text.secondary' }}
            />
          }
        >
          <VisitorWindowSelector value={activeVisitorWindow.value} onChange={setVisitorWindow} />
          <VisitorHistoryChart points={historyPoints} />
        </SectionCard>}
        {showOverview && <SectionCard
          title='后端运行时'
          description='来自 spring-boot-actuator 的 JVM / 进程指标'
          action={
            <Chip
              label={runtime ? '运行中' : '加载中'}
              size='small'
              color={runtime ? 'success' : 'default'}
              variant='outlined'
            />
          }
        >
          <RuntimePanel runtime={runtime} />
        </SectionCard>}
      </Box>

      {showOverview && <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          gap: 2.5,
          mb: 2.5,
        }}
      >
        <SectionCard
          title='API 访问频次'
          description='最近 6 小时，每 15 分钟汇总一次。点击图表中的时间位置可查看该时段的热点接口。'
        >
          <ApiFrequencyChart buckets={frequency.data}
            error={frequency.isError ? describeApiError(frequency.error, 'API 频次加载失败。') : null} />
        </SectionCard>

        <RedisRuntimePanel redis={overview.data?.redis} loading={overview.isPending} />
      </Box>}

      {showOverview && <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1, mt: 1 }}>
        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
          最后采集：{lastUpdated ? formatDateTime(lastUpdated) : '等待后端数据'}
        </Typography>
      </Stack>}
    </>
  );
}
