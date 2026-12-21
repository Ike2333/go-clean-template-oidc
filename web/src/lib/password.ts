import { translate as tr } from '../i18n';
// Go counts Unicode code points for the minimum and bcrypt limits UTF-8 bytes.
export function passwordError(password: string, label: string): string | null {
  if (!password.trim() || Array.from(password).length < 8) return tr('{label}至少 8 个字符，不能全为空白。', { label });
  if (new TextEncoder().encode(password).length > 72) return tr('{label}最多 72 个 UTF-8 字节。', { label });
  return null;
}
