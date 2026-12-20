import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import LockOutlined from '@mui/icons-material/LockOutlined';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlined from '@mui/icons-material/VisibilityOffOutlined';
import { useAuth } from '../../auth/auth-context';
import { describeApiError } from '../../lib/error-messages';
import styles from './sso.module.css';

export function SsoLayout({ title, description, children }: {
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby='sso-title'>
        <div className={styles.brand}>
          <img src='/favicon.svg' alt='' width={42} height={42} />平台框架
        </div>
        <div className={styles.intro}>
          <h1 id='sso-title'>{title}</h1>
          <div>{description}</div>
        </div>
        {children}
      </section>
    </main>
  );
}

export function SsoLogin({ client, loginChallenge, onCancel }: {
  client: string;
  loginChallenge?: string;
  onCancel: () => Promise<void>;
}) {
  const { login } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !username.trim() || !password) return;
    setError('');
    setBusy(true);
    try {
      // The session change remounts the interaction with the original, validated challenge.
      await login({ username: username.trim(), password, ...(loginChallenge && { loginChallenge }) });
    } catch (err) {
      setPassword('');
      setError(describeApiError(err, {
        fallback: '登录失败，请稍后重试。', method: 'POST', path: '/v1/auth/login',
      }));
      setBusy(false);
    }
  }

  return (
    <SsoLayout title='登录'
      description={<>使用你的平台账号继续访问 <bdi className={styles.client}>{client}</bdi></>}>
      <form className={styles.form} onSubmit={submit} aria-label='单点登录' aria-busy={busy}>
        <label className={styles.field}>
          <input required name='username' autoComplete='username' autoCapitalize='none' spellCheck={false}
            maxLength={64} value={username} onChange={(event) => setUsername(event.target.value)}
            readOnly={busy} placeholder=' ' />
          <span>用户名</span>
        </label>
        <div className={styles.password}>
          <label className={styles.field}>
            <input required name='password' autoComplete='current-password' type={showPassword ? 'text' : 'password'}
              value={password} onChange={(event) => setPassword(event.target.value)} readOnly={busy}
              aria-describedby={error ? 'sso-error' : undefined} placeholder=' ' />
            <span>密码</span>
          </label>
          <button type='button' onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? '隐藏密码' : '显示密码'} className={styles.reveal}>
            {showPassword ? <VisibilityOffOutlined /> : <VisibilityOutlined />}
          </button>
        </div>
        {error && <div role='alert' id='sso-error' className={styles.error}>{error}</div>}
        <div className={styles.note}>
          <LockOutlined fontSize='inherit' />
          <span>密码仅用于平台验证，第三方应用无法获取。</span>
        </div>
        <div className={styles.actions}>
          <button type='button' disabled={busy} onClick={() => { setBusy(true); void onCancel(); }}>取消</button>
          <button type='submit' className={styles.primary} disabled={busy || !username.trim() || !password}>
            {busy ? '正在处理…' : '登录并继续'}
          </button>
        </div>
      </form>
    </SsoLayout>
  );
}
