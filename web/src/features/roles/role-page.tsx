import { translate as tr, useTranslation, type Message } from '../../i18n';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import AddRounded from '@mui/icons-material/AddRounded';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { StatusChip } from '../../components/status-chip';
import { SearchField } from '../../components/search-field';
import { EmptyState } from '../../components/empty-state';
import { ConfirmDialog } from '../../components/confirm-dialog';
import { ActionButton } from '../../components/action-button';
import { StatusSwitch } from '../../components/status-switch';
import { useFeedback } from '../../components/feedback';
import { useDebouncedValue } from '../../hooks/use-debounced-value';
import { deleteRoles, getRole, updateRole } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { EnableStatus, RolePageResp } from '../../lib/api-types';
import { formatDateTime } from '../../lib/format';
import { can, PERMISSIONS } from '../../lib/permissions';
import { useAuth } from '../../auth/auth-context';
import { RoleDialog } from './role-dialog';
import { roleKeys, useRolesPage } from './roles-query';

type StatusFilter = 'ALL' | EnableStatus;

const FILTERS: { value: StatusFilter; label: Message }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'ENABLED', label: '已启用' },
  { value: 'DISABLED', label: '已禁用' },
];

function roleMutationReasons(
  role: RolePageResp,
  canModifyRole: boolean,
  canEditSystemRole: boolean,
  canRemoveRole: boolean,
): { statusReason: string; editReason: string; removeReason: string } {
  if (role.code === 'role_admin') {
    const editReason = !canModifyRole
      ? tr('当前账号没有修改角色的权限')
      : canEditSystemRole
        ? ''
        : tr('修改系统内置角色需要在全局域中具备特权角色');
    return {
      statusReason: tr('系统内置角色状态不可修改'),
      editReason,
      removeReason: tr('系统内置角色不可删除'),
    };
  }
  const protection = role.assignedToCurrentUser
    ? tr('当前账号持有该角色，无法修改或删除')
    : role.disabledByOrg
      ? tr('所属组织已禁用，请先启用组织')
      : '';
  return {
    statusReason: protection || (canModifyRole ? '' : tr('当前账号没有修改角色的权限')),
    editReason: protection || (canModifyRole ? '' : tr('当前账号没有修改角色的权限')),
    removeReason: protection || (canRemoveRole ? '' : tr('当前账号没有删除角色的权限')),
  };
}

