import { translate as tr, useTranslation } from '../i18n';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Box,
  Button,
  CircularProgress,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import MenuRounded from '@mui/icons-material/MenuRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import KeyboardArrowDownRounded from '@mui/icons-material/KeyboardArrowDownRounded';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import LogoutRounded from '@mui/icons-material/LogoutRounded';
import PublicRounded from '@mui/icons-material/PublicRounded';
import BusinessOutlined from '@mui/icons-material/BusinessOutlined';
import CheckRounded from '@mui/icons-material/CheckRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Logo } from '../components/logo';
import { LanguageToggle } from '../components/language-toggle';
import { ConfirmDialog } from '../components/confirm-dialog';
import { OrganizationAvatar } from '../components/organization-avatar';
import { UserAvatar } from '../components/user-avatar';
import { useFeedback } from '../components/feedback';
import {
  navigation,
  findNavItem,
  getVisibleNavigation,
  hasConsoleRoute,
  hasPublicRoute,
} from './navigation';
import type { NavItem } from './navigation';
import { PageSearch } from './page-search';
import { usePreferences } from '../theme/preferences';
import { useAuth } from '../auth/auth-context';
import { sessionStore } from '../lib/session';
import { displayName } from '../lib/format';
import { can, PERMISSIONS } from '../lib/permissions';
import { describeApiError } from '../lib/error-messages';

const sidebarWidth = 236;
const currentYear = new Date().getFullYear();

function isGlobalOrganization(organization: { code: string } | null): boolean {
  return organization?.code === 'global';
}

function organizationLabel(organization: { code: string; name: string } | null, fallback: string): string {
  if (!organization) return fallback;
  return organization.name.trim() || (isGlobalOrganization(organization) ? tr('全局域') : fallback);
}

function ModeToggle() {
  const t = useTranslation();
  const { preferences: { mode }, updatePreferences } = usePreferences();
  const light = mode === 'light';
  return (
    <Tooltip title={light ? t('切换到深色模式') : t('切换到浅色模式')}>
      <IconButton aria-label={t('切换明暗模式')} onClick={() => updatePreferences({ mode: light ? 'dark' : 'light' })}>
        {light ? <DarkModeOutlined sx={{ fontSize: 19 }} /> : <LightModeOutlined sx={{ fontSize: 19 }} />}
      </IconButton>
    </Tooltip>
  );
}

