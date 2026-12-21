import { useTranslation } from '../i18n';
import {
  Dialog,
  DialogContent,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
  Typography,
} from '@mui/material';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getVisibleNavigation, navigation } from './navigation';
import type { NavItem } from './navigation';
import { useAuth } from '../auth/auth-context';

export function PageSearch({
  open,
  onClose,
  navItems = navigation,
}: {
  open: boolean;
  onClose: () => void;
  navItems?: readonly NavItem[];
}) {
  const t = useTranslation();
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const visibleNavigation = useMemo(
    () => getVisibleNavigation(user, navItems),
    [user, navItems],
  );
  const matches = visibleNavigation.filter((item) =>
    `${t(item.label)} ${t(item.description)}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  const go = (path: string) => {
    navigate(path);
    onClose();
    setQuery('');
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth='sm' fullWidth aria-label={t('搜索控制台页面')}>
      <DialogContent>
        <TextField
          fullWidth
          autoFocus
          placeholder={t('想去哪里？')}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || !matches[0] || event.nativeEvent.isComposing) return;
            // Focus returns to the search button when the dialog closes.
            event.preventDefault();
            go(matches[0].path);
          }}
          slotProps={{
            htmlInput: { 'aria-label': t('搜索控制台页面') },
            input: {
              startAdornment: (
                <InputAdornment position='start'>
                  <SearchRounded />
                </InputAdornment>
              ),
            },
          }}
        />
        <Typography variant='overline' sx={{ color: 'text.secondary', display: 'block', mt: 2 }}>
          {t('页面')}
        </Typography>
        <List component='div'>
          {matches.map((item) => (
            <ListItemButton key={item.path} onClick={() => go(item.path)} sx={{ borderRadius: '8px' }}>
              <ListItemIcon>
                <item.icon fontSize='small' />
              </ListItemIcon>
              <ListItemText primary={t(item.label)} secondary={t(item.description)} />
            </ListItemButton>
          ))}
        </List>
        {!matches.length && (
          <Typography sx={{ color: 'text.secondary', p: 3, textAlign: 'center' }}>{t('没有找到匹配「{query}」的页面。', { query })}</Typography>
        )}
        <Typography variant='caption' sx={{ color: 'text.secondary' }}>
          {t('按 Enter 打开第一个结果 · Esc 关闭')}
        </Typography>
      </DialogContent>
    </Dialog>
  );
}
