import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import { IconButton, Stack, Tooltip } from '@mui/material';
import { useTranslation } from '../i18n';
import { usePreferences } from '../theme/preferences';
import { LanguageToggle } from './language-toggle';

export function DisplayControls() {
  const t = useTranslation();
  const { preferences, updatePreferences } = usePreferences();
  const dark = preferences.mode === 'dark';

  return (
    <Stack direction='row' sx={{ alignItems: 'center', gap: { xs: 0.3, sm: 0.8 } }}>
      <LanguageToggle />
      <Tooltip title={dark ? t('切换到浅色模式') : t('切换到深色模式')}>
        <IconButton
          color='inherit'
          aria-label={t('切换明暗模式')}
          aria-pressed={dark}
          onClick={() => updatePreferences({ mode: dark ? 'light' : 'dark' })}
        >
          {dark ? <LightModeOutlined fontSize='small' /> : <DarkModeOutlined fontSize='small' />}
        </IconButton>
      </Tooltip>
    </Stack>
  );
}
