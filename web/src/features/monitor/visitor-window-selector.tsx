import { useTranslation } from '../../i18n';
import { ButtonBase, Stack } from '@mui/material';
import { VISITOR_WINDOWS } from './visitor-window';
import type { VisitorWindow } from './visitor-window';

/**
 * A compact range switcher for the visitor chart. The buttons are local-only
 * controls; switching a range only changes the query parameter, and the chart
 * remains rendered while the new window loads.
 */
export function VisitorWindowSelector({
  value,
  onChange,
}: {
  value: VisitorWindow;
  onChange: (value: VisitorWindow) => void;
}) {
  const t = useTranslation();
  return (
    <Stack
      direction='row'
      role='group'
      aria-label={t('访客趋势时间窗口')}
      sx={{
        gap: 0.2,
        mb: 2,
        borderBottom: '1px solid',
        borderColor: 'divider',
        overflowX: 'auto',
        scrollbarWidth: 'none',
      }}
    >
      {VISITOR_WINDOWS.map((option) => {
        const active = option.value === value;
        return (
          <ButtonBase
            key={option.value}
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            sx={{
              px: 1.4,
              py: 1,
              minWidth: 0,
              flexShrink: 0,
              borderBottom: '2px solid',
              borderColor: active ? 'primary.main' : 'transparent',
              color: active ? 'primary.main' : 'text.secondary',
              fontWeight: active ? 650 : 500,
              fontSize: 12,
              whiteSpace: 'nowrap',
              transition: 'color 150ms ease, border-color 150ms ease',
              '&:hover': { color: 'primary.main' },
            }}
          >
            {t(option.label)}
          </ButtonBase>
        );
      })}
    </Stack>
  );
}
