import { translate as tr, useTranslation } from '../../i18n';
import { passwordError as validateNewPassword } from '../../lib/password';
import { useEffect, useState } from 'react';
import type { SyntheticEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Divider,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import SaveOutlined from '@mui/icons-material/SaveOutlined';
import { PageHeader } from '../../components/page-header';
import { SectionCard } from '../../components/section-card';
import { PasswordField } from '../../components/password-field';
import { AvatarUpload } from '../../components/avatar-upload';
import { ActionButton } from '../../components/action-button';
import { FormErrorSlot } from '../../components/form-error-slot';
import { useFeedback } from '../../components/feedback';
import { useSubmitGuard } from '../../hooks/use-action-cooldown';
import { useAuth } from '../../auth/auth-context';
import { describeApiError } from '../../lib/error-messages';
import type { MeResp } from '../../lib/api-types';

interface ProfileDraft {
  alias: string;
  email: string;
  profile: string;
}

interface PasswordDraft {
  originalPwd: string;
  newPwd: string;
  confirmPwd: string;
}

type TabKey = 'profile' | 'password';

function draftFrom(user: MeResp): ProfileDraft {
  return {
    alias: user.alias ?? '',
    email: user.email ?? '',
    profile: user.profile ?? '',
  };
}

function profileError(error: unknown): string {
  return describeApiError(error, {
    fallback: tr('保存失败，请稍后重试。'),
    method: 'PUT',
    path: '/v1/me',
  });
}

function passwordError(error: unknown): string {
  return describeApiError(error, {
    fallback: tr('密码修改失败，请稍后重试。'),
    method: 'POST',
    path: '/v1/me',
  });
}

function formatTab(value: string | null): TabKey {
  return value === 'password' ? 'password' : 'profile';
}

export default function ProfilePage() {
  const t = useTranslation();
  const { user, reloadUser, updateProfile, changePassword } = useAuth();
  const notify = useFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = formatTab(searchParams.get('tab'));
  const [draft, setDraft] = useState<ProfileDraft>(() => (user ? draftFrom(user) : { alias: '', email: '', profile: '' }));
  const [profileState, setProfileState] = useState<{ saving: boolean; error: string | null }>({
    saving: false,
    error: null,
  });
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordDraft, setPasswordDraft] = useState<PasswordDraft>({
    originalPwd: '',
    newPwd: '',
    confirmPwd: '',
  });
  const [passwordErrors, setPasswordErrors] = useState<Partial<Record<keyof PasswordDraft, string>>>({});
  const [passwordState, setPasswordState] = useState<{ saving: boolean; error: string | null }>({
    saving: false,
    error: null,
  });
  const allowProfileSubmit = useSubmitGuard();
  const allowPasswordSubmit = useSubmitGuard();

  const { id: userId, alias, email, profile } = user ?? {};
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- mirror updated server data into the editable draft
    if (userId) setDraft({ alias: alias ?? '', email: email ?? '', profile: profile ?? '' });
  }, [userId, alias, email, profile]);

  const original = user ? draftFrom(user) : null;
  const dirty =
    original !== null &&
    (draft.alias !== original.alias ||
      draft.email !== original.email ||
      draft.profile !== original.profile);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!user || !original) return null;

  function switchTab(next: TabKey) {
    setSearchParams(next === 'password' ? { tab: 'password' } : {});
  }

  async function handleProfileSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (profileState.saving) return;
    setEmailError(null);

    if (draft.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim())) {
      setEmailError(t('请输入有效的邮箱地址。'));
      return;
    }
    if (!allowProfileSubmit()) return;

    setProfileState({ saving: true, error: null });
    try {
      await updateProfile({
        alias: draft.alias.trim() || null,
        email: draft.email.trim() || null,
        profile: draft.profile.trim() || null,
      });
      notify(t('个人资料已保存。'));
      setProfileState({ saving: false, error: null });
    } catch (error) {
      setProfileState({ saving: false, error: profileError(error) });
    }
  }

  function validatePassword(): boolean {
    const next: Partial<Record<keyof PasswordDraft, string>> = {};
    if (!passwordDraft.originalPwd) next.originalPwd = t('请输入当前密码。');
    const message = validateNewPassword(passwordDraft.newPwd, t('新密码'));
    if (message) next.newPwd = message;
    if (passwordDraft.confirmPwd !== passwordDraft.newPwd) next.confirmPwd = t('两次输入的新密码不一致。');
    setPasswordErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handlePasswordSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordState.saving) return;
    if (!validatePassword()) return;
    if (!allowPasswordSubmit()) return;

    setPasswordState({ saving: true, error: null });
    try {
      await changePassword({
        originalPwd: passwordDraft.originalPwd,
        newPwd: passwordDraft.newPwd,
      });
      setPasswordDraft({ originalPwd: '', newPwd: '', confirmPwd: '' });
      setPasswordErrors({});
      setPasswordState({ saving: false, error: null });
      notify(t('密码已更新，请重新登录。'));
    } catch (error) {
      setPasswordState({ saving: false, error: passwordError(error) });
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('账号')}
        title={t('个人资料')}
        description={t('管理你的昵称、联系方式与头像。上传成功后头像立即更新。')}
      />

      <Tabs
        value={tab}
        onChange={(_, value: TabKey) => switchTab(value)}
        aria-label={t('个人资料分区')}
        sx={{ mb: 3, borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Tab value='profile' label={t('个人资料')} />
        <Tab value='password' label={t('修改密码')} />
      </Tabs>

      {user.isDefaultPassword && (
        <Alert severity='warning' sx={{ mb: 2.5, maxWidth: 960 }}>
          {t('当前账号仍在使用初始化密码。修改密码后，服务端会自动清除默认密码标记，下次启动不会再次重置。')}
        </Alert>
      )}

      <Box sx={{ maxWidth: 960 }}>
        {tab === 'profile' ? (
          <SectionCard title={t('基本信息')} description={t('这些内容会展示在控制台的账号卡片中。')}>
            <FormErrorSlot error={profileState.error} />
            <AvatarUpload
              value={user.avatar}
              name={draft.alias.trim() || user.username}
              disabled={profileState.saving}
              onChanged={reloadUser}
            />
            <Divider sx={{ my: 3 }} />
            <Box
              component='form'
              onSubmit={(event) => void handleProfileSubmit(event)}
              noValidate
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                gap: 2.5,
              }}
            >
              <TextField
                label={t('用户名')}
                value={user.username}
                disabled
                slotProps={{
                  input: { readOnly: true },
                  htmlInput: { tabIndex: -1, 'aria-readonly': true },
                }}
                sx={{ userSelect: 'none' }}
                helperText={t('用户名由注册时确定，暂时不能修改。')}
              />
              <TextField
                label={t('昵称')}
                name='alias'
                value={draft.alias}
                onChange={(event) => setDraft({ ...draft, alias: event.target.value })}
                autoComplete='nickname'
                slotProps={{ htmlInput: { maxLength: 128 } }}
              />
              <TextField
                label={t('邮箱')}
                name='email'
                type='email'
                value={draft.email}
                onChange={(event) => {
                  setDraft({ ...draft, email: event.target.value });
                  if (emailError) setEmailError(null);
                }}
                autoComplete='email'
                spellCheck={false}
                error={Boolean(emailError)}
                helperText={emailError ?? t('用于接收通知或找回账号。')}
                slotProps={{ htmlInput: { maxLength: 256 } }}
              />
              <TextField
                label={t('个人简介')}
                name='profile'
                value={draft.profile}
                onChange={(event) => setDraft({ ...draft, profile: event.target.value })}
                multiline
                minRows={4}
                autoComplete='off'
                slotProps={{ htmlInput: { maxLength: 512 } }}
                sx={{ gridColumn: '1 / -1' }}
              />
              <Stack
                direction='row'
                sx={{ gridColumn: '1 / -1', justifyContent: 'flex-end', gap: 1, flexWrap: 'wrap' }}
              >
                <Button
                  variant='outlined'
                  onClick={() => setDraft(original)}
                  disabled={!dirty || profileState.saving}
                >
                  {t('放弃修改')}
                </Button>
                <ActionButton
                  variant='contained'
                  type='submit'
                  icon={<SaveOutlined />}
                  loading={profileState.saving}
                  loadingLabel={t('保存中…')}
                  disabled={!dirty}
                >
                  {t('保存资料')}
                </ActionButton>
              </Stack>
            </Box>
            <Divider sx={{ my: 3 }} />
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
              {t('接口：PUT /v1/me · 若返回 403，说明当前角色缺少该接口权限，请联系管理员。')}
            </Typography>
          </SectionCard>
        ) : (
          <SectionCard title={t('修改密码')} description={t('验证当前密码后设置新密码。')}>
            <FormErrorSlot error={passwordState.error} />
            <Box
              component='form'
              onSubmit={(event) => void handlePasswordSubmit(event)}
              noValidate
              sx={{ display: 'grid', gap: 2.5, maxWidth: 520 }}
            >
              <PasswordField
                label={t('当前密码')}
                name='originalPwd'
                value={passwordDraft.originalPwd}
                onChange={(event) => setPasswordDraft({ ...passwordDraft, originalPwd: event.target.value })}
                autoComplete='current-password'
                required
                error={Boolean(passwordErrors.originalPwd)}
                helperText={passwordErrors.originalPwd ?? t('请输入当前登录密码。')}
              />
              <PasswordField
                label={t('新密码')}
                name='newPwd'
                value={passwordDraft.newPwd}
                onChange={(event) => setPasswordDraft({ ...passwordDraft, newPwd: event.target.value })}
                autoComplete='new-password'
                required
                error={Boolean(passwordErrors.newPwd)}
                helperText={passwordErrors.newPwd ?? t('至少 8 个字符，最多 72 个 UTF-8 字节。')}
              />
              <PasswordField
                label={t('确认新密码')}
                name='confirmPwd'
                value={passwordDraft.confirmPwd}
                onChange={(event) => setPasswordDraft({ ...passwordDraft, confirmPwd: event.target.value })}
                autoComplete='new-password'
                required
                error={Boolean(passwordErrors.confirmPwd)}
                helperText={passwordErrors.confirmPwd ?? t('再次输入新密码。')}
              />
              <Stack direction='row' sx={{ justifyContent: 'flex-end', gap: 1 }}>
                <Button
                  variant='outlined'
                  onClick={() => {
                    setPasswordDraft({ originalPwd: '', newPwd: '', confirmPwd: '' });
                    setPasswordErrors({});
                    setPasswordState({ saving: false, error: null });
                  }}
                  disabled={passwordState.saving}
                >
                  {t('清空')}
                </Button>
                <ActionButton
                  variant='contained'
                  type='submit'
                  icon={<SaveOutlined />}
                  loading={passwordState.saving}
                  loadingLabel={t('提交中…')}
                >
                  {t('修改密码')}
                </ActionButton>
              </Stack>
            </Box>
            <Divider sx={{ my: 3 }} />
            <Typography variant='caption' sx={{ color: 'text.secondary' }}>
              {t('接口：POST /v1/me · 密码修改后，所有既有会话会立即失效，需要重新登录。')}
            </Typography>
          </SectionCard>
        )}
      </Box>
    </>
  );
}
