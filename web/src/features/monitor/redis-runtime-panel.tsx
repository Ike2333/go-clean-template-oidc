import { Alert, Box, Chip, LinearProgress, Typography } from '@mui/material';
import { SectionCard } from '../../components/section-card';
import type { MonitorRedisRuntime } from '../../lib/api-types';
import { formatDateTime } from '../../lib/format';
import { formatBytes, formatCount, formatUptime } from './monitor-format';

export function RedisRuntimePanel({ redis, loading }: { redis: MonitorRedisRuntime | null | undefined; loading: boolean }) {
  return (
    <SectionCard
      title='Redis 运行状态'
      action={<Chip size='small' variant='outlined' color={redis ? 'success' : 'default'}
        label={redis ? '采集正常' : loading ? '采集中' : '指标不可用'} />}
    >
      {redis ? (
        <Box
          component='dl'
          sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' }, gap: 2.5 }}
        >
          <RedisDetail label='启动时间' value={formatDateTime(redis.startedAt)} />
          <RedisDetail label='运行时长' value={display(redis.uptimeSeconds, formatUptime)} />
          <RedisDetail label='已用内存' value={display(redis.usedMemoryBytes, formatBytes)} />
          <RedisDetail label='内存峰值' value={display(redis.peakMemoryBytes, formatBytes)} />
          <RedisDetail label='内存上限' value={redis.maxMemoryBytes === 0 ? '未配置' : display(redis.maxMemoryBytes, formatBytes)} />
          <RedisDetail label='客户端连接数' value={display(redis.connectedClients, formatCount)} />
          <RedisDetail label='每秒命令数' value={display(redis.opsPerSecond, formatCount)} />
          <RedisDetail label='Redis 版本' value={redis.version ?? '—'} />
        </Box>
      ) : loading ? (
        <LinearProgress aria-label='正在采集 Redis 运行指标' />
      ) : (
        <Alert severity='warning'>暂时无法读取 Redis 运行指标。</Alert>
      )}
    </SectionCard>
  );
}

function RedisDetail({ label, value }: { label: string; value: string }) {
  return (
    <Box>
      <Typography component='dt' variant='caption' color='text.secondary'>{label}</Typography>
      <Typography component='dd' variant='body2' sx={{ m: 0, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
        {value}
      </Typography>
    </Box>
  );
}

function display(value: number | null, format: (value: number) => string) {
  return value == null ? '—' : format(value);
}
