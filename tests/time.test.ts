import { expect, it } from 'vitest';
import { addDays, clampInt, formatClock, formatDuration, monthRange, weekStart, zonedDate } from '../src/lib/time';

it('한국 시간 자정을 기준으로 날짜를 나눈다', () => {
  expect(zonedDate('2026-12-27T14:59:59Z', 'Asia/Seoul')).toBe('2026-12-27');
  expect(zonedDate('2026-12-27T15:00:00Z', 'Asia/Seoul')).toBe('2026-12-28');
});
it('한 주는 월요일에 시작한다', () => {
  expect(weekStart('2026-12-28')).toBe('2026-12-28');
  expect(weekStart('2026-12-27')).toBe('2026-12-21');
});
it('달과 날짜를 계산한다', () => {
  expect(monthRange('2028-02-10')).toEqual(['2028-02-01', '2028-02-29']);
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});
it('시간을 표시한다', () => {
  expect(formatDuration(5400)).toBe('1시간 30분');
  expect(formatDuration(3600)).toBe('1시간');
  expect(formatDuration(59)).toBe('0분');
  expect(formatClock(1_499_001)).toBe('25:00');
  expect(formatClock(10_800_000)).toBe('180:00');
});
it('T-01 입력 범위를 벗어나지 않는다', () => {
  expect([0, 1, 180, 181, 'x'].map((v) => clampInt(v, 1, 180))).toEqual([1, 1, 180, 180, 1]);
});
