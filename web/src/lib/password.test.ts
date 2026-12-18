import { describe, expect, it } from 'vitest';
import { passwordError } from './password';

describe('passwordError', () => {
  it('counts code points for the minimum', () => {
    expect(passwordError('🔑'.repeat(7), '密码')).toContain('8 个字符');
    expect(passwordError(' '.repeat(8), '密码')).toContain('空白');
    expect(passwordError('🔑'.repeat(8), '密码')).toBeNull();
  });

  it('counts UTF-8 bytes for the bcrypt maximum', () => {
    expect(passwordError('码'.repeat(24), '密码')).toBeNull();
    expect(passwordError('码'.repeat(25), '密码')).toContain('72 个 UTF-8 字节');
    expect(passwordError('a'.repeat(72), '密码')).toBeNull();
  });
});
