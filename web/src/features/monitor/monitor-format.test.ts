import { describe, expect, it } from 'vitest';
import { formatChartDay } from './monitor-format';

describe('formatChartDay', () => {
  it('renders a date and weekday without a time of day', () => {
    expect(formatChartDay('2026-12-06T12:00:00')).toBe('12/06 周日');
  });

  it('falls back for invalid input', () => {
    expect(formatChartDay('not-a-date')).toBe('—');
  });
});
