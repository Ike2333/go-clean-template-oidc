import { useTranslation } from '../i18n';
import { Box, Button, Stack, Typography } from '@mui/material';
import { Link } from 'react-router-dom';
import { Logo } from '../components/logo';
import { findNavItem } from './navigation';

export function ErrorPage({ crash = false }: { crash?: boolean }) {
  const t = useTranslation();
  return (
    <Stack sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', textAlign: 'center', p: 3 }}>
      <Logo />
      <Typography
        sx={{
          fontSize: { xs: 84, sm: 120 },
          fontWeight: 700,
          letterSpacing: '-8px',
          color: 'primary.main',
          lineHeight: 1.3,
          mt: 4,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {crash ? 'Oops.' : '404'}
      </Typography>
      <Typography variant='h1'>{crash ? t('页面遇到了一点问题。') : t('这里没有页面。')}</Typography>
      <Typography sx={{ color: 'text.secondary', mt: 2, maxWidth: 430 }}>
        {crash
          ? t('刷新页面再试一次；如果问题持续出现，请检查后端服务是否正常。')
          : t('这个地址可能已经移动，或者从未存在。回到控制台继续。')}
      </Typography>
      <Box sx={{ mt: 4 }}>
        {crash ? (
          <Button variant='contained' onClick={() => window.location.reload()}>
            {t('重新加载')}
          </Button>
        ) : (
          <Button component={Link} to='/' variant='contained'>
            {t('返回{page}', { page: t(findNavItem('/')?.label ?? '首页') })}
          </Button>
        )}
      </Box>
    </Stack>
  );
}
