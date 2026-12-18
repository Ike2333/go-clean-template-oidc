import { passwordError } from '../../lib/password';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { ActionButton } from '../../components/action-button';
import { UserAvatar } from '../../components/user-avatar';
import { useFeedback } from '../../components/feedback';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import {
  canCheckUsername,
  useUsernameAvailability,
  usernameAvailabilityMessage,
} from '../../hooks/use-username-availability';
import { createUser, updateUser } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { EnableStatus, SysUserResp } from '../../lib/api-types';
import { displayName } from '../../lib/format';
import { useAuth } from '../../auth/auth-context';
import { useRoleOptions, userKeys } from './users-query';

interface RoleOption {
  assignable: boolean;
  id: number;
  name: string;
  code: string;
  organizationId: number | null;
  organizationName: string | null;
}

interface UserDraft {
  username: string;
  password: string;
  alias: string;
  email: string;
  status: EnableStatus;
}

export function UserDialog({ user, onClose }: { user: SysUserResp | null; onClose: () => void }) {
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { user: currentUser } = useAuth();
  const isSelf = user !== null && user.id === currentUser?.id;
  const isSuperAdmin = currentUser?.superAdmin ?? false;
  const isPrivileged = currentUser?.privileged ?? isSuperAdmin;
  const roleOptions = useRoleOptions();
  const currentOrganization = currentUser?.currentOrganization ?? null;
  const isGlobalDomain = currentOrganization?.code === 'global';

  const [draft, setDraft] = useState<UserDraft>(() => ({
    username: user?.username ?? '',
    password: '',
    alias: user?.alias ?? '',
    email: user?.email ?? '',
    status: user?.status ?? 'ENABLED',
  }));
  const [rolesChanged, setRolesChanged] = useState(false);
  const [roles, setRoles] = useState<RoleOption[]>(() =>
    (user?.roles ?? []).filter((role) => role.organizationId === currentOrganization?.id).map((role) => ({
      id: role.id,
      assignable: true,
      name: role.name,
      code: role.code,
      organizationId: role.organizationId,
      organizationName: role.organizationName,
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const allowSubmit = useSubmitGuard();
  const usernameCheck = useUsernameAvailability();
  const usernameHint = !user
    ? usernameAvailabilityMessage(usernameCheck.status, usernameCheck.checkedUsername, draft.username)
    : null;

  const roleChoices = useMemo(() => {
    const byId = new Map<number, RoleOption>();
    for (const role of roleOptions.data?.content ?? []) {
      byId.set(role.id, {
        id: role.id,
        name: role.name,
        code: role.code,
        assignable: role.code === 'role_admin' ? isSuperAdmin : isPrivileged || (role.assignedToCurrentUser && role.status === 'ENABLED'),
        organizationId: role.organizationId,
        organizationName: role.organizationName,
      });
    }
    // 已绑定但不在当前选项页中的角色也要保留, 避免编辑时意外解绑.
    for (const role of roles) {
      if (!byId.has(role.id)) byId.set(role.id, role);
    }
    return [...byId.values()].sort((left, right) => left.id - right.id);
  }, [roleOptions.data, roles, isPrivileged, isSuperAdmin]);

  const roleSuffix = (option: RoleOption) =>
    option.code === 'role_admin'
      ? ' · 系统角色'
      : option.organizationName
        ? ` · ${option.organizationName}`
        : ' · 全局域角色';

  const save = useMutation({
    mutationFn: async () => {
      const username = draft.username.trim();
      const password = draft.password;
      const alias = draft.alias.trim() || null;
      const email = draft.email.trim() || null;
      const roleIds = roles.map((role) => role.id).sort((left, right) => left - right);

      if (user) {
        return updateUser(user.id, {
          alias,
          email,
          // PUT 是全量更新, 未展示的头像/简介必须原样带回, 否则会被清空.
          profile: user.profile,
          status: draft.status,
          ...(!isSelf && rolesChanged ? { roleIds } : {}),
          ...(password ? { password } : {}),
        });
      }
      return createUser({
        username,
        password,
        alias,
        email,
        status: draft.status,
        roleIds,
      });
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: userKeys.all });
      notify(user ? `用户「${saved.username}」已更新。` : `用户「${saved.username}」已创建。`);
      onClose();
    },
    onError: (cause: unknown) => {
      setError(describeApiError(cause, { fallback: '用户保存失败，请稍后重试。', method: user ? 'PUT' : 'POST', path: '/v1/user' }));
    },
  });

  function validateDraft(): string | null {
    const username = draft.username.trim();
    const password = draft.password;
    const email = draft.email.trim();
    if (!user && !username) return '请输入用户名。';
    if (!user && /\s/.test(username)) return '用户名不能包含空白字符。';
    if (!user && username.length > 64) return '用户名最多 64 个字符。';
    if (!user && usernameCheck.status === 'taken' && usernameCheck.checkedUsername === username) {
      return '用户名已被占用，请换一个。';
    }
    if (!user || password) {
      const message = passwordError(password, user ? '重置密码' : '初始密码');
      if (message) return message;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return '请输入有效的邮箱地址。';
    return null;
  }

  async function handleSubmit() {
    if (save.isPending || checkingUsername) return;
    const localError = validateDraft();
    if (localError) {
      setError(localError);
      return;
    }
    if (!allowSubmit()) return;
    setError(null);
    if (!user) {
      setCheckingUsername(true);
      try {
        const availability = await usernameCheck.check(draft.username);
        if (availability && !availability.available) {
          setError('用户名已被占用，请换一个。');
          return;
        }
      } finally {
        setCheckingUsername(false);
      }
    }
    save.mutate();
  }

  return (
    <Dialog
      open
      onClose={save.isPending ? undefined : onClose}
      maxWidth='sm'
      fullWidth
      aria-labelledby='user-dialog-title'
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void handleSubmit();
        }}
      >
        <DialogTitle id='user-dialog-title'>{user ? '编辑用户' : '新增用户'}</DialogTitle>
        <DialogContent>
          <Stack sx={{ gap: 2.5, pt: 1 }}>
            {error && (
              <Alert severity='error' role='alert'>
                {error}
              </Alert>
            )}

            {user && (
              <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5 }}>
                <UserAvatar avatar={user.avatar} alt={displayName(user)} sx={{ width: 42, height: 42 }} />
                <Box>
                  <Typography variant='subtitle1'>{displayName(user)}</Typography>
                  <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                    @{user.username} · 创建于 {user.createdAt.slice(0, 10)}
                  </Typography>
                </Box>
              </Stack>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
              <TextField
                label='用户名'
                required={!user}
                value={draft.username}
                onChange={(event) => {
                  setDraft({ ...draft, username: event.target.value });
                  if (usernameCheck.status !== 'idle' || usernameCheck.checkedUsername !== null) {
                    usernameCheck.reset();
                  }
                  if (error) setError(null);
                }}
                onBlur={() => {
                  if (!user && canCheckUsername(draft.username)) {
                    void usernameCheck.check(draft.username);
                  }
                }}
                disabled={Boolean(user)}
                error={!user && usernameHint?.tone === 'error'}
                helperText={
                  user ? '用户名创建后不可修改' : (usernameHint?.text ?? '不能包含空白字符；失焦后自动检查是否可用。')
                }
                slotProps={{
                  htmlInput: { maxLength: 64 },
                  formHelperText: {
                    'aria-live': 'polite',
                    sx: usernameHint?.tone === 'success' ? { color: 'success.main' } : undefined,
                  },
                }}
                fullWidth
              />
              <TextField
                label={user ? '重置密码（可选）' : '初始密码'}
                required={!user}
                type='password'
                value={draft.password}
                onChange={(event) => setDraft({ ...draft, password: event.target.value })}
                helperText={user ? '留空表示不修改密码' : '至少 8 个字符，最多 72 个 UTF-8 字节。'}
                autoComplete='new-password'
                fullWidth
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
              <TextField
                label='昵称'
                value={draft.alias}
                onChange={(event) => setDraft({ ...draft, alias: event.target.value })}
                slotProps={{ htmlInput: { maxLength: 128 } }}
                fullWidth
              />
              <TextField
                label='邮箱'
                type='email'
                value={draft.email}
                onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                slotProps={{ htmlInput: { maxLength: 256 } }}
                fullWidth
              />
            </Stack>

            <TextField
              select
              label='状态'
              value={draft.status}
              onChange={(event) => setDraft({ ...draft, status: event.target.value as EnableStatus })}
              disabled={isSelf}
              helperText={isSelf ? '不能禁用当前登录账号' : '禁用用户后其 access_token 会立即失效'}
            >
              <MenuItem value='ENABLED'>启用</MenuItem>
              <MenuItem value='DISABLED'>禁用</MenuItem>
            </TextField>

            <Divider />

            <Autocomplete
              multiple
              options={roleChoices}
              value={roles}
              loading={roleOptions.isPending}
              getOptionLabel={(option) => `${option.name}（${option.code}）${roleSuffix(option)}`}
              getOptionDisabled={(option) => !option.assignable}
              isOptionEqualToValue={(option, value) => option.id === value.id}
              onChange={(_, value) => { setRoles(value); setRolesChanged(true); }}
              disabled={isSelf}
              renderValue={(value, getItemProps) =>
                value.map((option, index) => {
                  const { key, ...itemProps } = getItemProps({ index });
                  return (
                    <Chip
                      key={key}
                      label={`${option.name}${roleSuffix(option)}`}
                      size='small'
                      color={option.code === 'role_admin' ? 'warning' : 'default'}
                      {...itemProps}
                    />
                  );
                })
              }
              renderInput={(params) => (
                <TextField
                  {...params}
                  label='绑定角色'
                  placeholder='选择角色'
                  helperText={
                    isSelf
                      ? '任何用户都不允许操作自己的角色列表'
                      : isSuperAdmin
                        ? '超级管理员可以分配任意角色；role_admin 只能单独分配'
                        : isGlobalDomain
                          ? '可从全局组织分配角色'
                          : isPrivileged ? '分配角色后，用户即加入当前组织' : '只能分配自己在当前组织持有的启用角色'
                  }
                />
              )}
            />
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
            loading={save.isPending || checkingUsername}
            loadingLabel={checkingUsername ? '检查用户名…' : '保存中…'}
          >
            {user ? '保存用户' : '创建用户'}
          </ActionButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
