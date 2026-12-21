import { getLocale, translate as tr } from '../i18n';
export function initials(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return '?';
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function displayName(value: { alias?: string | null; username: string }): string {
  const alias = value.alias?.trim();
  return alias || value.username;
}

const dateTimeOptions = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
} as const;

export function formatDateTime(value: number | string | Date | null): string {
  if (value === null) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(getLocale(), dateTimeOptions);
}

export function formatEpochSeconds(value: number | null): string {
  if (value === null) return '—';
  return formatDateTime(value * 1000);
}

/** Short human countdown, e.g. "5 小时 58 分" or "42 秒". */
export function formatDuration(milliseconds: number): string {
  if (milliseconds <= 0) return tr('0 秒');
  const totalSeconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return hours > 0 ? tr('{days} 天 {hours} 小时', { days, hours }) : tr('{days} 天', { days });
  if (hours > 0) return minutes > 0 ? tr('{hours} 小时 {minutes} 分', { hours, minutes }) : tr('{hours} 小时', { hours });
  if (minutes > 0) return tr('{minutes} 分 {seconds} 秒', { minutes, seconds });
  return tr('{seconds} 秒', { seconds });
}

export function formatClock(milliseconds: number): string {
  if (milliseconds <= 0) return '00:00';
  const totalSeconds = Math.floor(milliseconds / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function profileCompletion(user: {
  alias: string | null;
  email: string | null;
  avatar: string | null;
  profile: string | null;
}): number {
  const fields = [user.alias, user.email, user.avatar, user.profile];
  const filled = fields.filter((field) => (field ?? '').trim().length > 0).length;
  return Math.round((filled / fields.length) * 100);
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return tr('夜深了');
  if (hour < 11) return tr('早上好');
  if (hour < 14) return tr('中午好');
  if (hour < 18) return tr('下午好');
  return tr('晚上好');
}

export function safeText(value: string | null | undefined, fallback = '—'): string {
  const text = value?.trim();
  return text ? text : fallback;
}
