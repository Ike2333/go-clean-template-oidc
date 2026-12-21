import { translate as tr } from '../i18n';
import { Box, CircularProgress, Stack, Typography } from '@mui/material';
import { Logo } from '../components/logo';

export function PageLoading({ label = tr('正在恢复会话…') }: { label?: string }) {
  return (
    <Stack
      sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', gap: 2.5, p: 3 }}
      role='status'
      aria-live='polite'
    >
      <Logo />
      <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5, color: 'text.secondary' }}>
        <CircularProgress size={18} />
        <Typography variant='body2'>{label}</Typography>
      </Stack>
      <Box sx={{ width: 180, height: 1, bgcolor: 'divider' }} />
    </Stack>
  );
}
