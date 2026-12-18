import type { ReactNode } from 'react';
import { Box, Card, Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';

export function MetricCard({
  label,
  value,
  caption,
  icon,
  tone = 'default',
  sx,
}: {
  label: string;
  value: string;
  caption?: string;
  icon: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'info' | 'error';
  sx?: SxProps<Theme>;
}) {
  const toneColor = tone === 'default' ? 'text.secondary' : `${tone}.main`;
  return (
    <Card sx={{ p: 2.5, ...sx }}>
      <Stack direction='row' sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
          {label}
        </Typography>
        <Box
          sx={{
            display: 'grid',
            placeItems: 'center',
            width: 30,
            height: 30,
            color: toneColor,
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: '8px',
            flexShrink: 0,
            '& svg': { fontSize: 17 },
          }}
        >
          {icon}
        </Box>
      </Stack>
      <Typography
        sx={{
          fontSize: { xs: 23, lg: 27 },
          fontWeight: 650,
          letterSpacing: '-1px',
          mt: 1.4,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {value}
      </Typography>
      {caption && (
        <Stack direction='row' sx={{ alignItems: 'center', gap: 0.7, mt: 1.2 }}>
          <Box sx={{ width: 6, height: 6, borderRadius: '50%', bgcolor: toneColor }} />
          <Typography variant='caption' sx={{ color: 'text.secondary' }}>
            {caption}
          </Typography>
        </Stack>
      )}
    </Card>
  );
}
