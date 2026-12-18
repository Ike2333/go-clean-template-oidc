import {useState} from 'react';
import {useMutation, useQueryClient} from '@tanstack/react-query';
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
import {PageHeader} from '../../components/page-header';
import {SectionCard} from '../../components/section-card';
import {StatusChip} from '../../components/status-chip';
import {SearchField} from '../../components/search-field';
import {EmptyState} from '../../components/empty-state';
import {ConfirmDialog} from '../../components/confirm-dialog';
import {ActionButton} from '../../components/action-button';
import {StatusSwitch} from '../../components/status-switch';
import {UserAvatar} from '../../components/user-avatar';
import {useFeedback} from '../../components/feedback';
import {useDebouncedValue} from '../../hooks/use-debounced-value';
import {deleteUsers, updateUser} from '../../lib/api';
import {describeApiError} from '../../lib/error-messages';
import type {EnableStatus, SysUserResp} from '../../lib/api-types';
import {displayName, formatDateTime} from '../../lib/format';
import {can, PERMISSIONS} from '../../lib/permissions';
import {useAuth} from '../../auth/auth-context';
import {UserDialog} from './user-dialog';
import {userKeys, useUsersPage} from './users-query';

type StatusFilter = 'ALL' | EnableStatus;

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: '全部' },
  { value: 'ENABLED', label: '已启用' },
  { value: 'DISABLED', label: '已禁用' },
];