export function AppLayout({
  navItems = navigation,
  hasLoginRoute = hasPublicRoute('/login'),
}: {
  navItems?: readonly NavItem[];
  hasLoginRoute?: boolean;
} = {}) {
  const t = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, switchOrganization, reloadUser } = useAuth();
  const notify = useFeedback();
  const snapshot = useSyncExternalStore(sessionStore.subscribe, sessionStore.get, sessionStore.get);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [organizationAnchor, setOrganizationAnchor] = useState<HTMLElement | null>(null);
  const [switchingOrganizationId, setSwitchingOrganizationId] = useState<number | null>(null);
  const [refreshingOrganizations, setRefreshingOrganizations] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNavigation = useMemo(
    () => getVisibleNavigation(user, navItems),
    [user, navItems],
  );
  const navSections = useMemo(
    () => [...new Set(visibleNavigation.map((item) => item.section))],
    [visibleNavigation],
  );

  const current = findNavItem(location.pathname, navItems);
  const hasOrganizationInfoRoute = hasConsoleRoute('/organization', navItems);
  const hasOrganizationsRoute = hasConsoleRoute('/organizations', navItems);
  const hasProfileRoute = hasConsoleRoute('/profile', navItems);
  const hasAppearanceRoute = hasConsoleRoute('/appearance', navItems);
  const name = user ? displayName(user) : t('账号');
  const avatar = user?.avatar?.trim() || undefined;
  const currentOrganization = user?.currentOrganization ?? null;
  const organizations = user?.organizations ?? [];
  const isSelected = (item: NavItem) =>
    location.pathname === item.path ||
    (item.path !== '/' && location.pathname.startsWith(`${item.path}/`));

  useEffect(() => {
    document.title = `${t(current?.label ?? '控制台')} · ${t('这是标题')}`;
    return () => { document.title = t('这是标题'); };
  }, [current?.label, t]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await logout();
      notify(t('已安全退出登录。'));
      if (hasLoginRoute) navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
      setLogoutOpen(false);
      setProfileAnchor(null);
    }
  }

  async function handleSwitchOrganization(organizationId: number) {
    if (organizationId === currentOrganization?.id) {
      setOrganizationAnchor(null);
      return;
    }
    setSwitchingOrganizationId(organizationId);
    try {
      const me = await switchOrganization(organizationId);
      notify(t('已切换到「{organization}」。', { organization: organizationLabel(me.currentOrganization, t('组织')) }));
      setOrganizationAnchor(null);
    } catch (error) {
      notify(describeApiError(error, t('切换组织失败。')));
    } finally {
      setSwitchingOrganizationId(null);
    }
  }

  async function handleRefreshOrganizations() {
    if (refreshingOrganizations) return;
    setRefreshingOrganizations(true);
    try {
      await reloadUser();
      notify(t('组织列表已刷新。'));
    } catch (error) {
      notify(describeApiError(error, t('组织列表刷新失败。')));
    } finally {
      setRefreshingOrganizations(false);
    }
  }


  const sidebar = (
    <Stack sx={{ height: '100%', px: 2 }}>
      <Stack
        direction='row'
        sx={{ alignItems: 'center', justifyContent: 'space-between', px: 1, height: 85, flexShrink: 0 }}
      >
        <Logo />
        <IconButton aria-label={t('关闭导航')} onClick={() => setMobileOpen(false)} sx={{ display: { md: 'none' } }}>
          <CloseRounded />
        </IconButton>
      </Stack>

      <Button
        variant='outlined'
        color='inherit'
        onClick={(event) => setOrganizationAnchor(event.currentTarget)}
        aria-label={t('切换组织')}
        sx={{ justifyContent: 'flex-start', p: 1.1, mb: 2, textAlign: 'left', minWidth: 0 }}
      >
        <Stack direction='row' sx={{ gap: 1.2, alignItems: 'center', minWidth: 0, width: '100%' }}>
          <OrganizationAvatar
            variant='rounded'
            logo={currentOrganization?.logo ?? null}
            alt={organizationLabel(currentOrganization, t('组织'))}
            sx={{ width: 36, height: 36, flexShrink: 0, bgcolor: 'primary.main', color: 'primary.contrastText' }}
            fallback={
              isGlobalOrganization(currentOrganization) ? <PublicRounded sx={{ width: '55%', height: '55%' }} /> : undefined
            }
          />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant='subtitle2' noWrap>
              {organizationLabel(currentOrganization, t('未加入组织'))}
            </Typography>
            <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block' }} noWrap>
              {currentOrganization ? currentOrganization.code : t('点击切换组织')}
            </Typography>
          </Box>
          <KeyboardArrowDownRounded sx={{ fontSize: 17, color: 'text.secondary', flexShrink: 0 }} />
        </Stack>
      </Button>

      <Box component='nav' aria-label={t('主导航')} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {navSections.map((section) => (
          <Box key={section} sx={{ mb: 2 }}>
            <Typography variant='overline' sx={{ color: 'text.secondary', px: 1.5 }}>
              {t(section)}
            </Typography>
            <List component='div' disablePadding sx={{ mt: 1 }}>
              {visibleNavigation
                .filter((item) => item.section === section)
                .map((item) => (
                  <ListItemButton
                    component={Link}
                    to={item.path}
                    key={item.path}
                    selected={isSelected(item)}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      borderRadius: '8px',
                      py: 0.8,
                      px: 1.5,
                      mb: 0.45,
                      minHeight: 40,
                      color: 'text.secondary',
                      '&.Mui-selected': {
                        bgcolor: (theme) => theme.alpha((theme.vars ?? theme).palette.primary.main, 0.09),
                        color: 'primary.main',
                        '&::after': {
                          content: '""',
                          width: 5,
                          height: 5,
                          borderRadius: '50%',
                          bgcolor: 'primary.main',
                        },
                      },
                      '&.Mui-selected:hover': {
                        bgcolor: (theme) => theme.alpha((theme.vars ?? theme).palette.primary.main, 0.14),
                      },
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 32, color: 'inherit' }}>
                      <item.icon sx={{ fontSize: 19 }} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t(item.label)}
                      slotProps={{ primary: { sx: { fontSize: 12.5, fontWeight: 550 } } }}
                    />
                  </ListItemButton>
                ))}
            </List>
          </Box>
        ))}
      </Box>


      <Stack direction='row' sx={{ alignItems: 'center', gap: 0.7, p: 1, pb: 2 }}>
        <Box
          sx={{
            width: 5,
            height: 5,
            bgcolor: snapshot ? 'success.main' : 'warning.main',
            borderRadius: '50%',
          }}
        />
        <Typography variant='caption' sx={{ color: 'text.secondary', fontSize: 10 }}>
          {t('这是标题')}
        </Typography>
        <Typography variant='caption' sx={{ color: 'text.secondary', ml: 'auto', fontSize: 10 }}>
          {t('访问 · 会话')}
        </Typography>
      </Stack>
    </Stack>
  );

  return (
    <Box>
      <a className='skip-link' href='#main-content'>
        {t('跳到主要内容')}
      </a>
      <Drawer
        variant='permanent'
        sx={{
          display: { xs: 'none', md: 'block' },
          '& .MuiDrawer-paper': { width: sidebarWidth, borderRight: '1px solid', borderColor: 'divider' },
        }}
      >
        {sidebar}
      </Drawer>
      <Drawer
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        disableScrollLock
        sx={{ display: { md: 'none' }, '& .MuiDrawer-paper': { width: sidebarWidth } }}
      >
        {sidebar}
      </Drawer>

      <Box sx={{ ml: { md: `${sidebarWidth}px` }, minWidth: 0 }}>
        <Stack
          component='header'
          direction='row'
          sx={{
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            height: 72,
            px: { xs: 2, lg: 4 },
            borderBottom: '1px solid',
            borderColor: 'divider',
            bgcolor: 'background.paper',
            position: 'sticky',
            top: 0,
            zIndex: (theme) => theme.zIndex.appBar,
          }}
        >
          <Stack direction='row' sx={{ alignItems: 'center', gap: 1.2, minWidth: 0 }}>
            <IconButton
              aria-label={t('打开导航')}
              onClick={() => setMobileOpen(true)}
              sx={{ display: { md: 'none' } }}
            >
              <MenuRounded />
            </IconButton>
            <Typography variant='body2' sx={{ color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}>
              {t('控制台')}
            </Typography>
            <Typography sx={{ color: 'text.disabled', display: { xs: 'none', sm: 'block' } }}>/</Typography>
            <Typography variant='body2' sx={{ fontWeight: 550 }} noWrap>
              {t(current?.label ?? '控制台')}
            </Typography>
          </Stack>

          <Stack direction='row' sx={{ alignItems: 'center', gap: { xs: 0.3, sm: 0.8 } }}>
            <Button
              color='inherit'
              startIcon={<SearchRounded sx={{ fontSize: 18 }} />}
              onClick={() => setSearchOpen(true)}
              sx={{ color: 'text.secondary', display: { xs: 'none', lg: 'inline-flex' }, fontWeight: 400, mr: 0.5 }}
            >
              {t('搜索…')}
              <Box
                component='kbd'
                sx={{ ml: 2.5, fontSize: 10, border: '1px solid', borderColor: 'divider', borderRadius: 1, px: 0.6 }}
              >
                ⌘ K
              </Box>
            </Button>
            <IconButton aria-label={t('搜索页面')} onClick={() => setSearchOpen(true)} sx={{ display: { lg: 'none' } }}>
              <SearchRounded fontSize='small' />
            </IconButton>
            <LanguageToggle />
            <ModeToggle />
            <Divider orientation='vertical' flexItem sx={{ my: 1, mx: 0.5 }} />
            <Button
              color='inherit'
              onClick={(event) => setProfileAnchor(event.currentTarget)}
              sx={{ p: 0.2, minWidth: 0, gap: 1.1 }}
              aria-label={t('打开账号菜单')}
            >
              <UserAvatar avatar={avatar} alt={name} sx={{ width: 33, height: 33 }} />
              <Box sx={{ textAlign: 'left', display: { xs: 'none', xl: 'block' } }}>
                <Typography variant='subtitle2' sx={{ fontSize: 11.5 }} noWrap>
                  {name}
                </Typography>
                <Typography variant='caption' sx={{ color: 'text.secondary', fontSize: 10 }} noWrap>
                  {user?.username ?? t('未登录')}
                </Typography>
              </Box>
              <KeyboardArrowDownRounded sx={{ fontSize: 16, color: 'text.secondary' }} />
            </Button>
          </Stack>
        </Stack>

        <Box
          component='main'
          id='main-content'
          tabIndex={-1}
          sx={{
            px: { xs: 2, sm: 3, lg: 4 },
            py: { xs: 3, lg: 4 },
            maxWidth: 1680,
            mx: 'auto',
            outline: 'none',
          }}
        >
          <Outlet />
        </Box>

        <Stack
          component='footer'
          direction='row'
          sx={{ justifyContent: 'space-between', gap: 2, px: { xs: 2, lg: 4 }, py: 2.5 }}
        >
          <Typography variant='caption' sx={{ color: 'text.secondary' }}>
            {t('隐私政策 · 服务条款')}
          </Typography>
          <Typography variant='caption' sx={{ color: 'text.secondary' }}>
            © {currentYear} {t('这是标题')}
          </Typography>
        </Stack>
      </Box>

      <PageSearch open={searchOpen} onClose={() => setSearchOpen(false)} navItems={navItems} />
      <Menu
        anchorEl={organizationAnchor}
        open={Boolean(organizationAnchor)}
        onClose={() => setOrganizationAnchor(null)}
        slotProps={{ paper: { sx: { width: 288, maxHeight: 420 } } }}
      >
        <Stack
          direction='row'
          sx={{ alignItems: 'flex-start', justifyContent: 'space-between', gap: 1, px: 2, pt: 0.5, pb: 1 }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant='overline' sx={{ color: 'text.secondary' }}>
              {t('切换组织')}
            </Typography>
            <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block' }}>
              {t('全局域角色在所有组织生效；组织角色仅在所属组织生效')}
            </Typography>
          </Box>
          <Tooltip title={t('刷新组织列表')}>
            <span>
              <IconButton
                size='small'
                aria-label={t('刷新组织列表')}
                onClick={() => void handleRefreshOrganizations()}
                disabled={refreshingOrganizations}
                sx={{ mt: -0.3, mr: -0.6, flexShrink: 0 }}
              >
                {refreshingOrganizations ? (
                  <CircularProgress size={15} color='inherit' />
                ) : (
                  <RefreshRounded sx={{ fontSize: 18 }} />
                )}
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
        {organizations.length === 0 ? (
          <MenuItem disabled>{t('没有可切换的组织')}</MenuItem>
        ) : (
          organizations.map((organization) => (
            <MenuItem
              key={organization.id}
              selected={organization.id === currentOrganization?.id}
              disabled={switchingOrganizationId !== null || refreshingOrganizations}
              onClick={() => void handleSwitchOrganization(organization.id)}
            >
              <ListItemIcon sx={{ minWidth: 36 }}>
                <OrganizationAvatar
                  variant='rounded'
                  logo={organization.logo ?? null}
                  alt={organizationLabel(organization, t('组织'))}
                  sx={{ width: 26, height: 26, bgcolor: 'action.selected' }}
                  fallback={
                    isGlobalOrganization(organization) ? <PublicRounded sx={{ width: '55%', height: '55%' }} /> : undefined
                  }
                />
              </ListItemIcon>
              <ListItemText
                primary={organizationLabel(organization, t('组织'))}
                secondary={isGlobalOrganization(organization) ? t('系统组织') : organization.code}
                slotProps={{
                  primary: { sx: { fontSize: 13, fontWeight: 550 } },
                  secondary: { sx: { fontSize: 11 } },
                }}
              />
              {organization.id === currentOrganization?.id && (
                <CheckRounded fontSize='small' color='primary' />
              )}
            </MenuItem>
          ))
        )}
        {((hasOrganizationInfoRoute && currentOrganization !== null) ||
          (hasOrganizationsRoute && can(user, PERMISSIONS.organizationQuery))) && (
          <>
            <Divider />
            {hasOrganizationInfoRoute && currentOrganization !== null && (
              <MenuItem
                component={Link}
                to='/organization'
                onClick={() => setOrganizationAnchor(null)}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <BusinessOutlined fontSize='small' />
                </ListItemIcon>
                {t('组织信息')}
              </MenuItem>
            )}
            {hasOrganizationsRoute && can(user, PERMISSIONS.organizationQuery) && (
              <MenuItem
                component={Link}
                to='/organizations'
                onClick={() => setOrganizationAnchor(null)}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>
                  <TuneRounded fontSize='small' />
                </ListItemIcon>
                {t('组织管理')}
              </MenuItem>
            )}
          </>
        )}
      </Menu>
      <Menu anchorEl={profileAnchor} open={Boolean(profileAnchor)} onClose={() => setProfileAnchor(null)}>
        {hasProfileRoute && (
          <MenuItem component={Link} to='/profile' onClick={() => setProfileAnchor(null)}>
            {t('个人资料')}
          </MenuItem>
        )}
        {hasAppearanceRoute && (
          <MenuItem component={Link} to='/appearance' onClick={() => setProfileAnchor(null)}>
            {t('外观')}
          </MenuItem>
        )}
        {(hasProfileRoute || hasAppearanceRoute) && <Divider />}
        <MenuItem
          onClick={() => {
            setProfileAnchor(null);
            setLogoutOpen(true);
          }}
        >
          <LogoutRounded fontSize='small' sx={{ mr: 1.2 }} />
          {t('退出登录')}
        </MenuItem>
      </Menu>

      <ConfirmDialog
        open={logoutOpen}
        title={t('退出登录？')}
        description={t('将退出当前浏览器的 BMS 和单点登录会话。已登录的第三方应用需要分别退出。')}
        confirmLabel={t('退出登录')}
        confirmColor='error'
        loading={loggingOut}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
      />
    </Box>
  );
}
