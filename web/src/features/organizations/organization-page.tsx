import { useTranslation, type Message } from '../../i18n';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import EditOutlined from '@mui/icons-material/EditOutlined';
import PublicRounded from '@mui/icons-material/PublicRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { StatusChip } from '../../components/status-chip';
import { SearchField } from '../../components/search-field';
import { EmptyState } from '../../components/empty-state';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ActionButton } from '../../components/action-button';
import { StatusSwitch } from '../../components/status-switch';
import { OrganizationAvatar } from '../../components/organization-avatar';
import { useFeedback } from '../../components/feedback';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { deleteOrganizations, switchOrganizationStatus } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { EnableStatus, OrganizationResp } from '../../lib/api-types';
import { formatDateTime } from '../../lib/format';
import { can, PERMISSIONS } from '../../lib/permissions';
import { useAuth } from '../../auth/auth-context';
import { OrganizationDialog } from './organization-dialog';
import { findOrganizationBranch, organizationKeys, useOrganizations, useOrganizationTree } from './organizations-query';

type StatusFilter = 'ALL' | EnableStatus;

const FILTERS: { value: StatusFilter; label: Message }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'ENABLED', label: '已启用' },
  { value: 'DISABLED', label: '已禁用' },
];

export default function OrganizationPage() {
  const t = useTranslation();
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user: currentUser, reloadUser } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [editing, setEditing] = useState<OrganizationResp | 'new' | null>(null);
  const [deleting, setDeleting] = useState<OrganizationResp | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const grants = currentUser?.privilegedGrants ?? [];
  const currentId = currentUser?.currentOrganization?.id || null;
  const globalAdd = grants.includes(PERMISSIONS.organizationAdd);
  const globalModify = grants.includes(PERMISSIONS.organizationModify);
  const allVisible = grants.includes(PERMISSIONS.organizationQuery);
  const canAdd = (globalAdd || currentId !== null) && can(currentUser, PERMISSIONS.organizationAdd);
  const canModify = can(currentUser, PERMISSIONS.organizationModify);
  const canModifyGlobal =
    currentUser?.currentOrganization?.code === 'global' &&
    canModify &&
    (Boolean(currentUser?.superAdmin) || (Boolean(currentUser?.privileged) && globalModify));
  const canRemove = currentUser?.currentOrganization?.code === 'global' && can(currentUser, PERMISSIONS.organizationRemove);
  const tree = useOrganizationTree(allVisible && currentId !== null && !globalModify);
  const localBranch = currentId === null ? undefined : findOrganizationBranch(tree.data ?? [], currentId);
  const inLocalSubtree = (id: number) => currentId !== null &&
    (id === currentId || (!allVisible || Boolean(localBranch && findOrganizationBranch([localBranch], id))));

  const organizations = useOrganizations({
    keyword: debouncedKeyword.trim() || undefined,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
  });
  const rows = organizations.data ?? [];
  const nameById = useMemo(
    () => new Map((organizations.data ?? []).map((organization) => [organization.id, organization.name])),
    [organizations.data],
  );

  const toggleStatus = useMutation({
    mutationFn: ({ organization, status }: { organization: OrganizationResp; status: EnableStatus }) =>
      switchOrganizationStatus(organization.id, status),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: organizationKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['roles'] });
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      void reloadUser().catch(() => undefined);
      notify(t('组织「{name}」{status}。', { name: saved.name, status: saved.status === 'ENABLED' ? t('已启用') : t('已禁用') }));
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, t('组织状态更新失败。')));
    },
  });

  const remove = useMutation({
    mutationFn: (organization: OrganizationResp) => deleteOrganizations([organization.id]),
    onSuccess: (_, organization) => {
      void queryClient.invalidateQueries({ queryKey: organizationKeys.all });
      notify(t('组织「{name}」已删除。', { name: organization.name }));
      setDeleting(null);
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, t('组织删除失败，请先清理子组织和角色。')));
    },
  });

  return (
    <>
      <PageHeader
        eyebrow={t('访问控制')}
        title={t('组织管理')}
        description={t('组织是角色隔离的域。组织树通过上级组织自关联，每个角色归属一个组织，用户可以在多个组织之间切换。')}
        action={
          <>
            <ActionButton
              variant='outlined'
              icon={<RefreshRounded />}
              refresh
              onClick={() => organizations.refetch()}
            >
              {t('刷新')}
            </ActionButton>
            <Tooltip title={canAdd ? '' : t('当前账号没有新增组织的权限')}>
              <span>
                <Button
                  variant='contained'
                  startIcon={<AddRounded />}
                  onClick={() => setEditing('new')}
                  disabled={!canAdd}
                >
                  {t('新增组织')}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />

      <SectionCard noPadding>
        <Tabs
          value={statusFilter}
          onChange={(_, value: StatusFilter) => setStatusFilter(value)}
          variant='scrollable'
          aria-label={t('组织状态筛选')}
          sx={{ px: 1, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {FILTERS.map((filter) => (
            <Tab key={filter.value} value={filter.value} label={t(filter.label)} />
          ))}
        </Tabs>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          sx={{
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            gap: 2,
            p: 2.5,
          }}
        >
          <SearchField
            placeholder={t('搜索组织名称或编码')}
            value={keyword}
            onChange={setKeyword}
          />
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {t('共 {count} 个组织 · 删除前必须手动清理全部依赖', { count: rows.length })}
          </Typography>
        </Stack>

        {organizations.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert
              severity='error'
              action={
                <ActionButton
                  color='inherit'
                  size='small'
                  icon={<RefreshRounded sx={{ fontSize: 16 }} />}
                  refresh
                  onClick={() => organizations.refetch()}
                >
                  {t('重试')}
                </ActionButton>
              }
            >
              {describeApiError(organizations.error, t('组织列表加载失败。'))}
            </Alert>
          </Box>
        )}

        {organizations.isPending ? (
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 8 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('正在加载组织列表…')}
            </Typography>
          </Stack>
        ) : rows.length === 0 ? (
          <EmptyState
            title={t('没有匹配的组织')}
            description={t('尝试调整搜索关键词，或创建第一个组织。')}
            action={
              canAdd ? (
                <Button variant='contained' startIcon={<AddRounded />} onClick={() => setEditing('new')}>
                  {t('新增组织')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <TableContainer sx={{ overflowX: 'auto' }}>
            <Table sx={{ minWidth: 960 }} aria-label={t('组织列表')}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('组织')}</TableCell>
                  <TableCell>{t('上级组织')}</TableCell>
                  <TableCell>{t('状态')}</TableCell>
                  <TableCell>{t('创建时间')}</TableCell>
                  <TableCell>{t('更新时间')}</TableCell>
                  <TableCell>{t('启用')}</TableCell>
                  <TableCell>{t('操作')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((organization) => {
                  const isGlobal = organization.code === 'global';
                  const canEdit = isGlobal
                    ? canModifyGlobal
                    : canModify && (globalModify || inLocalSubtree(organization.id));
                  const canSwitchStatus = !isGlobal && canEdit;
                  const canDelete = !isGlobal && canRemove;
                  const pending =
                    (toggleStatus.isPending && toggleStatus.variables?.organization.id === organization.id) ||
                    (remove.isPending && remove.variables?.id === organization.id);
                  return (
                    <TableRow hover key={organization.id}>
                      <TableCell>
                        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.4 }}>
                          <OrganizationAvatar
                            variant='rounded'
                            logo={organization.logo}
                            alt={organization.name}
                            fallback={isGlobal ? <PublicRounded sx={{ width: '55%', height: '55%' }} /> : undefined}
                            sx={{ width: 36, height: 36, bgcolor: 'primary.main', color: 'primary.contrastText' }}
                          />
                          <Box sx={{ minWidth: 0 }}>
                            <Stack direction='row' sx={{ alignItems: 'center', gap: 0.7 }}>
                              <Typography variant='body2' sx={{ fontWeight: 600 }}>
                                {organization.name}
                              </Typography>
                            </Stack>
                            <Typography
                              variant='caption'
                              sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Consolas, monospace' }}
                            >
                              {organization.code}
                            </Typography>
                          </Box>
                        </Stack>
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary' }}>
                        {organization.parentId ? (nameById.get(organization.parentId) ?? `#${organization.parentId}`) : t('根组织')}
                      </TableCell>
                      <TableCell>
                        <StatusChip
                          label={organization.status === 'ENABLED' ? t('已启用') : t('已禁用')}
                          tone={organization.status === 'ENABLED' ? 'success' : 'error'}
                        />
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                        {formatDateTime(organization.createdAt)}
                      </TableCell>
                      <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                        {formatDateTime(organization.updatedAt)}
                      </TableCell>
                      <TableCell>
                        <Tooltip
                          title={
                            isGlobal
                              ? t('系统内置组织状态不可修改')
                              : canSwitchStatus
                                ? organization.status === 'ENABLED'
                                  ? t('禁用组织会同时禁用组织内的全部启用角色')
                                  : t('启用组织会恢复因组织禁用而被动禁用的角色')
                                : t('切换状态需要当前组织及下级修改授权')
                          }
                        >
                          <span>
                            <StatusSwitch
                              checked={organization.status === 'ENABLED'}
                              disabled={!canSwitchStatus}
                              loading={pending}
                              label={t('切换 {name} 状态', { name: organization.name })}
                              onStatusChange={(checked) =>
                                toggleStatus.mutate({
                                  organization,
                                  status: checked ? 'ENABLED' : 'DISABLED',
                                })
                              }
                            />
                          </span>
                        </Tooltip>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>
                        <Tooltip
                          title={
                            canEdit
                              ? isGlobal
                                ? t('编辑系统组织名称')
                                : t('编辑组织名称与上级组织')
                              : t('当前账号无法编辑该组织')
                          }
                        >
                          <span>
                            <Button
                              size='small'
                              startIcon={<EditOutlined />}
                              onClick={() => setEditing(organization)}
                              disabled={pending || !canEdit}
                            >
                              {t('编辑')}
                            </Button>
                          </span>
                        </Tooltip>
                        <Tooltip
                          title={
                            isGlobal
                              ? t('系统内置组织不可删除')
                              : canDelete
                                ? t('删除组织')
                                : t('当前账号没有删除组织的权限')
                          }
                        >
                          <span>
                            <Button
                              size='small'
                              color='error'
                              startIcon={<DeleteOutlined />}
                              onClick={() => setDeleting(organization)}
                              disabled={pending || !canDelete}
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
      </SectionCard>

      {editing !== null && (
        <OrganizationDialog
          organization={editing === 'new' ? null : editing}
          canChooseParent={
            editing === 'new'
              ? canAdd
              : editing.code !== 'global' && (globalModify || editing.id !== currentId)
          }
          parentScopeRoot={(editing === 'new' ? globalAdd : globalModify) ? null : currentId}
          onClose={() => setEditing(null)}
        />
      )}

      <ConfirmDialog
        open={deleting !== null}
        title={t('删除组织「{name}」？', { name: deleting?.name ?? '' })}
        description={t('组织不会级联删除任何角色或用户关系。只有不存在子组织和角色时才允许删除；请先手动清理这些依赖。')}
        confirmLabel={t('删除组织')}
        confirmColor='error'
        loading={remove.isPending}
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) remove.mutate(deleting);
        }}
      />
    </>
  );
}
