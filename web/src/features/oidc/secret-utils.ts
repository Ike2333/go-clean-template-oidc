const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '-_!@#%^*+=~';
const ALL = UPPER + LOWER + DIGITS + SYMBOLS;

function randomIndex(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  let value: number;
  do {
    globalThis.crypto.getRandomValues(buf);
    value = buf[0]!;
  } while (value >= limit);
  return value % max;
}

/**
 * 使用 Web Crypto CSPRNG 生成高强度随机 OIDC Client Secret（默认 48 字节，
 * 处于 Hydra/bcrypt 6~72 字节限制内，且确保同时包含大小写字母、数字与符号）。
 */
export function generateClientSecret(length = 48): string {
  const target = Math.max(16, Math.min(72, length));
  const chars: string[] = [];
  for (const pool of [UPPER, LOWER, DIGITS, SYMBOLS]) {
    chars.push(pool[randomIndex(pool.length)]!, pool[randomIndex(pool.length)]!);
  }
  while (chars.length < target) {
    chars.push(ALL[randomIndex(ALL.length)]!);
  }
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

/** 对完整 Client Secret 做前端脱敏展示，避免明文直接暴露在页面上。 */
export function maskClientSecret(secret: string): string {
  if (secret.length <= 8) {
    if (secret.length <= 2) return '••••••';
    return `${secret[0]}${'•'.repeat(Math.max(4, secret.length - 2))}${secret.at(-1)}`;
  }
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

/** 将完整文本复制到系统剪贴板，优先使用异步 Clipboard API，不支持时回退 execCommand。 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea fallback.
    }
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
