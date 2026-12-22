import { translate as tr, useTranslation } from '../../i18n';
import { ProviderButtons } from './provider-buttons';
import { passwordError } from '../../lib/password';
import type {SyntheticEvent} from 'react';
import {useState} from 'react';
import {Link, Navigate, useLocation, useNavigate} from 'react-router-dom';
import {Alert, Box, Button, Divider, Link as MuiLink, Stack, TextField, Typography,} from '@mui/material';
import AutoAwesomeOutlined from '@mui/icons-material/AutoAwesomeOutlined';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import LoginRounded from '@mui/icons-material/LoginRounded';
import PersonAddAltRounded from '@mui/icons-material/PersonAddAltRounded';
import {Logo} from '../../components/logo';
import { DisplayControls } from '../../components/display-controls';
import {PasswordField} from '../../components/password-field';
import {ActionButton} from '../../components/action-button';
import {useSubmitGuard} from '../../hooks/use-action-cooldown';
import {
    canCheckUsername,
    usernameAvailabilityMessage,
    useUsernameAvailability,
} from '../../hooks/use-username-availability';
import {register as registerRequest} from '../../lib/api';
import {describeApiError} from '../../lib/error-messages';
import {useAuth} from '../../auth/auth-context';

type AuthMode = 'login' | 'register';

interface AuthLocationState {
  from?: string;
  username?: string;
  notice?: string;
}

interface FieldErrors {
  username?: string;
  password?: string;
  confirmPassword?: string;
}

const currentYear = new Date().getFullYear();

function loginError(error: unknown): string {
  return describeApiError(error, {
    fallback: tr('登录失败，请稍后重试。'),
    method: 'POST',
    path: '/v1/auth/login',
  });
}

function registerError(error: unknown): string {
  return describeApiError(error, {
    fallback: tr('注册失败，请稍后重试。'),
    method: 'POST',
    path: '/v1/auth/register',
  });
}

function safeRedirect(from: string | undefined): string {
  if (!from || !from.startsWith('/') || from.startsWith('//') || from.includes('\\')) return '/';
  return from;
}

