import { getLocale, useTranslation } from '../../i18n';
import { useId, useState } from 'react';
import { skipToken, useQuery } from '@tanstack/react-query';
import { Alert, Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography, useTheme } from '@mui/material';
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
  useActiveTooltipCoordinate, useActiveTooltipLabel, useIsTooltipActive, usePlotArea,
} from 'recharts';
import { getApiHotspots } from '../../lib/api';
import type { ApiFrequencyBucket } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { formatChartDateHour, formatChartTime, formatCompactCount, formatCount } from './monitor-format';

export function ApiFrequencyChart({ buckets, error }: { buckets?: ApiFrequencyBucket[]; error: string | null }) {
  const t = useTranslation();
  const theme = useTheme();
  const { palette } = theme.vars ?? theme;
  const gradientId = useId();
  const [selected, setSelected] = useState<string | null>(null);
  const active = buckets?.find((bucket) => bucket.bucketStart === selected);
  const hotspots = useQuery({
    queryKey: ['monitor', 'api-hotspots', active?.bucketStart],
    queryFn: active ? () => getApiHotspots(active.bucketStart) : skipToken,
    enabled: Boolean(active),
  });

  if (error) return <Alert severity='error'>{error}</Alert>;
  if (!buckets) return <Typography>{t('正在加载请求计数…')}</Typography>;

  return (
    <Stack spacing={2}>
      <Box
        role='group'
        aria-label={t('每 15 分钟 API 请求总量')}
        sx={{
          height: 300,
          minWidth: 0,
          // Keep hover on the chart wrapper and prevent clicks from focusing Recharts' SVG layers.
          '& .recharts-surface': { pointerEvents: 'none' },
          '& .api-bucket': { pointerEvents: 'auto', cursor: 'pointer' },
          '& .api-bucket:hover .api-bucket-marker, & .api-bucket:focus-visible .api-bucket-marker': {
            stroke: 'text.primary',
            strokeWidth: 2,
          },
        }}
      >
        <ResponsiveContainer width='100%' height='100%' minWidth={0}>
          <AreaChart accessibilityLayer={false} data={buckets} margin={{ left: -12, right: 14, top: 12, bottom: 8 }}>
            <defs>
              <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
                <stop offset='0%' stopColor={palette.primary.main} stopOpacity={0.2} />
                <stop offset='100%' stopColor={palette.primary.main} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke={palette.divider} vertical={false} strokeDasharray='4 4' />
            <XAxis
              dataKey='bucketStart'
              tickFormatter={formatChartTime}
              minTickGap={28}
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.text.secondary, fontSize: 10 }}
              dy={10}
            />
            <YAxis
              allowDecimals={false}
              tickFormatter={formatCompactCount}
              axisLine={false}
              tickLine={false}
              tick={{ fill: palette.text.secondary, fontSize: 10 }}
            />
            <Tooltip
              labelFormatter={(value) => formatChartDateHour(String(value))}
              formatter={(value) => formatCount(Number(value))}
              contentStyle={{ background: palette.background.paper, border: `1px solid ${palette.divider}`, borderRadius: 8 }}
            />
            <BucketCursorTarget onSelect={setSelected} />
            <Area
              name={t('请求数')}
              type='monotone'
              dataKey='requests'
              stroke={palette.primary.main}
              strokeWidth={2.5}
              fill={`url(#${gradientId})`}
              isAnimationActive={false}
              activeDot={false}
              dot={({ cx, cy, index }) => {
                const bucket = buckets[index];
                if (!bucket || cx == null || cy == null) return null;
                const pressed = bucket.bucketStart === selected;
                return (
                  <g
                    className='api-bucket'
                    role='button'
                    tabIndex={0}
                    aria-pressed={pressed}
                    aria-label={t('{time}，{count} 次请求', { time: formatChartDateHour(bucket.bucketStart), count: formatCount(bucket.requests) })}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setSelected(bucket.bucketStart)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelected(bucket.bucketStart);
                      }
                    }}
                  >
                    <circle cx={cx} cy={cy} r={8} fill='transparent' />
                    <circle className='api-bucket-marker' cx={cx} cy={cy} r={pressed ? 5 : 3} fill={palette.primary.main} />
                  </g>
                );
              }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </Box>
      {active && (
        <Stack spacing={1} aria-live='polite'>
          <Typography variant='h3'>{t('热点接口 ·')} {formatChartDateHour(active.bucketStart)}</Typography>
          {active.failures && (
            <Box component='section' aria-label={t('错误请求估算')} sx={{ borderLeft: 3, borderColor: 'warning.main', pl: 1.5 }}>
              <Typography variant='body2' sx={{ fontWeight: 600 }}>
                {t('约 {count} 个接口返回过 HTTP 4xx 或 5xx', { count: formatCount(active.failures.estimatedRoutes) })}
              </Typography>
              <Stack component='ul' spacing={0.5} sx={{ listStyle: 'none', m: 0, mt: 0.5, p: 0 }}>
                {active.failures.hotspots.map(({ endpoint, estimatedRequests }) => (
                  <Box key={endpoint} component='li' sx={{ display: 'flex', gap: 2, justifyContent: 'space-between' }}>
                    <Typography component='code' variant='body2' sx={{ fontFamily: 'monospace', overflowWrap: 'anywhere' }}>
                      {endpoint}
                    </Typography>
                    <Typography variant='body2' color='text.secondary' sx={{ whiteSpace: 'nowrap' }}>
                      {t('约 {count} 次错误', { count: formatCount(estimatedRequests) })}
                    </Typography>
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
          {hotspots.isPending && <Typography color='text.secondary'>{t('正在加载热点接口…')}</Typography>}
          {hotspots.isError && <Alert severity='error'>{describeApiError(hotspots.error, t('热点接口加载失败。'))}</Alert>}
          {hotspots.data?.length === 0 && <Typography color='text.secondary'>{t('该时段没有 API 调用。')}</Typography>}
          {!!hotspots.data?.length && (
            <TableContainer>
              <Table size='small' aria-label={t('所选时段调用量前 10 的接口')} sx={{ minWidth: 540 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('接口')}</TableCell>
                    <TableCell align='right'>{t('调用次数')}</TableCell>
                    <TableCell align='right'>P50（ms）</TableCell>
                    <TableCell align='right'>P95（ms）</TableCell>
                    <TableCell align='right'>P99（ms）</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {hotspots.data.map((api) => (
                    <TableRow key={`${api.method} ${api.path}`}>
                      <TableCell component='th' scope='row' sx={{ overflowWrap: 'anywhere', fontFamily: 'monospace' }}>
                        {api.method} {api.path}
                      </TableCell>
                      <TableCell align='right'>{formatCount(api.requests)}</TableCell>
                      <TableCell align='right'>{formatLatency(api.p50Ms)}</TableCell>
                      <TableCell align='right'>{formatLatency(api.p95Ms)}</TableCell>
                      <TableCell align='right'>{formatLatency(api.p99Ms)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Stack>
      )}
    </Stack>
  );
}

function BucketCursorTarget({ onSelect }: { onSelect: (bucketStart: string) => void }) {
  const visible = useIsTooltipActive();
  const cursor = useActiveTooltipCoordinate();
  const bucketStart = useActiveTooltipLabel();
  const plot = usePlotArea();
  if (!visible || !cursor || !plot || typeof bucketStart !== 'string') return null;

  // Widen the hit target without changing the visible tooltip line.
  return (
    <line
      className='api-bucket-cursor'
      aria-hidden='true'
      x1={cursor.x}
      x2={cursor.x}
      y1={plot.y}
      y2={plot.y + plot.height}
      stroke='transparent'
      strokeWidth={14}
      pointerEvents='stroke'
      cursor='pointer'
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onSelect(bucketStart)}
    />
  );
}

function formatLatency(ms: number | null) {
  return ms == null ? '—' : ms.toLocaleString(getLocale(), { maximumFractionDigits: 2 });
}
