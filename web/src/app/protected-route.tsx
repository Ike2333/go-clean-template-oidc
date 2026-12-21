import { useTranslation } from '../i18n';
import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useAuth } from '../auth/auth-context';
import { Logo } from '../components/logo';
import { hasPublicRoute } from './navigation';
import { PageLoading } from './page-loading';

export function ProtectedRoute({
  children,
  loginPath = hasPublicRoute('/login') ? '/login' : null,
}: {
  children: ReactNode;
  loginPath?: string | null;
}) {
  const t = useTranslation();
  const { status, refreshSession } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageLoading />;
  if (status === 'anonymous') {
    if (loginPath) {
      return (
        <Navigate
          to={loginPath}
          replace
          state={{ from: `${location.pathname}${location.search}${location.hash}` }}
        />
      );
    }
    return (
      <Stack sx={{ minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', textAlign: 'center', p: 3 }}>
        <Logo />
        <Typography variant='h1' sx={{ mt: 4 }}>
          {t('当前未登录')}
        </Typography>
        <Typography sx={{ color: 'text.secondary', mt: 1.5, maxWidth: 440 }}>
          {t('当前控制台未启用内置登录页，请先完成会话认证后再刷新页面。')}
        </Typography>
        <Box sx={{ mt: 4 }}>
          <Button variant='contained' onClick={() => void refreshSession()}>
            {t('重新检测会话')}
          </Button>
        </Box>
      </Stack>
    );
  }
  return children;
}