export default function UserPage() {
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);
  const [editingUser, setEditingUser] = useState<SysUserResp | 'new' | null>(null);
  const [deletingUser, setDeletingUser] = useState<SysUserResp | null>(null);
  const debouncedKeyword = useDebouncedValue(keyword);

  const isSuperAdmin = currentUser?.superAdmin ?? false;
  const canAddUser = can(currentUser, PERMISSIONS.userAdd);
  const canModifyUser = can(currentUser, PERMISSIONS.userModify);
  const canRemoveUser = can(currentUser, PERMISSIONS.userRemove);

  const users = useUsersPage({
    keyword: debouncedKeyword.trim() || undefined,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    page,
    size: pageSize,
  });

  const total = users.data?.page.totalElements ?? 0;
  const rows = users.data?.content ?? [];

  const toggleStatus = useMutation({
    mutationFn: ({ user, status }: { user: SysUserResp; status: EnableStatus }) =>
      updateUser(user.id, {
        alias: user.alias,
        email: user.email,
        profile: user.profile,
        status,
      }),
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      notify(`用户「${saved.username}」已${saved.status === 'ENABLED' ? '启用' : '禁用'}。`);
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, '用户状态更新失败。'));
    },
  });

  const remove = useMutation({
    mutationFn: (user: SysUserResp) => deleteUsers([user.id]),
    onSuccess: (_, user) => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      notify(`用户「${user.username}」已删除。`);
      setDeletingUser(null);
    },
    onError: (error: unknown) => {
      notify(describeApiError(error, { fallback: '用户删除失败。', method: 'DELETE', path: '/api/user' }));
    },
  });

  return (
    <>
      <PageHeader
        eyebrow='Access Control'
        title='用户管理'
        description={currentUser?.privileged && currentUser.currentOrganization?.id ? '可输入完整用户名，为用户分配当前组织的角色。' : '管理用户及其在当前域内的角色。'}
        action={
          <>
            <ActionButton
              variant='outlined'
              icon={<RefreshRounded />}
              refresh
              onClick={() => users.refetch()}
            >
              刷新
            </ActionButton>
            <Tooltip title={canAddUser ? '' : '当前账号没有新增用户的权限'}>
              <span>
                <Button
                  variant='contained'
                  startIcon={<AddRounded />}
                  onClick={() => setEditingUser('new')}
                  disabled={!canAddUser}
                >
                  新增用户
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
          aria-label='用户状态筛选'
          sx={{ px: 1, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          {FILTERS.map((filter) => (
            <Tab key={filter.value} value={filter.value} label={filter.label} />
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
            placeholder='搜索用户名、昵称或邮箱'
            value={keyword}
            onChange={(value) => {
              setKeyword(value);
              setPage(0);
            }}
          />
          <Typography variant='body2' sx={{ color: 'text.secondary' }}>
            共 {total} 个用户 · 角色与权限按当前组织上下文生效
          </Typography>
        </Stack>

        {users.isError && (
          <Box sx={{ px: 2.5, pb: 2.5 }}>
            <Alert
              severity='error'
              action={
                <ActionButton
                  color='inherit'
                  size='small'
                  icon={<RefreshRounded sx={{ fontSize: 16 }} />}
                  refresh
                  onClick={() => users.refetch()}
                >
                  重试
                </ActionButton>
              }
            >
              {describeApiError(users.error, '用户列表加载失败。')}
            </Alert>
          </Box>
        )}

        {users.isPending ? (
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 8 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              正在加载用户列表…
            </Typography>
          </Stack>
        ) : rows.length === 0 ? (
          <EmptyState
            title='没有匹配的用户'
            description='尝试调整搜索关键词，或创建第一个用户。'
            action={
              canAddUser ? (
                <Button variant='contained' startIcon={<AddRounded />} onClick={() => setEditingUser('new')}>
                  新增用户
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
            <TableContainer sx={{ overflowX: 'auto' }}>
              <Table sx={{ minWidth: 1100 }} aria-label='用户列表'>
                <TableHead>
                  <TableRow>
                    <TableCell>用户</TableCell>
                    <TableCell>所属组织</TableCell>
                    <TableCell>当前域角色</TableCell>
                    <TableCell>状态</TableCell>
                    <TableCell>创建时间</TableCell>
                    <TableCell>更新时间</TableCell>
                    <TableCell>启用</TableCell>
                    <TableCell>操作</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((user) => {
                    const pending =
                      (toggleStatus.isPending && toggleStatus.variables?.user.id === user.id) ||
                      (remove.isPending && remove.variables?.id === user.id);
                    const self = user.id === currentUser?.id;
                    const targetIsSuperAdmin = user.roles.some((role) => role.code === 'role_admin');
                    const protectedAccount =
                      user.username === 'admin' || (targetIsSuperAdmin && !isSuperAdmin);
                    const blockReason = self
                      ? '不能在这里删除或禁用当前登录账号'
                      : protectedAccount
                        ? '只有超级管理员可以管理超级管理员账号'
                        : !canModifyUser
                          ? '当前账号没有修改用户的权限'
                          : '';
                    const manageable = !self && !protectedAccount && canModifyUser;
                    const removable = !self && !protectedAccount && canRemoveUser;
                    return (
                      <TableRow hover key={user.id}>
                        <TableCell>
                          <Stack direction='row' sx={{ alignItems: 'center', gap: 1.4 }}>
                            <UserAvatar avatar={user.avatar} alt={displayName(user)} sx={{ width: 34, height: 34 }} />
                            <Box sx={{ minWidth: 0 }}>
                              <Typography variant='body2' sx={{ fontWeight: 600 }}>
                                {displayName(user)}
                                {targetIsSuperAdmin && (
                                  <Chip
                                    size='small'
                                    color='warning'
                                    variant='outlined'
                                    label='超级管理员'
                                    sx={{ ml: 1, height: 20, fontSize: 10 }}
                                  />
                                )}
                              </Typography>
                              <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                                @{user.username}
                                {user.email ? ` · ${user.email}` : ''}
                              </Typography>
                            </Box>
                          </Stack>
                        </TableCell>
                        <TableCell>
                          {user.roles.some((role) => role.organizationId === null && role.status === 'ENABLED') ? (
                            <Chip size='small' variant='outlined' label='全局域' />
                          ) : user.organizations.length === 0 ? (
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                              未加入组织
                            </Typography>
                          ) : (
                            <Stack direction='row' sx={{ gap: 0.6, flexWrap: 'wrap' }}>
                              {user.organizations.map((organization) => (
                                <Chip
                                  key={organization.id}
                                  size='small'
                                  variant='outlined'
                                  label={organization.name}
                                />
                              ))}
                            </Stack>
                          )}
                        </TableCell>
                        <TableCell>
                          {user.roles.length === 0 ? (
                            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                              未绑定角色
                            </Typography>
                          ) : (
                            <Stack direction='row' sx={{ gap: 0.6, flexWrap: 'wrap' }}>
                              {user.roles.map((role) => (
                                <Tooltip
                                  key={role.id}
                                  title={`角色 ID：${role.id} · ${
                                    role.code === 'role_admin' ? '系统角色' : (role.organizationName ?? '全局域角色')
                                  } · ${role.status === 'ENABLED' ? '已启用' : '已禁用'}`}
                                >
                                  <Chip
                                    size='small'
                                    variant='outlined'
                                    color={role.code === 'role_admin' ? 'warning' : 'default'}
                                    label={role.name}
                                  />
                                </Tooltip>
                              ))}
                            </Stack>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusChip
                            label={user.status === 'ENABLED' ? '已启用' : '已禁用'}
                            tone={user.status === 'ENABLED' ? 'success' : 'error'}
                          />
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                          {formatDateTime(user.createdAt)}
                        </TableCell>
                        <TableCell sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontSize: 12 }}>
                          {formatDateTime(user.updatedAt)}
                        </TableCell>
                        <TableCell>
                          <Tooltip
                            title={
                              manageable
                                ? user.status === 'ENABLED'
                                  ? '禁用后该用户的 access_token 立即失效，refresh_token 也会被吊销'
                                  : '启用后该用户可以重新登录'
                                : blockReason
                            }
                          >
                            <span>
                              <StatusSwitch
                                checked={user.status === 'ENABLED'}
                                disabled={!manageable}
                                loading={pending}
                                label={`切换 ${user.username} 状态`}
                                onStatusChange={(checked) =>
                                  toggleStatus.mutate({
                                    user,
                                    status: checked ? 'ENABLED' : 'DISABLED',
                                  })
                                }
                              />
                            </span>
                          </Tooltip>
                        </TableCell>
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          <Tooltip title={manageable ? '编辑用户、组织与角色' : blockReason}>
                            <span>
                              <Button
                                size='small'
                                startIcon={<EditOutlined />}
                                onClick={() => setEditingUser(user)}
                                disabled={pending || !manageable}
                              >
                                编辑
                              </Button>
                            </span>
                          </Tooltip>
                          <Tooltip title={removable ? '删除用户' : blockReason}>
                            <span>
                              <Button
                                size='small'
                                color='error'
                                startIcon={<DeleteOutlined />}
                                onClick={() => setDeletingUser(user)}
                                disabled={pending || !removable}
                              >
                                删除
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
              labelRowsPerPage='每页'
              labelDisplayedRows={({ from, to, count }) => `${from}–${to} / 共 ${count} 条`}
            />
          </>
        )}
      </SectionCard>

      {editingUser !== null && (
        <UserDialog
          user={editingUser === 'new' ? null : editingUser}
          onClose={() => setEditingUser(null)}
        />
      )}

      <ConfirmDialog
        open={deletingUser !== null}
        title={`删除用户「${deletingUser ? displayName(deletingUser) : ''}」？`}
        description='请先解除该用户的所有角色，再删除账号。'
        confirmLabel='删除用户'
        confirmColor='error'
        loading={remove.isPending}
        onClose={() => setDeletingUser(null)}
        onConfirm={() => {
          if (deletingUser) remove.mutate(deletingUser);
        }}
      />
    </>
  );
}
