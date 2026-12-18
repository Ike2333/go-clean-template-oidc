// Go counts Unicode code points for the minimum and bcrypt limits UTF-8 bytes.
export function passwordError(password: string, label: string): string | null {
  if (!password.trim() || Array.from(password).length < 8) return `${label}至少 8 个字符，不能全为空白。`;
  if (new TextEncoder().encode(password).length > 72) return `${label}最多 72 个 UTF-8 字节。`;
  return null;
}
