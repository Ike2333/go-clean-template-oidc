import { useTranslation } from '../i18n';
import { useEffect, useId, useRef, useState } from 'react';
import type { ChangeEvent, ReactNode } from 'react';
import { Box, Button, ButtonBase, Menu, MenuItem, Stack, Typography } from '@mui/material';
import { useFeedback } from './feedback';
import { UserAvatar } from './user-avatar';
import { OrganizationAvatar } from './organization-avatar';
import { ImagePreviewDialog } from './image-preview-dialog';
import { AvatarCropDialog } from './avatar-crop-dialog';
import { ConfirmDialog } from './confirm-dialog';
import { describeApiError } from '../lib/error-messages';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function ImageUpload({
  kind,
  value,
  name,
  size,
  hint,
  fallback,
  disabled = false,
  onUpload,
  onRemove,
}: {
  kind: 'avatar' | 'logo';
  value: string | null;
  name: string;
  size: number;
  hint?: string;
  fallback?: ReactNode;
  disabled?: boolean;
  onUpload: (blob: Blob) => Promise<void> | void;
  onRemove: () => Promise<void> | void;
}) {
  const t = useTranslation();
  const isLogo = kind === 'logo';
  const label = isLogo ? t('组织 Logo') : t('头像');
  const menuLabel = isLogo ? t('组织 Logo 操作') : t('头像操作');
  const [previewOpen, setPreviewOpen] = useState(false);
  const notify = useFeedback();
  const inputRef = useRef<HTMLInputElement>(null);
  const objectUrlRef = useRef<string | null>(null);
  const [source, setSource] = useState<{ url: string } | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removing, setRemoving] = useState(false);
  const menuId = useId();

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  function openPicker() {
    setMenuAnchor(null);
    inputRef.current?.click();
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ALLOWED_TYPES.has(file.type)) {
      notify(t('{label}仅支持 JPG、PNG 或 WebP 图片。', { label }));
      return;
    }

    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    const url = URL.createObjectURL(file);
    objectUrlRef.current = url;
    setSource({ url });
  }

  function closeCropDialog() {
    setSource(null);
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }

  async function handleRemove() {
    if (removing) return;
    setRemoving(true);
    try {
      await onRemove();
      setRemoveOpen(false);
    } catch (error) {
      notify(describeApiError(error, t('{label}操作失败，请稍后重试。', { label })));
    } finally {
      setRemoving(false);
    }
  }

  return (
    <>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ alignItems: { xs: 'flex-start', sm: 'center' }, gap: 2.5 }}>
        <ButtonBase
          aria-label={menuLabel}
          aria-haspopup='menu'
          aria-expanded={Boolean(menuAnchor)}
          aria-controls={menuAnchor ? menuId : undefined}
          disabled={disabled || removing}
          onClick={(event) => setMenuAnchor(event.currentTarget)}
          sx={{
            borderRadius: isLogo ? 1 : '50%',
            border: '1px solid',
            borderColor: 'divider',
            '&:focus-visible': { outline: '3px solid', outlineColor: 'primary.main', outlineOffset: 2 },
          }}
        >
          {isLogo
            ? <OrganizationAvatar variant='rounded' logo={value} alt={name} fallback={fallback} sx={{ width: size, height: size }} />
            : <UserAvatar avatar={value} alt={name} sx={{ width: size, height: size }} />}
        </ButtonBase>

        <Box sx={{ minWidth: 0 }}>
          <Typography variant='subtitle1'>{label}</Typography>
          <Typography variant='body2' sx={{ color: 'text.secondary', mt: 0.4 }}>
            {hint ?? t('点击图片选择操作。')}
          </Typography>
          {isLogo && value && (
            <Button size='small' aria-label={t('预览组织 Logo 大图')} onClick={() => setPreviewOpen(true)}>{t('预览大图')}</Button>
          )}
          <Typography variant='caption' sx={{ color: 'text.secondary', display: 'block', mt: 0.4 }}>
            {t('支持 JPG / PNG / WebP，最终保存为不超过 800×800、1MB 的 JPEG。')}
          </Typography>
        </Box>
      </Stack>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={() => setMenuAnchor(null)}
        slotProps={{ list: { id: menuId, 'aria-label': menuLabel } }}
      >
        {value?.trim() && (
          <MenuItem onClick={() => {
            setMenuAnchor(null);
            setRemoveOpen(true);
          }}>
            {t('移除图片')}
          </MenuItem>
        )}
        <MenuItem onClick={openPicker}>{t('上传图片')}</MenuItem>
      </Menu>

      <input
        ref={inputRef}
        type='file'
        accept='image/jpeg,image/png,image/webp'
        hidden
        aria-label={isLogo ? t('选择组织 Logo 图片') : t('选择头像图片')}
        onChange={handleFileChange}
      />

      {source && (
        <AvatarCropDialog
          key={source.url}
          imageUrl={source.url}
          title={isLogo ? t('裁剪组织 Logo') : t('裁剪头像')}
          shape={isLogo ? 'square' : 'circle'}
          onClose={closeCropDialog}
          onUpload={async (blob) => onUpload(blob)}
        />
      )}

      <ConfirmDialog
        open={removeOpen}
        title={t('移除{label}', { label })}
        description={isLogo ? t('确认移除当前组织 Logo 吗？') : t('确认移除当前头像并恢复默认头像吗？')}
        confirmLabel={t('确认移除')}
        confirmColor='error'
        loading={removing}
        onClose={() => setRemoveOpen(false)}
        onConfirm={() => void handleRemove()}
      />
      {isLogo && previewOpen && value && (
        <ImagePreviewDialog imageUrl={value} alt={`${name} Logo`} onClose={() => setPreviewOpen(false)} />
      )}
    </>
  );
}
