import { useId, useState } from 'react';
import CheckRounded from '@mui/icons-material/CheckRounded';
import LanguageIcon from '@mui/icons-material/Language';
import { IconButton, Menu, MenuItem, Tooltip } from '@mui/material';
import { useLanguage, useTranslation } from '../i18n';

const languages = [
  { locale: 'zh-CN', name: '中文' },
  { locale: 'en-US', name: 'English' },
] as const;

export function LanguageToggle() {
  const [locale, setLocale] = useLanguage();
  const t = useTranslation();
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const menuId = useId();
  const open = Boolean(anchor);
  const label = t('选择语言');

  return (
    <>
      <Tooltip title={open ? '' : label}>
        <IconButton
          color='inherit'
          aria-label={label}
          aria-haspopup='menu'
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={(event) => setAnchor(event.currentTarget)}
        >
          <LanguageIcon fontSize='small' />
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={open}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          list: { id: menuId, 'aria-label': label },
          paper: { sx: { minWidth: 144, mt: 0.75 } },
        }}
      >
        {languages.map((language) => (
          <MenuItem
            key={language.locale}
            lang={language.locale}
            role='menuitemradio'
            aria-checked={locale === language.locale}
            selected={locale === language.locale}
            sx={{ justifyContent: 'space-between', gap: 2 }}
            onClick={() => {
              setAnchor(null);
              if (locale !== language.locale) setLocale(language.locale);
            }}
          >
            {language.name}
            {locale === language.locale && <CheckRounded fontSize='small' color='primary' />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
