import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import { PageLoading } from '../../app/page-loading';
import { useAuth } from '../../auth/auth-context';
import { Logo } from '../../components/logo';
import { apiFetch } from '../../lib/api';

interface LogoutInteraction {
  redirectTo: string | null;
  clientName: string | null;
}

export default function LogoutPage() {
  const { status, user } = useAuth();
  const [params] = useSearchParams();
  const challenges = params.getAll('logout_challenge');
  if (status === 'loading') return <PageLoading />;
  if (challenges.length !== 1 || !challenges[0].trim() || challenges[0].length > 16384) return <Failure />;
  return (
    <LogoutConfirmation key={JSON.stringify([challenges[0], user?.id])}
      challenge={challenges[0]} username={user?.username} />
  );
}

function Failure() {
  return (
    <Stack sx={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', gap: 3, p: 3 }}>
      <Logo />
      <Alert severity='error'>无法完成登出。请检查当前账号或从原应用重新发起登出。</Alert>
      <Button component={Link} to='/'>返回平台</Button>
    </Stack>
  );
}

function LogoutConfirmation({ challenge, username }: {
  challenge: string;
  username?: string;
}) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [view, setView] = useState<LogoutInteraction | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<Promise<LogoutInteraction> | null>(null);
  const path = username ? '/me/oidc/logout' : '/auth/oidc/logout';

  useEffect(() => {
    let active = true;
    // A logout challenge must not be queried twice when StrictMode replays an effect.
    pending.current ??= apiFetch<LogoutInteraction>(path, { method: 'POST', body: { challenge } }, Boolean(username));
    void pending.current.then((result) => {
      if (active) setView(result);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [challenge, path, username]);

  async function decide(allow: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await apiFetch<LogoutInteraction>(
        path,
        { method: 'POST', body: { challenge, allow } },
        Boolean(username),
      );
      if (allow) {
        if (!result.redirectTo) {
          setFailed(true);
          return;
        }
        if (username) await logout();
        window.location.replace(result.redirectTo);
      } else {
        void navigate('/', { replace: true });
      }
    } catch {
      setFailed(true);
    }
  }

  if (failed) return <Failure />;
  if (!view) return <PageLoading label='正在确认登出请求…' />;
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 3 }}>
      <Paper variant='outlined' sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 5 } }}>
        <Stack sx={{ gap: 3 }}>
          <Logo />
          <Box>
            <Typography variant='h1'>确认退出登录？</Typography>
            {username && <Typography sx={{ mt: 1, color: 'text.secondary' }}>当前账号 · {username}</Typography>}
          </Box>
          <Typography>
            {view.clientName
              ? `「${view.clientName}」请求退出单点登录会话。确认后将结束当前浏览器的单点登录状态${username ? '并退出 BMS 平台账号' : ''}。`
              : username
                ? '确认后将退出当前浏览器的 BMS 平台账号及单点登录会话。'
                : '确认后将结束当前浏览器的单点登录会话。'}
          </Typography>
          <Stack direction='row' sx={{ gap: 2 }}>
            <Button fullWidth disabled={busy} variant='outlined' onClick={() => void decide(false)}>取消</Button>
            <Button fullWidth disabled={busy} variant='contained' color='error' onClick={() => void decide(true)}>确认退出</Button>
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}
