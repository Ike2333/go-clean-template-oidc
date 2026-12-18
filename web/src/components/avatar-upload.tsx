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
  const notify = useFeedback();
  async function refreshProfile(message: string) {
    try {
      await onChanged();
      notify(message);
    } catch {
      notify(`${message}获取最新资料失败，请刷新页面。`);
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
        await refreshProfile('头像已更新。');
      }}
      onRemove={async () => {
        await removeAvatar();
        await refreshProfile('头像已移除。');
      }}
    />
  );
}
