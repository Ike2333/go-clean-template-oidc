import { Typography } from '@mui/material';
import { Link } from 'react-router-dom';

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <Typography
      component={Link}
      to='/'
      aria-label='平台框架首页'
      sx={{
        color: light ? 'primary.contrastText' : 'text.primary',
        textDecoration: 'none',
        fontSize: 21,
        fontWeight: 750,
        letterSpacing: '-.9px',
      }}
    >
      平台框架
    </Typography>
  );
}
