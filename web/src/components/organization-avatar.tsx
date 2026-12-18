import type { ReactNode } from 'react';
import BusinessIcon from '@mui/icons-material/Business';
import { Avatar } from '@mui/material';
import type { AvatarProps } from '@mui/material';

/**
 * Organization logo Avatar with a default icon baked into the frontend.
 * <p>
 * Whenever the server returns no logo URL (null / empty / blank) or the URL
 * cannot be resolved (the image fails to load), MUI Avatar renders its
 * children instead of the image, so the default `BusinessIcon` covers both
 * cases without any server involvement.
 */
export function OrganizationAvatar({
  logo,
  fallback,
  ...avatarProps
}: Omit<AvatarProps, 'children' | 'src'> & {
  /** Logo URL returned by the server; empty values fall back to the default icon. */
  logo?: string | null;
  /** Optional custom fallback content, e.g. the globe icon for the global domain. */
  fallback?: ReactNode;
}) {
  return (
    <Avatar src={logo?.trim() || undefined} {...avatarProps}>
      {fallback ?? <BusinessIcon sx={{ width: '60%', height: '60%' }} />}
    </Avatar>
  );
}
