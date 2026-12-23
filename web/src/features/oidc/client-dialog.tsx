import { useTranslation } from '../../i18n';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import { PasswordField } from '../../components/password-field';
import { ApiError, saveOidcClient } from '../../lib/api';
import type { OidcClient } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { generateClientSecret } from './secret-utils';

function validCallback(value: string, devMode: boolean) {
  if (value.length > 2048 || /[#*\\\s]/.test(value)) return false;
  const authority = /^https?:\/\/([^/?]+)/i.exec(value)?.[1];
  if (!authority || authority.includes('@') || authority.endsWith(':')) return false;
  try {
    const url = new URL(value);
    if (url.port === '0') return false;
    if (url.protocol === 'https:' || devMode) return true;
    // Hydra checks the literal localhost suffix. URL normalizes IPv6 addresses.
    const host = authority.replace(/:\d+$/, '');
    return host === 'localhost' || host.endsWith('.localhost') ||
      (host === url.hostname && /^127\.\d+\.\d+\.\d+$/.test(host)) ||
      url.hostname === '[::1]' || /^\[::ffff:7f[\da-f]{2}:[\da-f]{1,4}\]$/.test(url.hostname);
  } catch {
    return false;
  }
}

export function ClientDialog({ client, devMode = false, onClose, onSaved }: {
  client: OidcClient | 'new';
  devMode?: boolean;
  onClose: () => void;
  onSaved: (saved: OidcClient) => void;
}) {
  const t = useTranslation();
  const initial = client === 'new' ? null : client;
  const [id, setId] = useState(initial?.clientId ?? '');
  const [secret, setSecret] = useState('');
  const [login, setLogin] = useState(initial?.redirectUris.join('\n') ?? '');
  const [logout, setLogout] = useState(initial?.postLogoutRedirectUris?.join('\n') ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const redirectUris = login.split('\n').map((line) => line.trim()).filter(Boolean);
    const postLogoutRedirectUris = logout.split('\n').map((line) => line.trim()).filter(Boolean);
    if (!/^[a-zA-Z0-9_-][a-zA-Z0-9._~-]{0,253}$/.test(id.trim())) {
      return setError(t('Client ID 允许字母、数字、下划线、短横线及非首位的点和波浪号，最多 254 个字符。'));
    }
    if ((!initial || secret) && (!secret.trim() || secret.length < 6 || new TextEncoder().encode(secret).length > 72)) {
      return setError(t('Client Secret 需至少 6 个字符，且不超过 72 字节。'));
    }
    if (!redirectUris.length) return setError(t('请填写至少一个登录回调地址。'));
    if (new Set(redirectUris).size !== redirectUris.length) return setError(t('登录回调地址不能重复。'));
    if (new Set(postLogoutRedirectUris).size !== postLogoutRedirectUris.length) return setError(t('退出回调地址不能重复。'));
    if (![...redirectUris, ...postLogoutRedirectUris].every((uri) => validCallback(uri, devMode))) {
      return setError(devMode
        ? t('请填写完整的 HTTP 或 HTTPS 地址，不允许通配符、片段和用户信息。')
        : t('请填写完整的 HTTPS 地址，不允许通配符、片段和用户信息。仅 localhost、其子域和回环 IP 可使用 HTTP。'));
    }
    setBusy(true);
    setError('');
    try {
      const saved = await saveOidcClient({
        clientId: id.trim(),
        ...(secret && { clientSecret: secret }),
        redirectUris,
        ...((postLogoutRedirectUris.length || initial?.postLogoutRedirectUris) && { postLogoutRedirectUris }),
      }, !initial);
      onSaved(saved);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? t('Client ID 已存在，请使用其他标识。') : describeApiError(err, t('保存失败，请检查接入方配置。')));
      setBusy(false);
    }
  }

  return (
    <Dialog open fullWidth maxWidth='sm' onClose={busy ? undefined : onClose}
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}>
      <DialogTitle>{initial ? t('编辑接入方') : t('新增接入方')}</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2.5, pt: 1 }}>
          {devMode && <Alert severity='warning'>
            {t('Hydra 开发模式已开启。HTTP 回调可能暴露授权码，仅限隔离测试环境使用。')}
          </Alert>}
          <TextField label='Client ID' required disabled={!!initial} autoComplete='off'
            value={id} onChange={(e) => setId(e.target.value)} />
          <Stack direction='row' sx={{ gap: 1.5, alignItems: 'flex-start' }}>
            <PasswordField fullWidth label='Client Secret' required={!initial} autoComplete='new-password'
              showLabel={t('显示密钥')} hideLabel={t('隐藏密钥')}
              value={secret} onChange={(e) => setSecret(e.target.value)}
              helperText={initial
                ? t('留空保留现有密钥。变更后请同步更新第三方应用，保存后支持点击脱敏密钥复制。')
                : t('可点击右侧按钮生成高强度随机密钥，新增完成后点击脱敏密钥即可复制完整值。')} />
            <Button type='button' variant='outlined' disabled={busy}
              startIcon={<AutoFixHighRounded fontSize='small' />}
              onClick={() => { setSecret(generateClientSecret()); setError(''); }}
              sx={{ flexShrink: 0, height: 40 }}>
              {t('生成随机密钥')}
            </Button>
          </Stack>
          <TextField label={t('登录回调地址')} value={login} onChange={(e) => setLogin(e.target.value)}
            required multiline minRows={2} maxRows={6} placeholder='https://app.example.com/callback'
            helperText={t('每行一个完整地址，与第三方应用的 redirect_uri 精确匹配。')} />
          <TextField label={t('退出回调地址')} value={logout} onChange={(e) => setLogout(e.target.value)}
            multiline minRows={1} maxRows={6} placeholder='https://app.example.com/login'
            helperText={t('可选，每行一个完整地址，与第三方应用的 post_logout_redirect_uri 精确匹配。')} />
          {error && <Alert severity='error'>{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>{t('取消')}</Button>
        <Button loading={busy} type='submit' variant='contained'>{t('保存')}</Button>
      </DialogActions>
    </Dialog>
  );
}
