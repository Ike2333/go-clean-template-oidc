import { useTranslation } from '../i18n';
import { removeAvatar, uploadAvatar } from '../lib/api';
import { useFeedback } from './feedback';
import { ImageUpload } from './image-upload';

export function AvatarUpload({ value, name, size = 96, disabled, onChanged }: {
  value: string | null;
  name: string;
  size?: number;
  disabled?: boolean;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslation();
  const notify = useFeedback();
  async function refreshProfile(message: string) {
    try {
      await onChanged();
      notify(message);
    } catch {
      notify(t('{message}获取最新资料失败，请刷新页面。', { message }));
    }
  }

  return (
    <ImageUpload
      kind='avatar'
      value={value}
      name={name}
      size={size}
      disabled={disabled}
      onUpload={async (blob) => {
        await uploadAvatar(blob);
        await refreshProfile(t('头像已更新。'));
      }}
      onRemove={async () => {
        await removeAvatar();
        await refreshProfile(t('头像已移除。'));
      }}
    />
  );
}
