import { getLocale, useTranslation } from '../../i18n';
import { Box, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import MemoryOutlined from '@mui/icons-material/MemoryOutlined';
import SpeedOutlined from '@mui/icons-material/SpeedOutlined';
import type { MonitorRuntime } from '../../lib/api-types';
import { formatBytes, formatPercent, formatUptime } from './monitor-format';

export function RuntimePanel({ runtime }: { runtime: MonitorRuntime | undefined }) {
  const t = useTranslation();
  if (!runtime) {
    return (
      <Stack sx={{ gap: 2 }}>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {t('正在读取运行时指标…')}
        </Typography>
        <LinearProgress />
      </Stack>
    );
  }

  const heapRatio =
    runtime.heapGoalBytes > 0
      ? Math.max(0, Math.min(1, runtime.heapUsedBytes / runtime.heapGoalBytes))
      : 0;

  return (
    <Stack sx={{ gap: 2 }}>
      <Box>
        <Stack direction='row' sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.8 }}>
          <Stack direction='row' sx={{ alignItems: 'center', gap: 0.8 }}>
            <SpeedOutlined sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('进程 CPU')}
            </Typography>
          </Stack>
          <Typography variant='body2' sx={{ fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>
            {formatPercent(runtime.processCpuUsage)}
          </Typography>
        </Stack>
        <LinearProgress
          variant='determinate'
          value={runtime.processCpuUsage * 100}
          color={runtime.processCpuUsage > 0.8 ? 'error' : runtime.processCpuUsage > 0.5 ? 'warning' : 'primary'}
          aria-label={t('进程 CPU 使用率')}
        />
        <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mt: 0.7 }}>
          {t('系统 CPU')} {formatPercent(runtime.systemCpuUsage)} {t('· 平均负载')}{' '}
          {runtime.systemLoadAverage >= 0 ? runtime.systemLoadAverage.toFixed(2) : t('不可用')}
        </Typography>
      </Box>

      <Box>
        <Stack direction='row' sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.8 }}>
          <Stack direction='row' sx={{ alignItems: 'center', gap: 0.8 }}>
            <MemoryOutlined sx={{ fontSize: 16, color: 'text.secondary' }} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('堆内存')}
            </Typography>
          </Stack>
          <Typography variant='body2' sx={{ fontWeight: 650, fontVariantNumeric: 'tabular-nums' }}>
            {formatPercent(heapRatio)}
          </Typography>
        </Stack>
        <LinearProgress
          variant='determinate'
          value={heapRatio * 100}
          color={heapRatio > 0.85 ? 'error' : heapRatio > 0.65 ? 'warning' : 'success'}
          aria-label={t('堆内存使用率')}
        />
        <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mt: 0.7 }}>
          {formatBytes(runtime.heapUsedBytes)} / {formatBytes(runtime.heapGoalBytes)} {t('· 栈内存')}{' '}
          {formatBytes(runtime.stackBytes)}
        </Typography>
      </Box>

      <Divider />

      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 1.6 }}>
        <RuntimeDetail label={t('Goroutine 数')} value={runtime.goroutines.toLocaleString(getLocale())} />
        <RuntimeDetail label={t('运行时长')} value={formatUptime(runtime.uptimeSeconds)} />
        <RuntimeDetail label={t('Go 并行度')} value={String(runtime.availableProcessors)} />
        <RuntimeDetail label={t('GC 次数')} value={runtime.gcCycles.toLocaleString(getLocale())} />
      </Box>
    </Stack>
  );
}

function RuntimeDetail({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block' }}>
        {label}
      </Typography>
      <Typography variant='body2' sx={{ fontWeight: 600 }}>
        {value}
      </Typography>
    </Box>
  );
}
