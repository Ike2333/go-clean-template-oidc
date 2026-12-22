import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  Alert, Box, Button, CircularProgress, Stack, Tab, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, Tabs, Tooltip, Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import { useAuth } from '../../auth/auth-context';
import { ActionButton } from '../../components/action-button';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { EmptyState } from '../../components/empty-state';
import { useFeedback } from '../../components/feedback';
import { PageHeader } from '../../components/page-header';
import { SearchField } from '../../components/search-field';
import { SectionCard } from '../../components/section-card';
import { StatusChip } from '../../components/status-chip';
import { StatusSwitch } from '../../components/status-switch';
import { useTranslation } from '../../i18n';
import { ApiError, deleteProvider, listProviders, saveProvider } from '../../lib/api';
import type { EnableStatus, OidcProvider } from '../../lib/api-types';
import { describeApiError } from '../../lib/error-messages';
import { can, PERMISSIONS } from '../../lib/permissions';
import { ProviderDialog } from './provider-dialog';

type StatusFilter = 'ALL' | EnableStatus;

export default function ProviderPage() {
  const t = useTranslation();
  const { user } = useAuth();
  const notify = useFeedback();
  const [editing, setEditing] = useState<OidcProvider | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OidcProvider | null>(null);
  const [status, setStatus] = useState<StatusFilter>('ALL');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const canCreate = can(user, PERMISSIONS.oidcProviderAdd);
  const canModify = can(user, PERMISSIONS.oidcProviderModify);
  const canRemove = can(user, PERMISSIONS.oidcProviderRemove);
  const query = useQuery({ queryKey: ['oidc-providers'], queryFn: listProviders });
  const providers = query.data ?? [];
  const needle = keyword.trim().toLowerCase();
  const filtered = providers.filter((provider) =>
    (status === 'ALL' || provider.enabled === (status === 'ENABLED')) &&
    [provider.displayName, provider.providerId, provider.clientId].some((value) => value.toLowerCase().includes(needle)),
  );
  const currentPage = Math.min(page, Math.max(0, Math.ceil(filtered.length / pageSize) - 1));
  const rows = filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize);

  const toggle = useMutation({
    mutationFn: ({ provider, enabled }: { provider: OidcProvider; enabled: boolean }) => {
      const { secretConfigured: _, ...settings } = provider;
      return saveProvider({
        ...settings, enabled, redirectUri: provider.dynamicRedirect ? '' : provider.redirectUri,
      }, '');
    },
    onSuccess: async (_, { provider, enabled }) => {
      await query.refetch();
      notify(t('身份提供方「{name}」{status}。', { name: provider.displayName, status: enabled ? t('已启用') : t('已禁用') }));
    },
    onError: (err) => {
      notify(err instanceof ApiError && err.status === 409
        ? t('配置已变更，请刷新后重试。')
        : describeApiError(err, t('身份提供方状态更新失败。')));
    },
  });

  const remove = useMutation({
    mutationFn: deleteProvider,
    onSuccess: async () => {
      await query.refetch();
      setDeleting(null);
      notify(t('已删除身份提供方。'));
    },
    onError: (err) => notify(describeApiError(err, t('删除身份提供方失败。'))),
  });

  return (
    <>
      <PageHeader
        eyebrow={t('访问控制')}
        title={t('OIDC 身份提供方')}
        description={t('允许用户通过第三方账号登录本平台。配置保存后立即生效。')}
        action={
          <>
            <ActionButton refresh icon={<RefreshRounded />} variant='outlined' onClick={() => query.refetch()}>
              {t('刷新')}
            </ActionButton>
            <Tooltip title={canCreate ? '' : t('当前账号没有新增身份提供方的权限')}>
              <span>
                <Button variant='contained' startIcon={<AddRounded />} disabled={!canCreate} onClick={() => setEditing('new')}>
                  {t('新增身份提供方')}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />
      <SectionCard noPadding>
        <Tabs
          value={status}
          onChange={(_, value: StatusFilter) => { setStatus(value); setPage(0); }}
          variant='scrollable'
          aria-label={t('身份提供方状态筛选')}
          sx={{ px: 1, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab value='ALL' label={t('全部')} />
          <Tab value='ENABLED' label={t('已启用')} />
          <Tab value='DISABLED' label={t('已禁用')} />
        </Tabs>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          sx={{ alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', gap: 2, p: 2.5 }}
        >
          <SearchField
            placeholder={t('搜索名称、提供方 ID 或 Client ID')}
            value={keyword}
            onChange={(value) => { setKeyword(value); setPage(0); }}
          />
          <Typography variant='body2' color='text.secondary'>
            {t('共 {count} 个身份提供方', { count: filtered.length })}
          </Typography>
        </Stack>
        {query.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert severity='error' action={
              <ActionButton color='inherit' size='small' refresh icon={<RefreshRounded />} onClick={() => query.refetch()}>
                {t('重试')}
              </ActionButton>
            }>
              {describeApiError(query.error, t('无法加载身份提供方。'))}
            </Alert>
          </Box>
        )}
        {query.isPending && <Stack sx={{ alignItems: 'center', py: 8 }}><CircularProgress size={26} /></Stack>}
        {query.isSuccess && !providers.length && (
          <EmptyState title={t('尚未配置身份提供方')} description={t('在第三方注册应用后，使用配置地址和客户端凭据添加登录入口。')} />
        )}
        {providers.length > 0 && !rows.length && <EmptyState title={t('没有匹配的身份提供方')} />}
        {rows.length > 0 && (
          <TableContainer>
            <Table aria-label={t('身份提供方列表')} sx={{ minWidth: 880 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('身份提供方')}</TableCell>
                  <TableCell>Client ID</TableCell>
                  <TableCell>{t('配置地址')}</TableCell>
                  <TableCell>{t('状态')}</TableCell>
                  <TableCell>{t('启用')}</TableCell>
                  <TableCell>{t('操作')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((provider) => {
                  const pending = toggle.isPending && toggle.variables.provider.providerId === provider.providerId;
                  return (
                    <TableRow hover key={provider.providerId}>
                      <TableCell sx={{ maxWidth: 210, overflowWrap: 'anywhere' }}>
                        <Typography variant='body2' sx={{ fontWeight: 600 }}>{provider.displayName}</Typography>
                        <Typography variant='caption' color='text.secondary' sx={{ fontFamily: 'monospace' }}>
                          {provider.providerId}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ maxWidth: 170, overflowWrap: 'anywhere' }}>{provider.clientId}</TableCell>
                      <TableCell sx={{ maxWidth: 320, overflowWrap: 'anywhere', color: 'text.secondary' }}>
                        {provider.configurationUrl}
                      </TableCell>
                      <TableCell>
                        <StatusChip label={provider.enabled ? t('已启用') : t('已禁用')} tone={provider.enabled ? 'success' : 'error'} />
                      </TableCell>
                      <TableCell>
                        <StatusSwitch
                          checked={provider.enabled}
                          disabled={!canModify || toggle.isPending}
                          loading={pending}
                          label={t('切换 {name} 状态', { name: provider.displayName })}
                          onStatusChange={(enabled) => toggle.mutate({ provider, enabled })}
                        />
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Button
                          size='small' startIcon={canModify ? <EditOutlined /> : <VisibilityOutlined />}
                          disabled={pending} onClick={() => setEditing(provider)}
                        >
                          {canModify ? t('编辑') : t('详情')}
                        </Button>
                        <Tooltip title={canRemove ? '' : t('当前账号没有删除身份提供方的权限')}>
                          <span>
                            <Button
                              size='small' color='error' startIcon={<DeleteOutlined />}
                              disabled={pending || !canRemove} onClick={() => setDeleting(provider)}
                            >
                              {t('删除')}
                            </Button>
                          </span>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        {filtered.length > 10 && (
          <TablePagination
            component='div' count={filtered.length} page={currentPage} rowsPerPage={pageSize}
            rowsPerPageOptions={[10, 20, 50]}
            onPageChange={(_, value) => setPage(value)}
            onRowsPerPageChange={(event) => { setPageSize(Number(event.target.value)); setPage(0); }}
            labelRowsPerPage={t('每页')}
            labelDisplayedRows={({ from, to, count }) => t('{from}–{to} / 共 {count} 条', { from, to, count })}
          />
        )}
      </SectionCard>

      {editing !== null && (
        <ProviderDialog
          provider={editing === 'new' ? null : editing}
          editable={editing === 'new' ? canCreate : canModify}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void query.refetch();
            notify(t('身份提供方已保存。'));
          }}
        />
      )}
      <ConfirmDialog
        open={deleting !== null}
        title={t('删除身份提供方？')}
        description={t('删除后将无法再通过「{name}」登录。本地账号和身份绑定会保留。', { name: deleting?.displayName })}
        confirmLabel={t('删除')} confirmColor='error' loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => { if (deleting && canRemove) remove.mutate(deleting.providerId); }}
      />
    </>
  );
}
