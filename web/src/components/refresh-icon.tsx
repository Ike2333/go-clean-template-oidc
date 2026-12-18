import type { ReactNode } from 'react';
import { Box } from '@mui/material';
import { REFRESH_ANIMATION_MS } from '../hooks/use-refresh-guard';

/**
 * Rotates the leading refresh icon one full turn. The remount key restarts the
 * animation when a user clicks again while it is still spinning.
 */
export function RefreshIcon({
  spinning,
  spinKey,
  children,
}: {
  spinning: boolean;
  spinKey: number;
  children: ReactNode;
}) {
  return (
    <Box
      key={spinKey}
      component='span'
      className='bms-refresh-icon'
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        transformOrigin: 'center',
        animation: spinning
          ? `bms-refresh-spin ${REFRESH_ANIMATION_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`
          : 'none',
        '@keyframes bms-refresh-spin': {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
      }}
    >
      {children}
    </Box>
  );
}
