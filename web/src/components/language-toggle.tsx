import TranslateRounded from '@mui/icons-material/TranslateRounded';
import { IconButton, Tooltip } from '@mui/material';
import { useLanguage } from '../i18n';

export function LanguageToggle() {
  const [locale, setLocale] = useLanguage();
  const chinese = locale === 'zh-CN';
  const label = chinese ? '切换到英文' : 'Switch to Chinese';
  return (
    <Tooltip title={chinese ? 'Switch to English' : '切换到简体中文'}>
      <IconButton color='inherit' aria-label={label} onClick={() => setLocale(chinese ? 'en-US' : 'zh-CN')}>
        <TranslateRounded fontSize='small' />
      </IconButton>
    </Tooltip>
  );
}