export default function RolePage() {
  const t = useTranslation();
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [editingRoleId, setEditingRoleId] = useState<number | null | 'new'>(null);
  const [deletingRole, setDeletingRole] = useState<RolePageResp | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const canCreateRole = can(currentUser, PERMISSIONS.roleAdd);
  const canModifyRole = can(currentUser, PERMISSIONS.roleModify);
  const canEditSystemRole =
    canModifyRole &&
    currentUser?.currentOrganization?.code === 'global' &&
    (Boolean(currentUser?.superAdmin) || Boolean(currentUser?.privileged));
  const canRemoveRole = can(currentUser, PERMISSIONS.roleRemove);

  const roles = useRolesPage({
    keyword: debouncedKeyword.trim() || undefined,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    page,
    size: pageSize,
  });

  const total = roles.data?.page.totalElements ?? 0;
  const rows = roles.data?.content ?? [];

  const toggleStatus = useMutation({
    mutationFn: async ({ role, status }: { role: RolePageResp; status: EnableStatus }) => {
      // 列表不返回权限信息, 所以先读取详情再提交完整更新, 避免覆盖已有授权.
      const detail = await getRole(role.id);
      return updateRole(role.id, {
        name: detail.name,
        description: detail.description,
        status,
        organizationId: detail.organizationId,
        permissionIds: detail.permissionIds,
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: roleKeys.all });
      notify(t('角色「{name}」{status}。', { name: saved.name, status: saved.status === 'ENABLED' ? t('已启用') : t('已禁用') }));
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, t('角色状态更新失败。')));
    },
  });

  const remove = useMutation({
    mutationFn: (role: RolePageResp) => deleteRoles([role.id]),
    onSuccess: (_, role) => {
      void queryClient.invalidateQueries({ queryKey: roleKeys.all });
      notify(t('角色「{name}」已删除。', { name: role.name }));
      setDeletingRole(null);
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, { fallback: t('角色删除失败。'), method: 'DELETE', path: '/v1/role' }));
    },
  });

  return (
    <>
      <PageHeader
        eyebrow={t('访问控制')}
        title={t('角色管理')}
        description={t('角色归属当前组织，权限通过角色分配给用户。')}
        action={
          <>
            <ActionButton
              variant='outlined'
              icon={<RefreshRounded />}
              refresh
              onClick={() => roles.refetch()}
            >
              {t('刷新')}
            </ActionButton>
            <Tooltip title={canCreateRole ? '' : t('当前账号没有新增角色的权限')}>
              <span>
                <Button
                  variant='contained'
                  startIcon={<AddRounded />}
                  onClick={() => setEditingRoleId('new')}
                  disabled={!canCreateRole}
                >
                  {t('新增角色')}
                </Button>
              </span>
            </Tooltip>
          </>
        }
      />

      <SectionCard noPadding>
        <Tabs
          value={statusFilter}
          onChange={(_, value: StatusFilter) => {
            setStatusFilter(value);
            setPage(0);
          }}
          variant='scrollable'
          aria-label={t('角色状态筛选')}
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
            placeholder={t('搜索角色名称或编码')}
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setPage(0);
            }}
          />
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            {t('共 {total} 个角色 · 权限按需分配', { total })}
          </Typography>
        </Stack>

        {roles.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert
              severity='error'
              action={
                <ActionButton
                  color='inherit'
                  size='small'
                  icon={<RefreshRounded sx={{ fontSize: 16 }} />}
                  refresh
                  onClick={() => roles.refetch()}
                >
                  {t('重试')}
                </ActionButton>
              }
            >
              {describeApiError(roles.error, t('角色列表加载失败。'))}
            </Alert>
          </Box>
        )}

        {roles.isPending ? (
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 8 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              {t('正在加载角色列表…')}
            </Typography>
          </Stack>
        ) : rows.length === 0 ? (
          <EmptyState
            title={t('没有匹配的角色')}
            description={t('尝试调整搜索关键词，或创建第一个角色。')}
            action={
              canCreateRole ? (
                <Button variant='contained' startIcon={<AddRounded />} onClick={() => setEditingRoleId('new')}>
                  {t('新增角色')}
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table sx={{ minWidth: 1020 }} aria-label={t('角色列表')}>
                <TableHead>
                  <TableRow>
                    <TableCell>{t('角色')}</TableCell>
                    <TableCell>{t('所属组织')}</TableCell>
                    <TableCell>{t('描述')}</TableCell>
                    <TableCell>{t('状态')}</TableCell>
                    <TableCell>{t('创建时间')}</TableCell>
                    <TableCell>{t('更新时间')}</TableCell>
                    <TableCell>{t('启用')}</TableCell>
                    <TableCell>{t('操作')}</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((role) => {
                    const pending =
                      (toggleStatus.isPending && toggleStatus.variables?.role.id === role.id) ||
                      (remove.isPending && remove.variables?.id === role.id);
                    const { statusReason, editReason, removeReason } = roleMutationReasons(
                      role,
                      canModifyRole,
                      canEditSystemRole,
                      canRemoveRole,
                    );
                    return (
                      <TableRow hover key={role.id}>
                        <TableCell>
                          <Typography variant='body2' sx={{ fontWeight: 600 }}>
                            {role.name}
                          </Typography>
                          <Typography
                            variant='caption'
                            sx={{ color: 'text.secondary', fontFamily: 'ui-monospace, Consolas, monospace' }}
                          >
                            {role.code}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          {role.code === 'role_admin' ? (
                            <Chip size='small' color='warning' variant='outlined' label={t('系统角色')} />
                          ) : role.privileged ? (
                            <Chip size='small' color='info' variant='outlined' label={t('全局域特权角色')} />
                          ) : (
                            <Chip size='small' variant='outlined' label={role.organizationName} />
                          )}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', maxWidth: 300 }}>
                          {role.description || '—'}
                        </TableCell>
                        <TableCell>
                          <Stack direction='row' sx={{ gap: 0.7, flexWrap: 'wrap' }}>
                            <StatusChip
                              label={role.status === 'ENABLED' ? t('已启用') : t('已禁用')}
                              tone={role.status === 'ENABLED' ? 'success' : 'error'}
                            />
                            {role.disabledByOrg && (
                              <Chip
                                size='small'
                                color='warning'
                                variant='outlined'
                                label={t('组织禁用')}
                                sx={{ height: 22, fontSize: 10 }}
                              />
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                          {formatDateTime(role.createdAt)}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                          {formatDateTime(role.updatedAt)}
                        </TableCell>
                        <TableCell>
                          <Tooltip
                            title={
                              statusReason ||
                              (role.status === 'ENABLED'
                                ? t('禁用后该角色不再参与鉴权')
                                : t('启用后该角色重新参与鉴权'))
                            }
                          >
                            <span>
                              <StatusSwitch
                                checked={role.status === 'ENABLED'}
                                disabled={!!statusReason}
                                loading={pending}
                                label={t('切换 {name} 状态', { name: role.name })}
                                onStatusChange={(checked) =>
                                  toggleStatus.mutate({
                                    role,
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
                              editReason ||
                              (role.code === 'role_admin' ? t('编辑系统角色名称与描述') : t('编辑角色与权限'))
                            }
                          >
                            <span>
                              <Button
                                size='small'
                                startIcon={<EditOutlined />}
                                onClick={() => setEditingRoleId(role.id)}
                                disabled={pending || !!editReason}
                              >
                                {t('编辑')}
                              </Button>
                            </span>
                          </Tooltip>
                          <Tooltip title={removeReason || t('删除角色')}>
                            <span>
                              <Button
                                size='small'
                                color='error'
                                startIcon={<DeleteOutlined />}
                                onClick={() => setDeletingRole(role)}
                                disabled={pending || !!removeReason}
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
            <TablePagination
              component='div'
              count={total}
              page={page}
              onPageChange={(_, value) => setPage(value)}
              rowsPerPage={pageSize}
              rowsPerPageOptions={[10, 20, 50]}
              onRowsPerPageChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(0);
              }}
              labelRowsPerPage={t('每页')}
              labelDisplayedRows={({ from, to, count }) => t('{from}–{to} / 共 {count} 条', { from, to, count })}
            />
          </>
        )}
      </SectionCard>

      {editingRoleId !== null && (
        <RoleDialog
          roleId={editingRoleId === 'new' ? null : editingRoleId}
          onClose={() => setEditingRoleId(null)}
        />
      )}

      <ConfirmDialog
        open={deletingRole !== null}
        title={t('删除角色「{name}」？', { name: deletingRole?.name ?? '' })}
        description={t('请先解除所有用户对该角色的分配，并清空角色的权限集合。')}
        confirmLabel={t('删除角色')}
        confirmColor='error'
        loading={remove.isPending}
        onClose={() => setDeletingRole(null)}
        onConfirm={() => {
          if (deletingRole) remove.mutate(deletingRole);
        }}
      />
    </>
  );
}
