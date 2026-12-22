import { useTranslation, type Message } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Alert, Box, Button, Card, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '../../auth/auth-context';
import { DisplayControls } from '../../components/display-controls';
import { Logo } from '../../components/logo';
import { ApiError } from '../../lib/api';
import { canCheckUsername, usernameAvailabilityMessage, useUsernameAvailability } from '../../hooks/use-username-availability';

const expiredMessage = '设置用户名的时间已过，请返回登录页重新授权。';

function failure(error: unknown): Message {
  if (error instanceof ApiError && error.status === 403) return '本地账号已停用，请联系管理员。';
  return '第三方登录未完成，授权可能已失效。请返回登录页重试。';
}

export default function ProviderCallback() {
  const t = useTranslation();
  const { providerId = '' } = useParams();
  const { login, status } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [query] = useState(() => new URLSearchParams(location.search));
  const state = query.get('state') ?? '';
  const code = query.get('code');
  const started = useRef(false);
  const destination = useRef('/');
  const [deadline, setDeadline] = useState<number | null>(null);
  const [username, setUsername] = useState('');
  const [error, setError] = useState<Message | ''>('');
  const [fieldError, setFieldError] = useState<Message | ''>('');
  const [pending, setPending] = useState(false);
  const check = useUsernameAvailability();
  const hint = usernameAvailabilityMessage(check.status, check.checkedUsername, username);

  useEffect(() => {
    // Wait for refresh bootstrap, then exchange the single-use code only once under StrictMode.
    if (started.current || status === 'loading') return;
    started.current = true;
    const key = `oidc.return.${state}`;
    const from = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    if (from?.startsWith('/') && !from.startsWith('//') && !from.includes('\\')) destination.current = from;
    void navigate(location.pathname, { replace: true });
    async function exchange() {
      if (!state || !code || query.has('error')) {
        setError('授权已取消或缺少登录信息，请返回登录页重试。');
        return;
      }
      try {
        const step = await login({ providerId, state, code });
        if (!step) {
          void navigate(destination.current, { replace: true });
        } else if (step.expiresIn > 0) {
          setDeadline(Date.now() + step.expiresIn * 1000);
        } else {
          setError(expiredMessage);
        }
      } catch (err) {
        setError(failure(err));
      }
    }
    void exchange();
  }, [code, location.pathname, login, navigate, providerId, query, state, status]);

  useEffect(() => {
    if (deadline === null) return;
    const expire = () => setError(expiredMessage);
    const checkDeadline = () => {
      if (Date.now() >= deadline) expire();
    };
    const timer = window.setTimeout(expire, Math.max(0, deadline - Date.now()));
    document.addEventListener('visibilitychange', checkDeadline);
    window.addEventListener('pageshow', checkDeadline);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', checkDeadline);
      window.removeEventListener('pageshow', checkDeadline);
    };
  }, [deadline]);

  async function submit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || deadline === null) return;
    if (Date.now() >= deadline) return setError(expiredMessage);
    if (!canCheckUsername(username) || /\s/.test(username)) {
      setFieldError('请输入 1 至 64 个字符，不能包含空白字符。');
      return;
    }
    setPending(true);
    try {
      if ((await check.check(username))?.available === false) return;
      if (Date.now() >= deadline) return setError(expiredMessage);
      await login({ providerId, state, username });
      void navigate(destination.current, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) setFieldError('用户名已被占用，请换一个。');
      else setError(failure(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>
      <Card sx={{ width: '100%', maxWidth: 460, p: { xs: 3, sm: 5 } }}>
        <Stack sx={{ gap: 3 }}>
          <Stack direction='row' sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <Logo />
            <DisplayControls />
          </Stack>
          {error ? <Alert severity='error'>{t(error)}</Alert> : deadline !== null ? (
            <Stack component='form' onSubmit={submit} noValidate sx={{ gap: 2.5 }}>
              <Typography variant='h2'>{t('设置用户名')}</Typography>
              <Typography variant='body2' color='text.secondary'>
                {t('第三方身份已验证。请为本平台选择一个未被使用的用户名。确认后才会创建账号，初始权限与普通注册相同。')}
              </Typography>
              <TextField required label={t('用户名')} autoComplete='username' value={username}
                disabled={pending} error={Boolean(fieldError) || hint?.tone === 'error'}
                helperText={fieldError ? t(fieldError) : hint?.text || t('最多 64 个字符，不能包含空白字符。')}
                onChange={(event) => { setUsername(event.target.value); setFieldError(''); check.reset(); }}
                onBlur={() => { if (canCheckUsername(username)) void check.check(username); }} />
              <Button type='submit' variant='contained' size='large' loading={pending}>{t('创建账号并登录')}</Button>
            </Stack>
          ) : (
            <Stack sx={{ gap: 2 }}>
              <Typography variant='h3'>{t('正在验证第三方身份…')}</Typography>
              <LinearProgress />
            </Stack>
          )}
          {(deadline !== null || error) && <Button component={Link} to='/login' replace disabled={pending}>{t('返回登录页')}</Button>}
        </Stack>
      </Card>
    </Box>
  );
}
