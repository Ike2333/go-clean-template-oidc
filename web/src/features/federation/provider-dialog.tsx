import { useRef, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  FormControlLabel, MenuItem, Stack, Switch, TextField, Typography,
} from '@mui/material';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { ActionButton } from '../../components/action-button';
import { PasswordField } from '../../components/password-field';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import { useTranslation } from '../../i18n';
import { ApiError, saveProvider } from '../../lib/api';
import type { OidcProvider } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';

interface Props {
  provider: OidcProvider | null;
  editable: boolean;
  onClose: () => void;
  onSaved: () => void;
}

function splitList(value: string) {
  return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
}

function validConfigurationUrl(value: string) {
  if (!URL.canParse(value) || !value.endsWith('/.well-known/openid-configuration')) return false;
  const url = new URL(value);
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash;
}

export function ProviderDialog({ provider, editable, onClose, onSaved }: Props) {
  const t = useTranslation();
  const allowSubmit = useSubmitGuard();
  const content = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(() => ({
    providerId: provider?.providerId ?? '',
    displayName: provider?.displayName ?? '',
    enabled: provider?.enabled ?? true,
    configurationUrl: provider?.configurationUrl ?? '',
    clientId: provider?.clientId ?? '',
    secret: '',
    scopes: provider?.scopes.join(', ') ?? 'openid, profile',
    audiences: provider?.otherAudiences.join(', ') ?? '',
    dynamic: provider?.dynamicRedirect ?? true,
    redirect: provider && !provider.dynamicRedirect ? provider.redirectUri : undefined,
  }));
  const [error, setError] = useState('');
  const callback = provider?.redirectUri || `${window.location.origin}/oidc/callback/${draft.providerId || '{providerId}'}`;
  const fixedRedirect = draft.redirect ?? callback;
  const requireSecret = !provider?.secretConfigured || draft.configurationUrl.trim() !== provider.configurationUrl ||
    draft.clientId.trim() !== provider.clientId;

  function showError(message: string) {
    setError(message);
    if (content.current) content.current.scrollTop = 0;
  }

  const save = useMutation({
    gcTime: 0,
    mutationFn: () => saveProvider({
      providerId: draft.providerId,
      displayName: draft.displayName.trim(),
      enabled: draft.enabled,
      configurationUrl: draft.configurationUrl.trim(),
      clientId: draft.clientId.trim(),
      scopes: splitList(draft.scopes),
      otherAudiences: splitList(draft.audiences),
      dynamicRedirect: draft.dynamic,
      redirectUri: draft.dynamic ? '' : fixedRedirect.trim(),
      revision: provider?.revision,
    }, draft.secret),
    onSuccess: onSaved,
    onError: (err) => {
      if (err instanceof ApiError && err.status === 409) {
        showError(provider ? t('配置已变更，请刷新后重试。') : t('提供方 ID 已存在，请更换。'));
      } else {
        showError(describeApiError(err, t('保存失败，请检查配置后重试。')));
      }
    },
  });
  const disabled = !editable || save.isPending;

  function validateDraft() {
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(draft.providerId)) return t('请检查提供方 ID，只允许英文字母、数字、下划线和连字符。');
    if (!draft.displayName.trim() || !draft.clientId.trim()) return t('显示名称和 Client ID 不能为空。');
    if (!validConfigurationUrl(draft.configurationUrl.trim())) return t('请输入 HTTPS 的 OpenID Connect 配置地址。');
    if (requireSecret && !draft.secret.trim()) return t('新增或变更客户端时，请填写 Client Secret。');
    if (!splitList(draft.scopes).includes('openid')) return t('Scopes 必须包含 openid。');
    if (!draft.dynamic && fixedRedirect.trim() !== callback) return t('回调地址必须为 {callback}。', { callback });
    return null;
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const problem = validateDraft();
    if (problem) return showError(problem);
    if (!allowSubmit()) return;
    setError('');
    save.mutate();
  }

  return (
    <Dialog
      open
      onClose={save.isPending ? undefined : onClose}
      maxWidth='md'
      fullWidth
      aria-labelledby='provider-dialog-title'
    >
      <DialogTitle id='provider-dialog-title'>
        {!editable ? t('身份提供方详情') : provider ? t('编辑身份提供方') : t('新增身份提供方')}
      </DialogTitle>
      <DialogContent ref={content}>
        <Stack component='form' id='provider-form' noValidate onSubmit={handleSubmit} sx={{ gap: 2.5, pt: 1 }}>
          {error && <Alert severity='error' role='alert'>{error}</Alert>}
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
            <TextField
              label={t('显示名称')}
              required autoFocus={editable} fullWidth disabled={disabled}
              value={draft.displayName}
              onChange={(event) => setDraft({ ...draft, displayName: event.target.value })}
              slotProps={{ htmlInput: { maxLength: 128 } }}
              helperText={t('此名称将显示在登录页。')}
            />
            <TextField
              label={t('提供方 ID')}
              required fullWidth disabled={disabled || Boolean(provider)}
              value={draft.providerId}
              onChange={(event) => setDraft({ ...draft, providerId: event.target.value })}
              slotProps={{ htmlInput: { maxLength: 64 } }}
              helperText={t('仅限英文字母、数字、下划线和连字符，保存后不可更改。')}
            />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
            <TextField
              label={t('配置地址')} type='url' required fullWidth disabled={disabled}
              value={draft.configurationUrl}
              placeholder='https://id.example.org/.well-known/openid-configuration'
              onChange={(event) => setDraft({ ...draft, configurationUrl: event.target.value })}
              slotProps={{ htmlInput: { maxLength: 1024 } }}
              sx={{ flex: { sm: 2 } }}
            />
            <TextField
              select fullWidth label={t('状态')} disabled={disabled}
              value={draft.enabled ? 'ENABLED' : 'DISABLED'}
              onChange={(event) => setDraft({ ...draft, enabled: event.target.value === 'ENABLED' })}
              sx={{ flex: { sm: 1 } }}
            >
              <MenuItem value='ENABLED'>{t('启用')}</MenuItem>
              <MenuItem value='DISABLED'>{t('禁用')}</MenuItem>
            </TextField>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
            <TextField
              label='Client ID' required fullWidth disabled={disabled}
              value={draft.clientId}
              onChange={(event) => setDraft({ ...draft, clientId: event.target.value })}
              slotProps={{ htmlInput: { maxLength: 255 } }}
            />
            {editable ? (
              <PasswordField
                label='Client Secret' fullWidth required={requireSecret} autoComplete='new-password'
                disabled={disabled} value={draft.secret}
                showLabel={t('显示密钥')} hideLabel={t('隐藏密钥')}
                onChange={(event) => setDraft({ ...draft, secret: event.target.value })}
                helperText={requireSecret ? t('请输入第三方应用的客户端密钥。') : t('留空以保留当前密钥。')}
              />
            ) : (
              <TextField fullWidth disabled label='Client Secret'
                value={provider?.secretConfigured ? t('密钥已配置') : t('未配置')} />
            )}
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
            <TextField
              label='Scopes' required fullWidth disabled={disabled}
              value={draft.scopes}
              onChange={(event) => setDraft({ ...draft, scopes: event.target.value })}
              helperText={t('使用英文逗号分隔，必须包含 openid。')}
            />
            <TextField
              label={t('其他受众（Other Audiences）')} fullWidth disabled={disabled}
              value={draft.audiences}
              onChange={(event) => setDraft({ ...draft, audiences: event.target.value })}
              helperText={t('允许的附加受众 ID，使用英文逗号分隔。')}
            />
          </Stack>
          <Divider />
          <Stack sx={{ gap: 1.5 }}>
            <FormControlLabel
              label={<Typography variant='body2'>{t('使用动态回调地址')}</Typography>}
              control={<Switch checked={draft.dynamic} disabled={disabled}
                onChange={(event) => setDraft({ ...draft, dynamic: event.target.checked })} />}
            />
            <TextField
              label={t('回调地址（Redirect URI）')} type='url' fullWidth required={!draft.dynamic}
              value={draft.dynamic ? callback : fixedRedirect}
              slotProps={{ input: { readOnly: draft.dynamic || disabled } }}
              onChange={(event) => setDraft({ ...draft, redirect: event.target.value })}
              helperText={draft.dynamic ? t('随平台公开地址生成。请在第三方应用中登记此地址。')
                : t('固定地址必须与平台回调一致：{callback}', { callback })}
              sx={{ overflowWrap: 'anywhere' }}
            />
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={save.isPending}>{editable ? t('取消') : t('关闭')}</Button>
        {editable && (
          <ActionButton
            type='submit' form='provider-form' variant='contained' icon={<SaveOutlined />}
            loading={save.isPending} loadingLabel={t('保存中…')}
          >
            {provider ? t('保存身份提供方') : t('创建身份提供方')}
          </ActionButton>
        )}
      </DialogActions>
    </Dialog>
  );
}
