import { useTranslation } from '../i18n';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Box, Button, Stack, Typography } from '@mui/material';
import LockOutlined from '@mui/icons-material/LockOutlined';
import { useAuth } from '../auth/auth-context';
import { can } from '../lib/permissions';
import { findNavItem } from './navigation';

/**
 * Route-level permission guard. The sidebar already hides routes the signed-in
 * user cannot read; this also blocks direct URL access and renders a friendly
 * 403 instead of letting the page fail with an API error.
 */
export function PermissionRoute({ permission, children }: { permission: string | readonly string[]; children: ReactNode }) {
  const { user } = useAuth();
  if (can(user, permission)) return children;
  return <ForbiddenPage />;
}

function ForbiddenPage() {
  const t = useTranslation();
  return (
    <Stack sx={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center', py: { xs: 8, md: 14 } }}>
      <Box
        sx={{
          width: 54,
          height: 54,
          borderRadius: '14px',
          display: 'grid',
          placeItems: 'center',
          bgcolor: 'action.hover',
          color: 'text.secondary',
          mb: 3,
        }}
      >
        <LockOutlined />
      </Box>
      <Typography variant='h1' sx={{ fontSize: { xs: 30, sm: 38 } }}>
        {t('当前账号无权访问此页面')}
      </Typography>
      <Typography sx={{ color: 'text.secondary', mt: 1.5, maxWidth: 460 }}>
        {t('该页面需要额外的操作权限。导航入口已对你的账号隐藏；如需访问，请联系管理员分配对应角色。')}
      </Typography>
      <Button component={Link} to='/' variant='contained' sx={{ mt: 4 }}>
        {t('返回{page}', { page: t(findNavItem('/')?.label ?? '首页') })}
      </Button>
    </Stack>
  );
}
