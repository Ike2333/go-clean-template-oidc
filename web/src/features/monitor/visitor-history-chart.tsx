import { useTranslation } from '../../i18n';
import { useId } from 'react';
import { Box, Typography, useTheme } from '@mui/material';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonitorHistoryPoint } from '../../lib/api-types';
import {
  formatChartDate,
  formatChartDateHour,
  formatChartDateTime,
  formatChartMonth,
  formatChartTime,
  formatCompactCount,
  formatCount,
} from './monitor-format';

export function VisitorHistoryChart({
  points,
}: {
  points: MonitorHistoryPoint[];
}) {
  const t = useTranslation();
  const theme = useTheme();
  const { palette } = theme.vars ?? theme;
  const gradientId = useId();

  if (points.length === 0) {
    return (
      <Box
        sx={{
          height: 300,
          display: 'grid',
          placeItems: 'center',
          border: '1px dashed',
          borderColor: 'divider',
          borderRadius: '10px',
          color: 'text.secondary',
          textAlign: 'center',
          px: 2,
        }}
      >
        <Typography variant='body2'>
          {t('按小时合并的访客数据会在应用运行后逐步出现。当前可以查看上方 24 小时访客数。')}
        </Typography>
      </Box>
    );
  }

  const firstMs = Date.parse(points[0]!.bucketStart);
  const lastMs = Date.parse(points[points.length - 1]!.bucketStart);
  const spanHours = Number.isFinite(firstMs) && Number.isFinite(lastMs)
    ? Math.abs(lastMs - firstMs) / 3_600_000
    : 0;
  const tickFormatter = spanHours > 24 * 180
    ? formatChartMonth
    : spanHours > 24 * 10
      ? formatChartDate
      : spanHours > 48
        ? formatChartDateHour
        : formatChartTime;
  const maxVisitors = Math.max(
    1,
    ...points.map((point) => Math.max(point.visits, point.totalVisitors)),
  );

  const data = points.map((point) => ({
    // Keep the raw instant here; XAxis applies tickFormatter exactly once.
    time: point.bucketStart,
    fullTime: formatChartDateTime(point.bucketStart),
    visits: point.visits,
    totalVisitors: point.totalVisitors,
  }));

  return (
    <Box
      sx={{
        height: 300,
        width: '100%',
        minWidth: 0,
        outline: 'none',
        '& .recharts-wrapper, & .recharts-surface, & .recharts-wrapper svg': {
          outline: 'none',
        },
        '& .recharts-wrapper:focus, & .recharts-wrapper:focus-visible, & .recharts-surface:focus, & svg:focus':
          {
            outline: 'none',
          },
      }}
      role='img'
      aria-label={t('历史访客趋势图，包含每时段访客数与累计访客人次两条曲线')}
      onMouseDown={(event) => event.preventDefault()}
    >
      <ResponsiveContainer width='100%' height='100%' minWidth={0}>
        <AreaChart
          data={data}
          accessibilityLayer={false}
          margin={{ top: 12, right: 12, bottom: 0, left: -18 }}
        >
          <defs>
            <linearGradient id={gradientId} x1='0' y1='0' x2='0' y2='1'>
              <stop offset='0%' stopColor={palette.primary.main} stopOpacity={0.2} />
              <stop offset='100%' stopColor={palette.primary.main} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={palette.divider} strokeDasharray='4 4' />
          <XAxis
            dataKey='time'
            axisLine={false}
            tickLine={false}
            minTickGap={28}
            tick={{ fill: palette.text.secondary, fontSize: 10 }}
            tickFormatter={tickFormatter}
            dy={10}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            domain={[0, maxVisitors]}
            allowDecimals={false}
            tick={{ fill: palette.text.secondary, fontSize: 10 }}
            tickFormatter={formatCompactCount}
          />
          <Tooltip
            contentStyle={{
              background: palette.background.paper,
              border: `1px solid ${palette.divider}`,
              borderRadius: 8,
              fontSize: 12,
            }}
            labelFormatter={(_, payload) => payload?.[0]?.payload?.fullTime ?? ''}
            formatter={(value) => formatCount(Number(value))}
          />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Area
            name={t('累计访客人次')}
            type='monotone'
            dataKey='totalVisitors'
            stroke={palette.primary.main}
            strokeWidth={2.5}
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
          />
          <Area
            name={t('时段访客数')}
            type='monotone'
            dataKey='visits'
            stroke={palette.secondary.main}
            strokeWidth={2}
            fill='transparent'
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </Box>
  );
}
