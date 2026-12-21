import { useTranslation } from '../../i18n';
import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { ActionButton } from '../../components/action-button';
import { useFeedback } from '../../components/feedback';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import { createOrganization, updateOrganization } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { OrganizationResp, OrganizationTreeNode } from '../../lib/api-types';
import { useAuth } from '../../auth/auth-context';
import { findOrganizationBranch, organizationKeys, useOrganizationTree } from './organizations-query';

interface ParentOption {
  id: number;
  label: string;
}

interface OrganizationDraft {
  name: string;
  code: string;
  parentId: string;
}

function flattenTree(
  nodes: OrganizationTreeNode[],
  excludedId: number | null,
  depth = 0,
): ParentOption[] {
  const options: ParentOption[] = [];
  for (const node of nodes) {
    if (node.code === 'global' || node.id === excludedId) continue;
    options.push({ id: node.id, label: `${'— '.repeat(depth)}${node.name}` });
    options.push(...flattenTree(node.children, excludedId, depth + 1));
  }
  return options;
}

export function OrganizationDialog({
  organization,
  canChooseParent,
  parentScopeRoot,
  onClose,
}: {
  organization: OrganizationResp | null;
  canChooseParent: boolean;
  parentScopeRoot: number | null;
  onClose: () => void;
}) {
  const t = useTranslation();
  const notify = useFeedback();
  const queryClient = useQueryClient();
  const { reloadUser } = useAuth();
  const tree = useOrganizationTree(canChooseParent);
  const [draft, setDraft] = useState<OrganizationDraft>(() => ({
    name: organization?.name ?? '',
    code: organization?.code ?? '',
    parentId: String(organization ? (organization.parentId ?? '') : (parentScopeRoot ?? '')),
  }));
  const [error, setError] = useState<string | null>(null);
  const allowSubmit = useSubmitGuard();

  const parentOptions = useMemo(() => {
    const nodes = tree.data ?? [];
    const branch = parentScopeRoot === null ? undefined : findOrganizationBranch(nodes, parentScopeRoot);
    const parents = flattenTree(parentScopeRoot === null ? nodes : branch ? [branch] : [], organization?.id ?? null);
    if (parentScopeRoot !== null && !organization && !parents.some((parent) => parent.id === parentScopeRoot)) {
      return [{ id: parentScopeRoot, label: t('当前组织') }];
    }
    return parents;
  }, [tree.data, organization, parentScopeRoot, t]);

  function refreshOrganizations() {
    void queryClient.invalidateQueries({ queryKey: organizationKeys.all });
    void reloadUser().catch(() => undefined);
  }

  const save = useMutation({
    mutationFn: () => {
      const name = draft.name.trim();
      const code = draft.code.trim();
      const parentId = draft.parentId ? Number(draft.parentId) : null;
      return organization
        ? updateOrganization(organization.id, {
          name,
          ...(canChooseParent && parentId !== organization.parentId ? { parentId } : {}),
        })
        : createOrganization({ name, code, parentId });
    },
    onSuccess: (saved) => {
      refreshOrganizations();
      notify(organization ? t('组织「{name}」已更新。', { name: saved.name }) : t('组织「{name}」已创建。', { name: saved.name }));
      onClose();
    },
    onError: (cause: unknown) => {
      setError(describeApiError(cause, t('组织保存失败，请稍后重试。')));
    },
  });

  function validateDraft(): string | null {
    if (!draft.name.trim()) return t('请输入组织名称。');
    if (!organization && !draft.code.trim()) return t('请输入组织编码。');
    if (!organization && draft.code.trim() === 'global') return t('global 是全局域的保留编码。');
    if (!organization && !/^[A-Za-z0-9:_-]+$/.test(draft.code.trim())) {
      return t('组织编码只能包含字母、数字、冒号、下划线和短横线。');
    }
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

  return (
    <Dialog
      open
      onClose={save.isPending ? undefined : onClose}
      maxWidth='sm'
      fullWidth
      aria-labelledby='organization-dialog-title'
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          handleSubmit();
        }}
      >
        <DialogTitle id='organization-dialog-title'>
          {organization ? t('编辑组织') : t('新增组织')}
        </DialogTitle>
        <DialogContent>
          <Stack sx={{ gap: 2.5, pt: 1 }}>
            {error && (
              <Alert severity='error' role='alert'>
                {error}
              </Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 2 }}>
              <TextField
                label={t('组织名称')}
                required
                autoFocus
                value={draft.name}
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                slotProps={{ htmlInput: { maxLength: 128 } }}
                fullWidth
              />
              <TextField
                label={t('组织编码')}
                required={!organization}
                value={draft.code}
                onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                disabled={Boolean(organization)}
                helperText={
                  organization
                    ? t('组织编码创建后不可修改')
                    : t('例如 acme。系统保留编码 global')
                }
                slotProps={{ htmlInput: { maxLength: 64 } }}
                fullWidth
              />
            </Stack>

            {canChooseParent && (
              <TextField
                select
                label={t('上级组织')}
                value={draft.parentId}
                onChange={(event) => setDraft({ ...draft, parentId: event.target.value })}
                helperText={parentScopeRoot === null ? t('留空表示根组织') : t('请选择当前组织或其下级组织')}
              >
                {parentScopeRoot === null && <MenuItem value=''>{t('根组织（无上级）')}</MenuItem>}
                {parentOptions.map((option) => (
                  <MenuItem key={option.id} value={String(option.id)}>
                    {option.label}
                  </MenuItem>
                ))}
              </TextField>
            )}

            <Box
              sx={{
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                p: 1.5,
                bgcolor: 'action.hover',
              }}
            >
              <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {organization?.code === 'global'
                  ? t('系统默认组织仅支持修改名称、Logo 与简介，其启用状态与层级结构不可变更。Logo 与简介请在「组织信息」页面维护。')
                  : t('组织 Logo、组织简介等详细资料请在切换到目标组织后的「组织信息」页面维护。禁用组织会同时禁用组织内角色；删除组织前必须先清理子组织和角色。')}
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={save.isPending}>
            {t('取消')}
          </Button>
          <ActionButton
            type='submit'
            variant='contained'
            icon={<SaveOutlined />}
            loading={save.isPending}
            loadingLabel={t('保存中…')}
          >
            {organization ? t('保存组织') : t('创建组织')}
          </ActionButton>
        </DialogActions>
      </form>
    </Dialog>
  );
}
