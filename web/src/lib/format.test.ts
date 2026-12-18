import { describe, expect, it } from 'vitest';
import { formatClock, formatDuration, greeting, initials, profileCompletion } from './format';

describe('format helpers', () => {
  it('creates initials for latin and single-word names', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('admin')).toBe('AD');
    expect(initials('  ')).toBe('?');
  });

  it('formats durations with a compact Chinese label', () => {
    expect(formatDuration(0)).toBe('0 秒');
    expect(formatDuration(42_000)).toBe('42 秒');
    expect(formatDuration(90_000)).toBe('1 分 30 秒');
    expect(formatDuration(3_600_000)).toBe('1 小时');
    expect(formatDuration(90_000_000)).toBe('1 天 1 小时');
  });

  it('formats a clock for the session chip', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(65_000)).toBe('01:05');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });

  it('computes profile completion from four fields', () => {
    expect(profileCompletion({ alias: null, email: null, avatar: null, profile: null })).toBe(0);
    expect(profileCompletion({ alias: 'Ada', email: 'ada@example.com', avatar: null, profile: null })).toBe(50);
  });

  it('returns a greeting for each part of the day', () => {
    expect(greeting(new Date('2026-01-01T08:00:00'))).toBe('早上好');
    expect(greeting(new Date('2026-01-01T20:00:00'))).toBe('晚上好');
  });
});
