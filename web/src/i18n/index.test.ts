import { describe, expect, it } from 'vitest';
import { english } from './en';
import { getLocale, translate } from './index';

describe('console translations', () => {
  it('keeps interpolation fields in sync across both languages', () => {
    const fields = (message: string) => (message.match(/\{\w+\}/g) ?? []).sort();
    for (const [source, translated] of Object.entries(english)) {
      expect(translated.trim(), source).not.toBe('');
      expect(fields(translated), source).toEqual(fields(source));
    }
  });

  it('falls back to Simplified Chinese for malformed or unsupported preferences', () => {
    for (const value of ['bad json', '"unknown"', 'null']) {
      localStorage.setItem('bms:locale', value);
      expect(getLocale()).toBe('zh-CN');
      expect(translate('这是标题')).toBe('这是标题');
    }
  });

  it('inserts provider names verbatim without interpreting them as translations or placeholders', () => {
    localStorage.setItem('bms:locale', '"en-US"');
    const displayName = '用户 {displayName} $&';
    expect(translate('使用 {displayName} 登录', { displayName })).toBe('Sign in with ' + displayName);
  });
});
