import { useTranslation } from '../../i18n';
import { useState } from 'react';
import type { SyntheticEvent } from 'react';
import { Alert, Box, Button, Chip, Divider, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { SectionCard } from '../../components/section-card';
import { ApiError, saveProvider } from '../../lib/api';
import type { OidcProvider } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';

interface Props {
  provider?: OidcProvider;
  editable: boolean;
  onDelete?: () => void;
  onCancel: () => void;
  onSaved: (id: string) => Promise<void>;
}

const columns = { display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: 'repeat(2, minmax(0, 1fr))' } };

function splitList(value: string) {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
}

export function ProviderForm({ provider, editable, onDelete, onCancel, onSaved }: Props) {
  const t = useTranslation();
  const [id, setId] = useState(provider?.providerId ?? '');
  const [displayName, setDisplayName] = useState(provider?.displayName ?? '');
  const [enabled, setEnabled] = useState(provider?.enabled ?? true);
  const [url, setUrl] = useState(provider?.configurationUrl ?? '');
  const [clientId, setClientId] = useState(provider?.clientId ?? '');
  const [secret, setSecret] = useState('');
  const [scopes, setScopes] = useState(provider?.scopes.join(', ') ?? 'openid, profile');
  const [audiences, setAudiences] = useState(provider?.otherAudiences.join(', ') ?? '');
  const [dynamic, setDynamic] = useState(provider?.dynamicRedirect ?? true);
  const [redirect, setRedirect] = useState(provider?.redirectUri ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const callback = `${window.location.origin}/oidc/callback/${id || '{providerId}'}`;
  const requireSecret = !provider || url.trim() !== provider.configurationUrl || clientId.trim() !== provider.clientId;
  const disabled = !editable || saving;

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return setError(t('请检查提供方 ID，只允许英文字母、数字、下划线和连字符。'));
    if (!displayName.trim() || !clientId.trim()) return setError(t('显示名称和 Client ID 不能为空。'));
    if (!/^https:\/\//.test(url.trim()) || !url.trim().endsWith('/.well-known/openid-configuration')) {
      return setError(t('请输入 HTTPS 的 OpenID Connect 配置地址。'));
    }
    if (!splitList(scopes).includes('openid')) return setError(t('Scopes 必须包含 openid。'));
    if (requireSecret && !secret.trim()) return setError(t('新增或变更客户端时，请填写 Client Secret。'));
    if (!dynamic && redirect.trim() !== callback) return setError(t('回调地址必须为 {callback}。', { callback }));
    setSaving(true);
    setError('');
    try {
      await saveProvider({
        providerId: id, displayName: displayName.trim(), enabled, configurationUrl: url.trim(),
        clientId: clientId.trim(), scopes: splitList(scopes), otherAudiences: splitList(audiences),
        dynamicRedirect: dynamic, redirectUri: dynamic ? '' : redirect.trim(), revision: provider?.revision,
      }, secret);
      setSecret('');
      await onSaved(id);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409
        ? provider ? t('配置已变更，请刷新后重试。') : t('提供方 ID 已存在，请更换。')
        : describeApiError(err, t('保存失败，请检查配置后重试。')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SectionCard title={provider?.displayName ?? t('新增身份提供方')} sx={{ overflowWrap: 'anywhere' }}
      action={provider?.secretConfigured && <Chip size='small' variant='outlined' label={t('密钥已配置')} />}>
      <Stack component='form' onSubmit={save} sx={{ gap: 2.5 }}>
        <Divider />
        <Typography variant='subtitle2'>{t('基本信息')}</Typography>
        <Box sx={columns}>
          <TextField required label={t('提供方 ID')} value={id} disabled={disabled || Boolean(provider)}
            onChange={(e) => setId(e.target.value)} helperText={t('仅限英文字母、数字、下划线和连字符，保存后不可更改。')} />
          <FormControlLabel sx={{ alignSelf: 'start' }} label={t('启用登录入口')}
            control={<Switch checked={enabled} disabled={disabled} onChange={(e) => setEnabled(e.target.checked)} />} />
          <TextField required label={t('显示名称')} value={displayName} disabled={disabled}
            onChange={(e) => setDisplayName(e.target.value)} helperText={t('此名称将显示在登录页。')} />
        </Box>
        <Divider />
        <Typography variant='subtitle2'>{t('连接配置')}</Typography>
        <Box sx={columns}>
          <TextField required label={t('配置地址')} type='url' value={url} disabled={disabled}
            placeholder='https://id.example.org/.well-known/openid-configuration' onChange={(e) => setUrl(e.target.value)} />
          <TextField required label='Client ID' value={clientId} disabled={disabled} onChange={(e) => setClientId(e.target.value)} />
          <TextField required={requireSecret} label='Client Secret' type='password' autoComplete='new-password'
            value={secret} disabled={disabled} onChange={(e) => setSecret(e.target.value)}
            helperText={requireSecret ? t('请输入第三方应用的客户端密钥。') : t('留空以保留当前密钥。')} />
          <TextField required label='Scopes' value={scopes} disabled={disabled} onChange={(e) => setScopes(e.target.value)}
            helperText={t('使用英文逗号分隔，必须包含 openid。')} />
          <TextField label={t('其他受众（Other Audiences）')} value={audiences} disabled={disabled}
            onChange={(e) => setAudiences(e.target.value)} helperText={t('允许的附加受众 ID，使用英文逗号分隔。')} />
        </Box>
        <Divider />
        <Stack sx={{ gap: 1.5 }}>
          <FormControlLabel label={t('使用动态回调地址')} control={<Switch checked={dynamic} disabled={disabled}
            onChange={(e) => { setDynamic(e.target.checked); if (!redirect) setRedirect(callback); }} />} />
          <TextField label={t('回调地址（Redirect URI）')} required={!dynamic} value={dynamic ? callback : redirect}
            type='url' disabled={disabled} slotProps={{ input: { readOnly: dynamic } }} onChange={(e) => setRedirect(e.target.value)}
            helperText={dynamic ? t('随平台公开地址生成。请在第三方应用中登记此地址。') : t('固定地址必须与平台回调一致：{callback}', { callback })} />
        </Stack>
        {error && <Alert severity='error'>{error}</Alert>}
        <Stack direction='row' sx={{ justifyContent: 'flex-end', gap: 1.5, flexWrap: 'wrap' }}>
          {onDelete && <Button color='error' startIcon={<DeleteOutlineRounded />} onClick={onDelete} disabled={saving}>{t('删除')}</Button>}
          {!provider && <Button disabled={saving} onClick={onCancel}>{t('取消')}</Button>}
          {editable && <Button type='submit' variant='contained' startIcon={<SaveOutlined />} loading={saving}>{t('保存')}</Button>}
        </Stack>
      </Stack>
    </SectionCard>
  );
}
