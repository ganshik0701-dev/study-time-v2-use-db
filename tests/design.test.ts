import { expect, it } from 'vitest';
import { groupPile } from '../src/lib/cards';
import { COLORS } from '../src/lib/colors';
import { chartTicks, formatTime } from '../src/lib/time';
import type { Session } from '../src/lib/types';

it('쌓은 카드를 같은 것끼리 묶고, 삭제한 카드는 이름으로 구분한다', () => {
  const s = (card_id: string | null, card_name: string | null, focused_seconds: number) => ({ card_id, card_name, subject_id: null, focused_seconds }) as Session;
  const rows = groupPile([s('a', '수학', 900), s(null, '지운 카드', 600), s('a', '수학', 2400), s(null, null, 1800)]);
  expect(rows.map((r) => [r.name, r.count, r.seconds])).toEqual([['수학', 2, 3300], [null, 1, 1800], ['지운 카드', 1, 600]]);
});

it('그래프 눈금은 네 칸을 넘지 않고 가장 긴 날을 담는다', () => {
  for (const minutes of [0, 1, 25, 61, 145, 300, 700, 1440]) {
    const ticks = chartTicks(minutes * 60);
    expect(ticks.length).toBeLessThanOrEqual(4);
    expect(ticks.at(-1)).toBeGreaterThanOrEqual(minutes * 60);
  }
});

it('끝나는 시각은 설정한 시간대로 보여준다', () => {
  const at = Date.parse('2026-12-30T06:40:00Z');
  expect(formatTime(at, 'Asia/Seoul')).toBe('3:40');
  expect(formatTime(at, 'Europe/London')).toBe('6:40');
});

it('모든 카드 색에서 검은 글자의 대비가 4.5:1 이상이다', () => {
  const light = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  expect(COLORS).toHaveLength(12);
  for (const [name, color] of COLORS) expect((light(color) + 0.05) / (light('#111111') + 0.05), name).toBeGreaterThan(4.5);
});
