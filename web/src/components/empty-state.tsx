import { translate as tr } from '../i18n';
import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import SearchOffRounded from '@mui/icons-material/SearchOffRounded';

export function EmptyState({
  title = tr('没有找到结果'),
  description = tr('尝试调整搜索关键词或筛选条件。'),
  action,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <Box sx={{ textAlign: 'center', py: 7, px: 2 }}>
      <SearchOffRounded sx={{ fontSize: 38, color: 'text.disabled', mb: 1.5 }} />
      <Typography variant='h4'>{title}</Typography>
      <Typography sx={{ color: 'text.secondary', mt: 1, mb: 2 }}>{description}</Typography>
      {action}
    </Box>
  );
}
