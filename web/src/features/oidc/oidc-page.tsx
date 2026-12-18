import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Alert, Box, Button, Checkbox, FormControlLabel, Paper, Stack, Typography } from '@mui/material';
import { PageLoading } from '../../app/page-loading';
import { useAuth } from '../../auth/auth-context';
import { Logo } from '../../components/logo';
import { PasswordField } from '../../components/password-field';
import { ApiError, apiFetch } from '../../lib/api';

interface Interaction {
  redirectTo: string | null;
  clientName: string | null;
  scopes: string[];
  passwordRequired: boolean;
}

const descriptions: Record<string, string> = {
  openid: '使用你的平台账号标识登录',
  profile: '读取你的用户名',
  email: '读取你填写的电子邮箱地址（如有，未经验证）',
  groups: '读取你的角色与分组信息',
};

export default function OidcPage() {
  const { pathname, search } = useLocation();
  const { status, user } = useAuth();
  const stage = pathname.replace(/\/$/, '') === '/oidc/login' ? 'login' : 'consent';
  const values = new URLSearchParams(search).getAll(stage + '_challenge');
  if (status === 'loading') return <PageLoading />;
  if (values.length !== 1 || !values[0].trim() || values[0].length > 16384) return <Failure />;
  return (
    <InteractionPage key={JSON.stringify([stage, values[0], user?.id])}
      stage={stage} challenge={values[0]} username={user?.username} />
  );
}

function Failure() {
  return (
    <Stack sx={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', gap: 3, p: 3 }}>
      <Logo />
      <Alert severity='error'>无法继续登录。请返回原应用重新发起登录，或联系管理员检查访问权限。</Alert>
      <Button component={Link} to='/'>返回平台</Button>
    </Stack>
  );
}

function InteractionPage({ stage, challenge, username }: {
  stage: 'login' | 'consent';
  challenge: string;
  username?: string;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const { logout } = useAuth();
  const [view, setView] = useState<Interaction | null>(null);
  const [failed, setFailed] = useState(false);
  const [remember, setRemember] = useState(false);
  const [password, setPassword] = useState('');
  const [incorrect, setIncorrect] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef<Promise<Interaction> | null>(null);
  const path = '/me/oidc/' + stage;

  useEffect(() => {
    let active = true;
    // A challenge must not be accepted twice when StrictMode replays an effect.
    pending.current ??= username
      ? apiFetch<Interaction>(path, { method: 'POST', body: { challenge } })
      : apiFetch<Interaction>('/auth/oidc/anonymous', {
          method: 'POST', body: { stage: stage.toUpperCase(), challenge },
        }, false);
    void pending.current.then((result) => {
      if (!active) return;
      if (result.redirectTo) window.location.replace(result.redirectTo);
      else if (!username) {
        void navigate('/login', {
          replace: true,
          state: { from: '/oidc/' + stage + location.search, oidcClient: result.clientName },
        });
      } else setView(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [challenge, location.search, navigate, path, stage, username]);

  async function submit(allow: boolean) {
    if (busy) return;
    setBusy(true);
    setIncorrect(false);
    try {
      const body = stage === 'login' ? { challenge, password } : { challenge, allow, remember };
      const result = await apiFetch<Interaction>(path, { method: 'POST', body });
      if (!result.redirectTo) setFailed(true);
      else window.location.replace(result.redirectTo);
    } catch (error) {
      if (stage === 'login' && error instanceof ApiError && error.status === 403) {
        setIncorrect(true);
        setBusy(false);
      } else setFailed(true);
    }
  }

  if (failed) return <Failure />;
  if (!view) return <PageLoading label='正在确认登录请求…' />;
  const client = view.clientName || '此应用';
  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 3 }}>
      <Paper variant='outlined' sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 5 } }}>
        <Stack component='form' sx={{ gap: 3 }}
          onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(true); }}>
          <Logo />
          <Box>
            <Typography variant='h1'>{view.passwordRequired ? '确认登录身份' : '允许 ' + client + ' 访问？'}</Typography>
            <Typography sx={{ mt: 1, color: 'text.secondary' }}>当前账号 · {username}</Typography>
          </Box>
          {view.passwordRequired ? (
            <>
              <Typography>{client} 要求重新验证身份，请输入当前账号的密码。</Typography>
              <PasswordField label='密码' autoComplete='current-password' required value={password}
                onChange={(event) => setPassword(event.target.value)} error={incorrect}
                helperText={incorrect ? '验证失败，请检查密码。' : undefined} />
              <Button type='submit' variant='contained' disabled={busy}>继续登录</Button>
              <Button type='button' disabled={busy} onClick={() => void logout()}>退出当前账号并切换登录</Button>
            </>
          ) : (
            <>
              <Stack component='ul' sx={{ gap: 2, pl: 2.5, m: 0 }}>
                {view.scopes.map((scope) => (
                  <Box component='li' key={scope}>
                    <Typography>{descriptions[scope] ?? scope}</Typography>
                    <Typography variant='caption' color='text.secondary'>{scope}</Typography>
                  </Box>
                ))}
              </Stack>
              <FormControlLabel control={<Checkbox checked={remember} onChange={(_, checked) => setRemember(checked)} />}
                label='记住本次授权，下次请求相同权限时跳过确认' />
              <Stack direction='row' sx={{ gap: 2 }}>
                <Button fullWidth variant='outlined' type='button' disabled={busy} onClick={() => void submit(false)}>拒绝</Button>
                <Button fullWidth variant='contained' type='submit' disabled={busy}>允许</Button>
              </Stack>
            </>
          )}
        </Stack>
      </Paper>
    </Box>
  );
}
