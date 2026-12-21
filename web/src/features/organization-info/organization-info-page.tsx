import { translate as tr, useTranslation } from '../../i18n';
import { useEffect, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Box,
  Button,
  Chip,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import PublicRounded from '@mui/icons-material/PublicRounded';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { ActionButton } from '../../components/action-button';
import { EmptyState } from '../../components/empty-state';
import { FormErrorSlot } from '../../components/form-error-slot';
import { ImagePreviewDialog } from '../../components/image-preview-dialog';
import { ImageUpload } from '../../components/image-upload';
import { OrganizationAvatar } from '../../components/organization-avatar';
import { StatusChip } from '../../components/status-chip';
import { useFeedback } from '../../components/feedback';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import { useAuth } from '../../auth/auth-context';
import { removeOrganizationLogo, updateOrganization, uploadOrganizationLogo } from '../../lib/api';
import { describeApiError } from '../../lib/error-messages';
import type { OrganizationBrief } from '../../lib/api-types';
import { can, PERMISSIONS } from '../../lib/permissions';

interface OrganizationInfoDraft {
  name: string;
  description: string;
}

function draftFrom(organization: OrganizationBrief): OrganizationInfoDraft {
  return {
    name: organization.name ?? '',
    description: organization.description ?? '',
  };
}

function saveErrorMessage(error: unknown): string {
  return describeApiError(error, {
    fallback: tr('组织信息保存失败，请稍后重试。'),
    method: 'PUT',
    path: '/v1/organization',
  });
}

export default function OrganizationInfoPage() {
  const t = useTranslation();
  const { user, reloadUser } = useAuth();
  const queryClient = useQueryClient();
  const notify = useFeedback();
  const currentOrganization = user?.currentOrganization ?? null;
  const [draft, setDraft] = useState<OrganizationInfoDraft>(() =>
    currentOrganization ? draftFrom(currentOrganization) : { name: '', description: '' },
  );
  const [nameError, setNameError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<{ saving: boolean; error: string | null }>({
    saving: false,
    error: null,
  });
  const [previewOpen, setPreviewOpen] = useState(false);
  const allowSubmit = useSubmitGuard();

  const orgId = currentOrganization?.id ?? null;
  const orgName = currentOrganization?.name ?? '';
  const orgDescription = currentOrganization?.description ?? '';
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- sync editable draft with active organization changes
    setDraft({ name: orgName, description: orgDescription });
    setNameError(null);
    setSaveState({ saving: false, error: null });
    setPreviewOpen(false);
  }, [orgId, orgName, orgDescription]);

  const isGlobal = currentOrganization?.code === 'global';
  const grants = user?.privilegedGrants ?? [];
  const canEdit =
    currentOrganization !== null &&
    can(user, PERMISSIONS.organizationModify) &&
    (!isGlobal || Boolean(user?.superAdmin) || (Boolean(user?.privileged) && grants.includes(PERMISSIONS.organizationModify)));

  const original = currentOrganization ? draftFrom(currentOrganization) : null;
  const dirty =
    canEdit &&
    original !== null &&
    (draft.name !== original.name || draft.description !== original.description);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!user) return null;

  if (!currentOrganization || !original) {
    return (
      <>
        <PageHeader
          eyebrow={t('组织')}
          title={t('组织信息')}
          description={t('查看当前组织的基本信息。')}
        />
        <Box sx={{ maxWidth: 960 }}>
          <SectionCard>
            <EmptyState
              title={t('尚未加入任何组织')}
              description={t('当前账号未绑定任何组织角色，暂无法查看组织信息。请联系管理员分配组织角色。')}
            />
          </SectionCard>
        </Box>
      </>
    );
  }

  const organization = currentOrganization;
  const fallbackIcon = isGlobal ? <PublicRounded sx={{ width: '55%', height: '55%' }} /> : undefined;

  async function refreshOrganizationData() {
    await reloadUser();
    void queryClient.invalidateQueries({ queryKey: ['organizations'] });
  }

  async function handleUploadLogo(blob: Blob) {
    await uploadOrganizationLogo(organization.id, blob);
    await refreshOrganizationData();
    notify(t('组织 Logo 已更新。'));
  }

  async function handleRemoveLogo() {
    await removeOrganizationLogo(organization.id);
    await refreshOrganizationData();
    notify(t('组织 Logo 已移除。'));
  }

  async function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit || saveState.saving) return;
    setNameError(null);

    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setNameError(t('请输入组织名称。'));
      return;
    }
    if (!allowSubmit()) return;

    setSaveState({ saving: true, error: null });
    try {
      await updateOrganization(organization.id, {
        name: trimmedName,
        description: draft.description.trim() || null,
      });
      await refreshOrganizationData();
      notify(t('组织信息已保存。'));
      setSaveState({ saving: false, error: null });
    } catch (error) {
      setSaveState({ saving: false, error: saveErrorMessage(error) });
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('组织')}
        title={t('组织信息')}
        description={
          canEdit
            ? t('维护当前组织的名称、Logo 与组织简介。Logo 上传成功后立即更新。')
            : t('查看当前组织的名称、Logo 与组织简介。')
        }
      />

      <Box sx={{ maxWidth: 960 }}>
        <SectionCard
          title={t('基本信息')}
          description={
            canEdit
              ? t('这些内容会展示在控制台的组织切换器与组织列表中。')
              : t('以下为当前组织的基本信息，如需修改请联系具备组织编辑权限的管理员。')
          }
          action={
            <Stack direction='row' sx={{ alignItems: 'center', gap: 0.8, flexShrink: 0 }}>
              {isGlobal && (
                <Chip size='small' color='warning' variant='outlined' label={t('系统组织')} />
              )}
              <StatusChip
                label={organization.status === 'ENABLED' ? t('已启用') : t('已禁用')}
                tone={organization.status === 'ENABLED' ? 'success' : 'error'}
              />
            </Stack>
          }
        >
          {canEdit ? (
            <>
              <FormErrorSlot error={saveState.error} />
              <ImageUpload
                kind='logo'
                size={88}
                value={organization.logo}
                name={draft.name.trim() || organization.name}
                fallback={fallbackIcon}
                hint={t('点击图片上传或移除当前组织 Logo，确认后立即生效。')}
                disabled={saveState.saving}
                onUpload={handleUploadLogo}
                onRemove={handleRemoveLogo}
              />
              <Divider sx={{ my: 3 }} />
              <Box
                component='form'
                onSubmit={(event) => void handleSubmit(event)}
                noValidate
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2.5,
                }}
              >
                <TextField
                  label={t('组织编码')}
                  value={organization.code}
                  disabled
                  slotProps={{
                    input: { readOnly: true },
                    htmlInput: { tabIndex: -1, 'aria-readonly': true },
                  }}
                  sx={{ userSelect: 'none' }}
                  helperText={t('组织编码创建后不可修改。')}
                />
                <TextField
                  label={t('组织名称')}
                  name='name'
                  required
                  value={draft.name}
                  onChange={(event) => {
                    setDraft({ ...draft, name: event.target.value });
                    if (nameError) setNameError(null);
                  }}
                  error={Boolean(nameError)}
                  helperText={nameError ?? t('将展示在组织切换器与组织列表中。')}
                  slotProps={{ htmlInput: { maxLength: 128 } }}
                />
                <TextField
                  label={t('组织简介')}
                  name='description'
                  value={draft.description}
                  onChange={(event) => setDraft({ ...draft, description: event.target.value })}
                  multiline
                  minRows={4}
                  autoComplete='off'
                  placeholder={t('介绍当前组织的职责、业务范围或备注信息…')}
                  slotProps={{ htmlInput: { maxLength: 512 } }}
                  sx={{ gridColumn: '1 / -1' }}
                />
                <Stack
                  direction='row'
                  sx={{ gridColumn: '1 / -1', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}
                >
                  <Button
                    variant='outlined'
                    onClick={() => {
                      setDraft(original);
                      setNameError(null);
                      setSaveState({ saving: false, error: null });
                    }}
                    disabled={!dirty || saveState.saving}
                  >
                    {t('放弃修改')}
                  </Button>
                  <ActionButton
                    variant='contained'
                    type='submit'
                    icon={<SaveOutlined />}
                    loading={saveState.saving}
                    loadingLabel={t('保存中…')}
                    disabled={!dirty}
                  >
                    {t('保存信息')}
                  </ActionButton>
                </Stack>
              </Box>
              <Divider sx={{ my: 3 }} />
              <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                {isGlobal
                  ? t('接口：PUT /v1/organization/{id} · 系统默认组织仅支持修改名称、Logo 与简介，状态与层级保持不可变。')
                  : t('接口：PUT /v1/organization/{id} · 组织编码创建后不可修改，Logo 上传成功后立即更新。')}
              </Typography>
            </>
          ) : (
            <>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2.5 }}
              >
                <OrganizationAvatar
                  variant='rounded'
                  logo={organization.logo}
                  alt={organization.name}
                  fallback={fallbackIcon}
                  sx={{
                    width: 88,
                    height: 88,
                    borderRadius: 1,
                    border: '1px solid',
                    borderColor: 'divider',
                    bgcolor: 'primary.main',
                    color: 'primary.contrastText',
                  }}
                />
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant='subtitle1'>{t('组织 Logo')}</Typography>
                  <Typography variant='body2' sx={{ color: 'text.secondary', mt: 0.4 }}>
                    {organization.logo ? t('当前组织的标识图片。') : t('当前组织暂未设置 Logo。')}
                  </Typography>
                  {organization.logo && (
                    <Button
                      size='small'
                      aria-label={t('预览组织 Logo 大图')}
                      onClick={() => setPreviewOpen(true)}
                      sx={{ mt: 0.5 }}
                    >
                      {t('预览大图')}
                    </Button>
                  )}
                </Box>
              </Stack>

              <Divider sx={{ my: 3 }} />

              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                  gap: 2.5,
                }}
              >
                <Box>
                  <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                    {t('组织编码')}
                  </Typography>
                  <Typography
                    variant='body1'
                    sx={{ fontFamily: 'ui-monospace, Consolas, monospace', color: 'text.primary' }}
                  >
                    {organization.code}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                    {t('组织名称')}
                  </Typography>
                  <Typography variant='body1' sx={{ fontWeight: 550 }}>
                    {organization.name}
                  </Typography>
                </Box>
                <Box sx={{ gridColumn: '1 / -1' }}>
                  <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mb: 0.5 }}>
                    {t('组织简介')}
                  </Typography>
                  <Typography
                    variant='body1'
                    sx={{
                      color: organization.description?.trim() ? 'text.primary' : 'text.secondary',
                      whiteSpace: 'pre-wrap',
                    }}
                  >
                    {organization.description?.trim() || t('暂未填写组织简介。')}
                  </Typography>
                </Box>
              </Box>

              <Divider sx={{ my: 3 }} />
              <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                {t('当前账号仅支持查看组织信息；如需编辑名称、Logo 或简介，请联系管理员授予组织修改权限。')}
              </Typography>

              {previewOpen && organization.logo && (
                <ImagePreviewDialog
                  imageUrl={organization.logo}
                  alt={`${organization.name} Logo`}
                  onClose={() => setPreviewOpen(false)}
                />
              )}
            </>
          )}
        </SectionCard>
      </Box>
    </>
  );
}
