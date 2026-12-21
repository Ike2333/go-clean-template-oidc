import type { Message } from '../../i18n';
export type VisitorWindow = '12h' | '1d' | '5d' | '1m' | '6m' | '1y' | 'all';

export interface VisitorWindowOption {
  value: VisitorWindow;
  label: Message;
  /** Query range passed to `GET /monitor/history`; 0 means all retained history. */
  hours: number;
  /** <=24h reads Redis hourly counters directly; >24h aggregates hourly rows archived in PostgreSQL. */
  source: 'redis' | 'postgres';
}

export const VISITOR_WINDOWS: VisitorWindowOption[] = [
  { value: '12h', label: '12小时', hours: 12, source: 'redis' },
  { value: '1d', label: '1天', hours: 24, source: 'redis' },
  { value: '5d', label: '5天', hours: 24 * 5, source: 'postgres' },
  { value: '1m', label: '1个月', hours: Math.round((365.25 / 12) * 24), source: 'postgres' },
  { value: '6m', label: '6个月', hours: Math.round((365.25 / 2) * 24), source: 'postgres' },
  { value: '1y', label: '1年', hours: Math.round(365.25 * 24), source: 'postgres' },
  { value: 'all', label: '所有', hours: 0, source: 'postgres' },
];

export const DEFAULT_VISITOR_WINDOW: VisitorWindow = '1d';

export function visitorWindowOption(value: VisitorWindow): VisitorWindowOption {
  return VISITOR_WINDOWS.find((option) => option.value === value) ?? VISITOR_WINDOWS[1]!;
}
