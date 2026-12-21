import { useTranslation } from '../i18n';
import { Typography } from '@mui/material';
import { Link } from 'react-router-dom';

export function Logo({ light = false }: { light?: boolean }) {
  const t = useTranslation();
  return (
    <Typography
      component={Link}
      to='/'
      aria-label={t('这是标题首页')}
      sx={{
        color: light ? 'primary.contrastText' : 'text.primary',
        textDecoration: 'none',
        fontSize: 21,
        fontWeight: 750,
        letterSpacing: '-.9px',
      }}
    >
      {t('这是标题')}
    </Typography>
  );
}
