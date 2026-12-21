import { useTranslation, type Message } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Button, Stack } from '@mui/material';
import { PageLoading } from '../../app/page-loading';
import { useAuth } from '../../auth/auth-context';
import { Logo } from '../../components/logo';
import { SsoLayout, SsoLogin } from './sso-login';
import styles from './sso.module.css';
import { ApiError, apiFetch } from '../../lib/api';

interface Interaction {
  redirectTo?: string | null;
  clientName?: string | null;
  scopes: string[];
  passwordRequired: boolean;
}

const descriptions: Record<string, Message> = {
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
  const t = useTranslation();
  return (
    <Stack sx={{ minHeight: '100dvh', justifyContent: 'center', alignItems: 'center', gap: 3, p: 3 }}>
      <Logo />
      <Alert severity='error'>{t('无法继续登录。请返回原应用重新发起登录，或联系管理员检查访问权限。')}</Alert>
      <Button component={Link} to='/'>{t('返回平台')}</Button>
    </Stack>
  );
}

function InteractionPage({ stage, challenge, username }: {
  stage: 'login' | 'consent';
  challenge: string;
  username?: string;
}) {
  const t = useTranslation();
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
      if (result.redirectTo) follow(result.redirectTo);
      else setView(result);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [challenge, path, stage, username]);

  async function submit(allow: boolean) {
    if (busy) return;
    setBusy(true);
    setIncorrect(false);
    try {
      const body = stage === 'login' ? { challenge, password } : { challenge, allow, remember };
      const result = username
        ? await apiFetch<Interaction>(path, { method: 'POST', body })
        : await apiFetch<Interaction>('/auth/oidc/anonymous', {
            method: 'POST', body: { stage: stage.toUpperCase(), challenge, allow: false },
          }, false);
      if (!result.redirectTo) setFailed(true);
      else follow(result.redirectTo);
    } catch (error) {
      if (username && stage === 'login' && error instanceof ApiError && error.status === 403) {
        setPassword('');
        setIncorrect(true);
        setBusy(false);
      } else setFailed(true);
    }
  }

  if (failed) return <Failure />;
  if (!view) return <PageLoading label={t('正在确认登录请求…')} />;
  const client = view.clientName || t('此应用');
  if (!username) {
    return <SsoLogin client={client} loginChallenge={stage === 'login' ? challenge : undefined}
      onCancel={() => submit(false)} />;
  }

  const verify = view.passwordRequired;
  return (
    <SsoLayout title={verify ? t('确认登录身份') : t('允许 {client} 访问？', { client })}
      description={<>{t('当前账号 ·')} <bdi>{username}</bdi></>}>
      <form className={styles.form} aria-busy={busy}
        onSubmit={(event: FormEvent) => { event.preventDefault(); void submit(true); }}>
        {verify ? (
          <>
            <div><bdi>{client}</bdi> {t('要求重新验证身份，请输入当前账号的密码。')}</div>
            <input hidden autoComplete='username' readOnly value={username} />
            <label className={styles.field}>
              <input type='password' autoComplete='current-password' required value={password}
                onChange={(event) => setPassword(event.target.value)} placeholder=' ' />
              <span>{t('密码')}</span>
            </label>
            {incorrect && <div role='alert' className={styles.error}>{t('验证失败，请检查密码。')}</div>}
            <div className={styles.actions}>
              <button type='button' disabled={busy} onClick={() => void logout()}>{t('切换账号')}</button>
              <button type='submit' className={styles.primary} disabled={busy}>{t('继续登录')}</button>
            </div>
          </>
        ) : (
          <>
            <ul className={styles.scopes}>
              {view.scopes.map((scope) => (
                <li key={scope}>
                  <span>{descriptions[scope] ? t(descriptions[scope]) : scope}</span>
                  <small>{scope}</small>
                </li>
              ))}
            </ul>
            <label className={styles.remember}>
              <input type='checkbox' checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              {t('记住本次授权，下次请求相同权限时跳过确认')}
            </label>
            <div className={styles.actions}>
              <button type='button' disabled={busy} onClick={() => void submit(false)}>{t('拒绝')}</button>
              <button type='submit' className={styles.primary} disabled={busy}>{t('允许')}</button>
            </div>
          </>
        )}
      </form>
    </SsoLayout>
  );
}

// The browser only returns to the local public endpoint. Hydra validates the client's callback.
function follow(redirect: string) {
  const url = new URL(redirect);
  if (url.origin !== window.location.origin || url.pathname !== '/oauth2/auth' || url.username || url.password) {
    throw new Error('Invalid authorization redirect');
  }
  window.location.replace(url.href);
}
