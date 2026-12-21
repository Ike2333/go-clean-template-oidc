import { useTranslation } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Button, Stack } from '@mui/material';
import { PageLoading } from '../../app/page-loading';
import { useAuth } from '../../auth/auth-context';
import { Logo } from '../../components/logo';
import { apiFetch } from '../../lib/api';
import { SsoLayout } from './sso-login';
import styles from './sso.module.css';

interface LogoutInteraction {
  redirectTo: string | null;
  clientName: string | null;
}

export default function LogoutPage() {
  const { status, user, logout } = useAuth();
  const [params] = useSearchParams();
  const [stage, setStage] = useState<'confirm' | 'redirecting' | 'failed'>('confirm');
  const challenges = params.getAll('logout_challenge');
  if (stage === 'failed' || challenges.length !== 1 || !challenges[0].trim() || challenges[0].length > 16384) return <Failure />;
  if (status === 'loading' || stage === 'redirecting') return <PageLoading />;

  async function finish(redirectTo: string) {
    // Signing out changes the user and would mount a second preview of the consumed challenge.
    setStage('redirecting');
    try {
      if (user) await logout();
      window.location.replace(redirectTo);
    } catch {
      setStage('failed');
    }
  }

  return (
    <LogoutConfirmation key={JSON.stringify([challenges[0], user?.id])}
      challenge={challenges[0]} username={user?.username} onAccepted={finish} />
  );
}

function Failure() {
  const t = useTranslation();
  return (
    <Stack sx={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', gap: 3, p: 3 }}>
      <Logo />
      <Alert severity='error'>{t('无法完成登出。请检查当前账号或从原应用重新发起登出。')}</Alert>
      <Button component={Link} to='/'>{t('返回平台')}</Button>
    </Stack>
  );
}

function LogoutConfirmation({ challenge, username, onAccepted }: {
  challenge: string;
  username?: string;
  onAccepted: (redirectTo: string) => Promise<void>;
}) {
  const t = useTranslation();
  const navigate = useNavigate();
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
        await onAccepted(result.redirectTo);
      } else {
        void navigate('/', { replace: true });
      }
    } catch {
      setFailed(true);
    }
  }

  if (failed) return <Failure />;
  if (!view) return <PageLoading label={t('正在确认登出请求…')} />;
  return (
    <SsoLayout title={t('确认退出登录？')}
      description={username ? <>{t('当前账号 ·')} <bdi>{username}</bdi></> : t('单点登录')}>
      <div className={styles.form}>
        <div>
          {view.clientName && <><bdi>{view.clientName}</bdi> {t('请求结束本次登录。')}</>}
          {username
            ? t('确认后将退出当前浏览器的单点登录会话和平台账号。')
            : t('确认后将结束当前浏览器的单点登录会话。')}
        </div>
        <div className={styles.actions}>
          <button type='button' disabled={busy} onClick={() => void decide(false)}>{t('取消')}</button>
          <button type='button' className={styles.primary} disabled={busy} onClick={() => void decide(true)}>{t('确认退出')}</button>
        </div>
      </div>
    </SsoLayout>
  );
}
