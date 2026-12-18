import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  FormControlLabel,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { ActionButton } from '../../components/action-button';
import { useFeedback } from '../../components/feedback';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import { createRole, updateRole } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { ApiPermissionResp, EnableStatus, RoleResp } from '../../lib/api-types';
import { useAuth } from '../../auth/auth-context';
import { roleKeys, usePermissionIndex, useRoleDetail } from './roles-query';

interface RoleDraft {
  name: string;
  code: string;
  description: string;
  status: EnableStatus;
  organizationId: string;
}

/**
 * Create/edit dialog. Detail is loaded on demand so the paged list stays free
 * of permission data; permission IDs are then rendered through the TanStack
 * Query permission cache.
 */
export function RoleDialog({ roleId, onClose }: { roleId: number | null; onClose: () => void }) {
  const detail = useRoleDetail(roleId);

  if (roleId !== null && detail.isPending) {
    return (
      <Dialog open onClose={onClose} maxWidth='md' fullWidth aria-labelledby='role-dialog-title'>
        <DialogTitle id='role-dialog-title'>编辑角色</DialogTitle>
        <DialogContent>
          <Stack sx={{ alignItems: 'center', gap: 1.5, py: 6 }}>
            <CircularProgress size={26} />
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
              正在加载角色权限…
            </Typography>
          </Stack>
        </DialogContent>
      </Dialog>
    );
  }

  if (roleId !== null && detail.isError) {
    return (
      <Dialog open onClose={onClose} maxWidth='sm' fullWidth aria-labelledby='role-dialog-title'>
        <DialogTitle id='role-dialog-title'>编辑角色</DialogTitle>
        <DialogContent>
          <Alert severity='error'>{describeApiError(detail.error, '角色加载失败。')}</Alert>
        </DialogContent>
        <DialogActions>
          <ActionButton
            icon={<RefreshRounded />}
            refresh
            onClick={() => detail.refetch()}
          >
            重试
          </ActionButton>
          <Button onClick={onClose}>关闭</Button>
        </DialogActions>
      </Dialog>
    );
  }

  return <RoleForm role={roleId === null ? null : (detail.data ?? null)} onClose={onClose} />;
}