export default function AuthPage({ mode }: { mode: AuthMode }) {
  const t = useTranslation();
  const { status, login } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const state = (location.state ?? null) as AuthLocationState | null;
  const returnState = { from: state?.from };

  const [username, setUsername] = useState(state?.username ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);
  const allowSubmit = useSubmitGuard();
  const usernameCheck = useUsernameAvailability();

  if (status === 'authenticated') {
    return <Navigate to={safeRedirect(state?.from)} replace />;
  }

  const isRegister = mode === 'register';
  const usernameHint = isRegister
    ? usernameAvailabilityMessage(usernameCheck.status, usernameCheck.checkedUsername, username)
    : null;

  const fieldErrors = submitted ? validate() : {};
  const error = failure && (isRegister ? registerError(failure.cause) : loginError(failure.cause));

  function validate(): FieldErrors {
    const next: FieldErrors = {};
    if (!username.trim()) next.username = t('请输入用户名。');
    else if (/\s/.test(username)) next.username = t('用户名不能包含空白字符。');
    else if (username.length > 64) next.username = t('用户名最多 64 个字符。');
    else if (
      isRegister &&
      usernameCheck.status === 'taken' &&
      usernameCheck.checkedUsername === username.trim()
    ) {
      next.username = t('用户名已被占用，请换一个。');
    }

    if (!isRegister) {
      if (!password) next.password = t('请输入密码。');
    } else {
      const message = passwordError(password, t('密码'));
      if (message) next.password = message;
      if (confirmPassword !== password) next.confirmPassword = t('两次输入的密码不一致。');
    }

    return next;
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setFailure(null);
    setSubmitted(true);
    if (Object.keys(validate()).length > 0) return;
    // 表单回车与按钮点击都会经过这里; 校验通过后再消耗 1s 防抖窗口.
    if (!allowSubmit()) return;

    setLoading(true);
    try {
      if (isRegister) {
        // 失焦时已经检查过一次; 提交前再确认一次, 仍失败时交给后端唯一约束兜底.
        const availability = await usernameCheck.check(username);
        if (availability && !availability.available) return;
        await registerRequest({ username: username.trim(), password });
        setRegistered(true);
      } else {
        const from = safeRedirect(state?.from);
        await login({ username: username.trim(), password });
        navigate(from, { replace: true });
      }
    } catch (submitError) {
      setFailure({ cause: submitError });
    } finally {
      setLoading(false);
    }
  }

  return (
    <Box sx={{ position: 'relative', minHeight: '100dvh', display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
      <Box sx={{ position: 'absolute', top: { xs: 18, md: 24 }, right: { xs: 18, md: 24 }, zIndex: 2, color: { xs: 'primary.contrastText', md: 'text.secondary' } }}>
        <DisplayControls />
      </Box>
      <Stack
        sx={{
          bgcolor: 'primary.main',
          color: 'primary.contrastText',
          p: { xs: 3, md: 6 },
          position: 'relative',
          overflow: 'hidden',
          minHeight: { md: '100dvh' },
        }}
      >
        <Logo light />
        <Box sx={{ my: 'auto', py: { xs: 5, md: 12 }, position: 'relative', zIndex: 1, maxWidth: 480 }}>
          <Typography variant='overline' sx={{ opacity: 0.9 }}>
            {t('示例小标题')}
          </Typography>
          <Typography
            sx={{
              fontSize: { xs: 32, md: 50 },
              fontWeight: 600,
              lineHeight: 1.18,
              letterSpacing: { xs: '-1.2px', md: '-1.8px' },
              mt: 2,
              textWrap: 'balance',
            }}
          >
            {t('这是示例文字，')}
            <br />
            {t('也是占位文字。')}
          </Typography>
          <Typography sx={{ mt: 3, maxWidth: 380, opacity: 0.92, lineHeight: 1.9 }}>
            {t('这里是一段占位文字，这里是另一段占位文字。示例文字从这里开始，分成几行，在这里结束。')}
          </Typography>
          <Box sx={{ display: { xs: 'none', md: 'flex' }, flexWrap: 'wrap', gap: 1.2, mt: 5 }}>
            {[t('示例一'), t('示例二'), t('示例三')].map((label) => (
              <Box
                key={label}
                sx={{
                  px: 1.5,
                  py: 0.7,
                  border: '1px solid',
                  borderColor: 'currentColor',
                  borderRadius: 6,
                  opacity: 0.9,
                  fontSize: 11,
                }}
              >
                {label}
              </Box>
            ))}
          </Box>
        </Box>
        <Typography variant='caption' sx={{ opacity: 0.75, display: { xs: 'none', md: 'block' } }}>
          © {currentYear} {t('这是标题')}
        </Typography>
        <Box
          aria-hidden='true'
          sx={{
            position: 'absolute',
            width: 470,
            height: 470,
            border: '1px solid',
            borderColor: 'currentColor',
            opacity: 0.12,
            borderRadius: '50%',
            right: -240,
            top: '32%',
            '&::after': {
              content: '""',
              position: 'absolute',
              inset: 42,
              border: '1px solid',
              borderColor: 'currentColor',
              borderRadius: '50%',
            },
          }}
        />
      </Stack>

      <Stack
        sx={{ justifyContent: 'center', alignItems: 'center', p: { xs: 3, md: 6 }, pt: { md: 9 }, bgcolor: 'background.paper' }}
      >
        <Box sx={{ width: '100%', maxWidth: 390 }}>
          <Typography variant='h1' sx={{ textWrap: 'balance' }}>
            {registered ? t('账号已创建。') : isRegister ? t('创建你的账号。') : t('欢迎回来。')}
          </Typography>
          <Typography sx={{ color: 'text.secondary', mt: 1, mb: 3 }}>
            {registered
              ? t('现在可以直接登录并访问仪表盘与个人资料。管理功能需要管理员分配角色。')
              : isRegister
                ? t('注册后即可登录使用仪表盘与个人资料。管理功能需要管理员分配角色。')
                : t('请输入用户名和密码。')}
          </Typography>

          {registered ? (
            <Stack sx={{ gap: 2.5 }}>
              <Alert severity='success' icon={<CheckCircleRounded fontSize='inherit' />}>
                {t('账号「{username}」注册成功。现在可以登录使用仪表盘与个人资料，管理功能在分配角色后开放。', { username: username.trim() })}
              </Alert>
              <Button
                variant='contained'
                size='large'
                endIcon={<ArrowForwardRounded />}
                onClick={() => navigate('/login', { replace: true, state: { username: username.trim(), ...returnState } })}
              >
                {t('前往登录')}
              </Button>
            </Stack>
          ) : (
            <>
              {state?.notice && (
                <Alert severity='success' sx={{ mb: 2.5 }}>
                  {state.notice}
                </Alert>
              )}
              {error && (
                <Alert severity='error' sx={{ mb: 2.5 }} role='alert'>
                  {error}
                </Alert>
              )}
              <Stack component='form' onSubmit={handleSubmit} noValidate sx={{ gap: 2.2 }}>
                <TextField
                  label={t('用户名')}
                  name='username'
                  value={username}
                  onChange={(event) => {
                    setUsername(event.target.value);
                    if (usernameCheck.status !== 'idle' || usernameCheck.checkedUsername !== null) {
                      usernameCheck.reset();
                    }
                  }}
                  onBlur={() => {
                    if (isRegister && canCheckUsername(username)) {
                      void usernameCheck.check(username);
                    }
                  }}
                  autoComplete='username'
                  autoFocus
                  required
                  spellCheck={false}
                  error={Boolean(fieldErrors.username) || usernameHint?.tone === 'error'}
                  helperText={
                    fieldErrors.username ??
                    usernameHint?.text ??
                    (isRegister ? t('不能包含空白字符；失焦后自动检查是否可用。') : undefined)
                  }
                  slotProps={{
                    htmlInput: { maxLength: 64 },
                    formHelperText: {
                      'aria-live': 'polite',
                      sx: usernameHint?.tone === 'success' ? { color: 'success.main' } : undefined,
                    },
                  }}
                />
                <PasswordField
                  label={t('密码')}
                  name='password'
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                  error={Boolean(fieldErrors.password)}
                  helperText={fieldErrors.password ?? (isRegister ? t('至少 8 个字符，最多 72 个 UTF-8 字节。') : undefined)}
                />
                {isRegister && (
                  <PasswordField
                    label={t('确认密码')}
                    name='confirmPassword'
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    autoComplete='new-password'
                    required
                    error={Boolean(fieldErrors.confirmPassword)}
                    helperText={fieldErrors.confirmPassword}
                  />
                )}
                {isRegister && (
                  <Alert severity='info' icon={<AutoAwesomeOutlined fontSize='inherit' />}>
                    {t('新注册账号默认不属于任何组织、也没有角色，只能访问仪表盘与个人资料； 管理功能需要管理员分配角色。')}
                  </Alert>
                )}
                <ActionButton
                  variant='contained'
                  type='submit'
                  size='large'
                  icon={isRegister ? <PersonAddAltRounded /> : <LoginRounded />}
                  loading={loading}
                  loadingLabel={isRegister ? t('正在创建…') : t('正在登录…')}
                >
                  {isRegister ? t('创建账号') : t('登录控制台')}
                </ActionButton>
              </Stack>
            </>
          )}

          {!isRegister && <ProviderButtons from={safeRedirect(state?.from)} />}
          {!registered && (
            <>
              <Divider sx={{ my: 3 }} />
              <Typography variant='body2' sx={{ textAlign: 'center', color: 'text.secondary' }}>
                {isRegister ? t('已经有账号了？') : t('还没有账号？')}{' '}
                <MuiLink component={Link} to={isRegister ? '/login' : '/register'} state={returnState} sx={{ fontWeight: 600 }}>
                  {isRegister ? t('去登录') : t('创建一个')}
                </MuiLink>
              </Typography>
            </>
          )}
          {!registered && (
            <>
              <Typography variant='caption' sx={{ display: 'block', textAlign: 'center', color: 'text.secondary', mt: 3 }}>
                {t('忘记密码请联系管理员重置。')}
              </Typography>
            </>
          )}
        </Box>
      </Stack>
    </Box>
  );
}
