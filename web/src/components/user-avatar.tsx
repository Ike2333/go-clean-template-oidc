import AccountCircleIcon from '@mui/icons-material/AccountCircle';
import { Avatar } from '@mui/material';
import type { AvatarProps } from '@mui/material';

/**
 * User avatar Avatar with a default icon baked into the frontend.
 * <p>
 * Whenever the server returns no avatar URL (null / empty / blank) or the URL
 * cannot be resolved (the image fails to load), MUI Avatar renders its
 * children instead of the image, so the default `AccountCircleIcon` covers
 * both cases without any server involvement.
 */
export function UserAvatar({
  avatar,
  ...avatarProps
}: Omit<AvatarProps, 'children' | 'src'> & {
  /** Avatar URL returned by the server; empty values fall back to the default icon. */
  avatar?: string | null;
}) {
  return (
    <Avatar src={avatar?.trim() || undefined} {...avatarProps}>
      <AccountCircleIcon sx={{ width: '75%', height: '75%' }} />
    </Avatar>
  );
}
