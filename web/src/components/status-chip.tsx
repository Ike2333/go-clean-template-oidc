import { Box, Chip } from '@mui/material';

export type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'default';

const colorPath = (tone: StatusTone) => (tone === 'default' ? 'text.secondary' : `${tone}.main`);

export function StatusChip({ label, tone = 'default' }: { label: string; tone?: StatusTone }) {
  return (
    <Chip
      label={label}
      icon={
        <Box
          component='span'
          sx={{ width: 5, height: 5, borderRadius: '50%', bgcolor: colorPath(tone), ml: '8px !important' }}
        />
      }
      sx={(theme) => {
        const { palette } = theme.vars ?? theme;
        return {
          color: colorPath(tone),
          bgcolor:
            tone === 'default' ? theme.alpha(palette.text.secondary, 0.08) : theme.alpha(palette[tone].main, 0.09),
        };
      }}
    />
  );
}
