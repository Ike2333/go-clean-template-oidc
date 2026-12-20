import { useState } from 'react';
import type { FormEvent } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from '@mui/material';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import { PasswordField } from '../../components/password-field';
import { ApiError, saveOidcClient } from '../../lib/api';
import type { OidcClient } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { generateClientSecret } from './secret-utils';

function validCallback(value: string) {
  if (value.length > 2048 || /[#*\\\s]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.port === '0') return false;
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
    return url.protocol === 'https:' || (local && url.protocol === 'http:');
  } catch {
    return false;
  }
}

export function ClientDialog({ client, onClose, onSaved }: {
  client: OidcClient | 'new';
  onClose: () => void;
  onSaved: (saved: OidcClient) => void;
}) {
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
      return setError('Client ID 允许字母、数字、下划线、短横线及非首位的点和波浪号，最多 254 个字符。');
    }
    if ((!initial || secret) && (!secret.trim() || secret.length < 6 || new TextEncoder().encode(secret).length > 72)) {
      return setError('Client Secret 需至少 6 个字符，且不超过 72 字节。');
    }
    if (!redirectUris.length) return setError('请填写至少一个登录回调地址。');
    if (new Set(redirectUris).size !== redirectUris.length) return setError('登录回调地址不能重复。');
    if (new Set(postLogoutRedirectUris).size !== postLogoutRedirectUris.length) return setError('退出回调地址不能重复。');
    if (![...redirectUris, ...postLogoutRedirectUris].every(validCallback)) {
      return setError('请填写完整的 HTTPS 地址，不允许通配符、片段和用户信息。本地回环地址可使用 HTTP。');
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
        ? 'Client ID 已存在，请使用其他标识。' : describeApiError(err, '保存失败，请检查接入方配置。'));
      setBusy(false);
    }
  }

  return (
    <Dialog open fullWidth maxWidth='sm' onClose={busy ? undefined : onClose}
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}>
      <DialogTitle>{initial ? '编辑接入方' : '新增接入方'}</DialogTitle>
      <DialogContent dividers>
        <Stack sx={{ gap: 2.5, pt: 1 }}>
          <TextField label='Client ID' required disabled={!!initial} autoComplete='off'
            value={id} onChange={(e) => setId(e.target.value)} />
          <Stack direction='row' sx={{ gap: 1.5, alignItems: 'flex-start' }}>
            <PasswordField fullWidth label='Client Secret' required={!initial} autoComplete='new-password'
              showLabel='显示密钥' hideLabel='隐藏密钥'
              value={secret} onChange={(e) => setSecret(e.target.value)}
              helperText={initial
                ? '留空保留现有密钥。变更后请同步更新第三方应用，保存后支持点击脱敏密钥复制。'
                : '可点击右侧按钮生成高强度随机密钥，新增完成后点击脱敏密钥即可复制完整值。'} />
            <Button type='button' variant='outlined' disabled={busy}
              startIcon={<AutoFixHighRounded fontSize='small' />}
              onClick={() => { setSecret(generateClientSecret()); setError(''); }}
              sx={{ flexShrink: 0, height: 40 }}>
              生成随机密钥
            </Button>
          </Stack>
          <TextField label='登录回调地址' value={login} onChange={(e) => setLogin(e.target.value)}
            required multiline minRows={2} maxRows={6} placeholder='https://app.example.com/callback'
            helperText='每行一个完整地址，与第三方应用的 redirect_uri 精确匹配。' />
          <TextField label='退出回调地址' value={logout} onChange={(e) => setLogout(e.target.value)}
            multiline minRows={1} maxRows={6} placeholder='https://app.example.com/login'
            helperText='可选，每行一个完整地址，与第三方应用的 post_logout_redirect_uri 精确匹配。' />
          {error && <Alert severity='error'>{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button disabled={busy} onClick={onClose}>取消</Button>
        <Button loading={busy} type='submit' variant='contained'>保存</Button>
      </DialogActions>
    </Dialog>
  );
}