function RoleForm({ role, onClose }: { role: RoleResp | null; onClose: () => void }) {
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const permissionIndex = usePermissionIndex();
  const currentOrganization = currentUser?.currentOrganization ?? null;
  const isSystemRole = role?.code === 'role_admin';
  const codePrefix = !role && currentOrganization ? `${currentOrganization.code}.` : '';

  const [draft, setDraft] = useState<RoleDraft>(() => ({
    name: role?.name ?? '',
    code: role?.code ?? '',
    description: role?.description ?? '',
    status: role?.status ?? 'ENABLED',
    organizationId: role?.organizationId
      ? String(role.organizationId)
      : (currentOrganization ? String(currentOrganization.id) : ''),
  }));
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<Set<number>>(
    () => new Set(role?.permissionIds ?? []),
  );
  const [error, setError] = useState<string | null>(null);
  const allowSubmit = useSubmitGuard();

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, ApiPermissionResp[]>();
    for (const permission of permissionIndex.data ?? []) {
      const prefix = permission.code.includes(':')
        ? permission.code.slice(0, permission.code.indexOf(':'))
        : permission.code;
      const list = groups.get(prefix) ?? [];
      list.push(permission);
      groups.set(prefix, list);
    }
    return [...groups.entries()].sort(([left], [right]) => left.localeCompare(right));
  }, [permissionIndex.data]);

  const selectedPermissions = useMemo(
    () =>
      [...selectedPermissionIds]
        .sort((left, right) => left - right)
        .map((id) => ({ id, permission: permissionIndex.byId.get(id) })),
    [permissionIndex.byId, selectedPermissionIds],
  );

  const save = useMutation({
    mutationFn: () => {
      const name = draft.name.trim();
      const code = draft.code.trim();
      const permissionIds = [...selectedPermissionIds].sort((left, right) => left - right);
      const description = draft.description.trim();
      const organizationId = currentOrganization?.id ?? null;

      if (role) {
        return updateRole(role.id, {
          name,
          description,
          status: isSystemRole ? role.status : draft.status,
          organizationId: role.organizationId ?? organizationId,
          permissionIds: isSystemRole ? [...role.permissionIds] : permissionIds,
        });
      }
      return createRole({
        name,
        code,
        description,
        status: draft.status,
        organizationId,
        permissionIds,
      });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(roleKeys.detail(saved.id), saved);
      void queryClient.invalidateQueries({ queryKey: roleKeys.all });
      notify(role ? `角色「${saved.name}」已更新。` : `角色「${saved.name}」已创建。`);
      onClose();
    },
    onError: (cause: unknown) => {
      setError(describeApiError(cause, '角色保存失败，请稍后重试。'));
    },
  });

  function validateDraft(): string | null {
    if (!draft.name.trim()) return '请输入角色名称。';
    if (!role && !draft.code.trim()) return '请输入角色编码。';
    if (!role && !/^[A-Za-z0-9:_-]+$/.test(draft.code.trim())) {
      return '角色编码只能包含字母、数字、冒号、下划线和短横线。';
    }
    if (!currentOrganization) return '请先选择一个组织或全局域。';
    return null;
  }

  function handleSubmit() {
    if (save.isPending) return;
    const localError = validateDraft();
    if (localError) {
      setError(localError);
      return;
    }
    if (!allowSubmit()) return;
    setError(null);
    save.mutate();
  }

  function togglePermission(id: number, checked: boolean) {
    setSelectedPermissionIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Dialog
      open
      onClose={save.isPending ? undefined : onClose}
      maxWidth='md'
      fullWidth
      aria-labelledby='role-dialog-title'
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <DialogTitle id='role-dialog-title'>{role ? '编辑角色' : '新增角色'}</DialogTitle>
        <DialogContent>
          <Stack sx={{ gap: 2.5, pt: 1 }}>
            {error && (
              <Alert severity='error' role='alert'>
                {error}
              </Alert>
            )}

            {isSystemRole && (
              <Alert severity='info'>
                系统内置角色仅支持修改名称和描述，启用状态与绑定权限保持不可变。
              </Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
              <TextField
                label='角色名称'
                required
                autoFocus
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                slotProps={{ htmlInput: { maxLength: 64 } }}
                fullWidth
              />
              <TextField
                label='角色编码'
                required={!role}
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                disabled={Boolean(role)}
                helperText={role ? '角色编码创建后不可修改' : codePrefix ? '输入角色短码，例如 editor' : '例如 role_editor'}
                slotProps={{
                  htmlInput: { maxLength: 64 },
                  input: {
                    startAdornment: codePrefix ? (
                      <InputAdornment position='start' sx={{ maxWidth: '55%' }}>
                        <Typography variant='body2' noWrap title={codePrefix}>{codePrefix}</Typography>
                      </InputAdornment>
                    ) : undefined,
                  },
                }}
                fullWidth
              />
            </Stack>

            <TextField
              label='描述'
              value={draft.description}
              onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              multiline
              minRows={2}
              slotProps={{ htmlInput: { maxLength: 512 } }}
            />

            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
              <TextField
                select
                label='所属域'
                value={draft.organizationId}
                disabled
                helperText='角色固定归属当前组织'
                fullWidth
              >
                <MenuItem value={draft.organizationId}>
                  {currentOrganization?.name ?? '未选择组织'}
                </MenuItem>
              </TextField>
              <TextField
                select
                label='状态'
                value={draft.status}
                disabled={isSystemRole}
                onChange={(event) =>
                  setDraft({ ...draft, status: event.target.value as EnableStatus })
                }
                helperText={isSystemRole ? '系统内置角色状态不可修改' : '禁用角色不参与鉴权，其权限保持不变'}
                fullWidth
              >
                <MenuItem value='ENABLED'>启用</MenuItem>
                <MenuItem value='DISABLED'>禁用</MenuItem>
              </TextField>
            </Stack>

            <Divider />

            <Box>
              <Stack
                direction='row'
                sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 1 }}
              >
                <Box>
                  <Typography variant='subtitle1'>绑定权限</Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                    {isSystemRole
                      ? `已绑定 ${selectedPermissionIds.size} 项权限 · 系统内置角色的权限列表不可修改`
                      : `已选择 ${selectedPermissionIds.size} 项 · 权限名称来自缓存中的权限清单`}
                  </Typography>
                </Box>
                <Stack direction='row' sx={{ gap: 1 }}>
                  <Button
                    size='small'
                    disabled={isSystemRole}
                    onClick={() =>
                      setSelectedPermissionIds(
                        new Set((permissionIndex.data ?? []).map((permission) => permission.id)),
                      )
                    }
                  >
                    全选
                  </Button>
                  <Button size='small' disabled={isSystemRole} onClick={() => setSelectedPermissionIds(new Set())}>
                    清空
                  </Button>
                </Stack>
              </Stack>

              {selectedPermissions.length > 0 && (
                <Stack direction='row' sx={{ gap: 0.7, flexWrap: 'wrap', mb: 1.5 }}>
                  {selectedPermissions.map(({ id, permission }) => (
                    <Chip
                      key={id}
                      size='small'
                      variant='outlined'
                      color='primary'
                      label={permission?.name ?? `权限 #${id}`}
                      onDelete={isSystemRole ? undefined : () => setSelectedPermissionIds((current) => {
                        const next = new Set(current);
                        next.delete(id);
                        return next;
                      })}
                    />
                  ))}
                </Stack>
              )}

              <Box
                sx={{
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 2,
                  p: 1.5,
                  maxHeight: 320,
                  overflowY: 'auto',
                }}
              >
                {permissionIndex.isPending ? (
                  <Stack sx={{ alignItems: 'center', gap: 1, py: 4 }}>
                    <CircularProgress size={22} />
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                      正在加载权限清单…
                    </Typography>
                  </Stack>
                ) : groupedPermissions.length === 0 ? (
                  <Typography variant='body2' sx={{ color: 'text.secondary', py: 3, textAlign: 'center' }}>
                    暂无可用权限。
                  </Typography>
                ) : (
                  groupedPermissions.map(([prefix, permissions]) => (
                    <Box key={prefix} sx={{ mb: 1.5 }}>
                      <Typography variant='overline' sx={{ color: 'text.secondary' }}>
                        {prefix}
                      </Typography>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                          columnGap: 2,
                        }}
                      >
                        {permissions.map((permission) => (
                          <FormControlLabel
                            key={permission.id}
                            control={
                              <Checkbox
                                size='small'
                                disabled={isSystemRole}
                                checked={selectedPermissionIds.has(permission.id)}
                                onChange={(event) =>
                                  togglePermission(permission.id, event.target.checked)
                                }
                              />
                            }
                            label={
                              <Stack direction='row' sx={{ alignItems: 'center', gap: 0.8 }}>
                                <Typography variant='body2'>{permission.name}</Typography>
                              </Stack>
                            }
                          />
                        ))}
                      </Box>
                    </Box>
                  ))
                )}
              </Box>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={save.isPending}>
            取消
          </Button>
          <ActionButton
            type='submit'
            variant='contained'
            icon={<SaveOutlined />}
            loading={save.isPending}
            loadingLabel='保存中…'
          >
            {role ? '保存角色' : '创建角色'}
          </ActionButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
