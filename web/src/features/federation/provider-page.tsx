import { useTranslation } from '../../i18n';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, Chip, LinearProgress, List, ListItemButton, Stack, Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { useAuth } from '../../auth/auth-context';
import { ActionButton } from '../../components/action-button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { useFeedback } from '../../components/feedback';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { deleteProvider, listProviders } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import { can, PERMISSIONS } from '../../lib/permissions';
import { ProviderForm } from './provider-form';

export default function ProviderPage() {
  const t = useTranslation();
  const { user } = useAuth();
  const notify = useFeedback();
  const [selection, select] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const query = useQuery({ queryKey: ['oidc-providers'], queryFn: listProviders });
  const providers = query.data ?? [];
  const add = can(user, PERMISSIONS.oidcProviderAdd);
  const creating = add && selection === '';
  const current = creating ? undefined : providers.find((item) => item.providerId === selection) ?? providers[0];
  const editable = creating || can(user, PERMISSIONS.oidcProviderModify);

  async function remove() {
    if (!current) return;
    setDeleting(true);
    try {
      await deleteProvider(current.providerId);
      setConfirm(false);
      select(null);
      await query.refetch();
      notify(t('已删除身份提供方。'));
    } catch (err) {
      notify(describeApiError(err, t('删除身份提供方失败。')));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader eyebrow={t('访问控制')} title={t('OIDC 身份提供方')}
        description={t('允许用户通过第三方账号登录本平台。配置保存后立即生效。')}
        action={<>
          <ActionButton refresh icon={<RefreshRounded />} variant='outlined' onClick={() => query.refetch()}>{t('刷新')}</ActionButton>
          {add && <Button variant='contained' startIcon={<AddRounded />} onClick={() => select('')}>{t('新增身份提供方')}</Button>}
        </>} />
      {query.isLoading && <LinearProgress />}
      {query.isError && <Alert severity='error'>{describeApiError(query.error, t('无法加载身份提供方。'))}</Alert>}
      {query.isSuccess && !providers.length && !creating && (
        <EmptyState title={t('尚未配置身份提供方')} description={t('在第三方注册应用后，使用配置地址和客户端凭据添加登录入口。')} />
      )}
      {(current || creating) && (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(216px, 1fr) minmax(0, 3fr)' }, gap: 2.5, alignItems: 'start' }}>
          <SectionCard title={t('身份提供方')} noPadding>
            <List disablePadding sx={{ pb: 1.5 }}>
              {providers.map((p) => (
                <ListItemButton key={p.providerId} selected={current?.providerId === p.providerId}
                  onClick={() => select(p.providerId)} sx={{ px: 2.5, py: 1.8, gap: 1, borderLeft: 3,
                    borderColor: current?.providerId === p.providerId ? 'primary.main' : 'transparent' }}>
                  <Stack sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant='subtitle2' sx={{ overflowWrap: 'anywhere' }}>{p.displayName}</Typography>
                    <Typography variant='caption' color='text.secondary' sx={{ overflowWrap: 'anywhere' }}>{p.providerId}</Typography>
                  </Stack>
                  <Chip size='small' color={p.enabled ? 'success' : 'default'} label={p.enabled ? t('已启用') : t('已停用')} />
                </ListItemButton>
              ))}
              {creating && <ListItemButton selected sx={{ px: 2.5, py: 1.8 }}>{t('新增身份提供方')}</ListItemButton>}
            </List>
          </SectionCard>
          <ProviderForm key={current?.revision ?? 'create'} provider={current} editable={editable}
            onCancel={() => select(null)}
            onDelete={current && can(user, PERMISSIONS.oidcProviderRemove) ? () => setConfirm(true) : undefined}
            onSaved={async (id) => {
              await query.refetch();
              select(id);
              notify(t('身份提供方已保存。'));
            }} />
        </Box>
      )}
      <ConfirmDialog open={confirm} title={t('删除身份提供方？')} confirmLabel={t('删除')} confirmColor='error'
        description={t('删除后将无法再通过「{name}」登录。本地账号和身份绑定会保留。', { name: current?.displayName })}
        loading={deleting} onClose={() => setConfirm(false)} onConfirm={remove} />
    </>
  );
}
