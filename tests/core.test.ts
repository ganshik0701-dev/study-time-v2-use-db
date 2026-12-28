import { describe, expect, it } from 'vitest';
import { IDLE, advance, elapsed, start, stop, toggle, type ActiveTimer } from '../src/timer/core';

const MIN = 60_000;
const T = Date.parse('2026-12-28T01:00:00Z');
const card = {
  id: 'c', name: '수학', subject_id: 's', focus_minutes: 30, break_minutes: 10,
  color: '#8FD3FF', sound_enabled: true, notify_enabled: false,
};
const begin = () => start(card, 'p', 'id', T);

describe('타이머 계산', () => {
  it('T-02 일시정지한 시간은 공부 시간에서 뺀다', () => {
    const paused = toggle(begin(), T + 10 * MIN);
    const again = toggle(paused, T + 60 * MIN);
    expect(advance(again, T + 79 * MIN).session).toBeNull();
    const done = advance(again, T + 80 * MIN);
    expect(done.session).toMatchObject({ completed: true, focused_seconds: 1800 });
    expect(Date.parse(done.session!.ended_at)).toBe(T + 80 * MIN);
  });

  it('T-03 시간이 끝나면 기록을 만들고 휴식을 시작한다', () => {
    const r = advance(begin(), T + 33 * MIN);
    expect(r.session).toMatchObject({ card_id: 'c', card_name: '수학', plan_item_id: 'p', completed: true });
    expect(r.state.phase).toBe('break');
    expect(elapsed(r.state as ActiveTimer, T + 33 * MIN)).toBe(3 * MIN);
  });

  it('T-04 휴식이 끝나면 대기한다', () => {
    const brk = advance(begin(), T + 30 * MIN).state;
    expect(advance(brk, T + 40 * MIN)).toMatchObject({ state: IDLE, session: null, ended: { phase: 'break' } });
  });

  it('T-05 60초 미만은 기록하지 않는다', () => {
    expect(stop(begin(), T + 59_999).session).toBeNull();
    expect(stop(begin(), T + 60_000).session).toMatchObject({ focused_seconds: 60, completed: false });
  });

  it('T-06 절전으로 오래 지나도 계획 시간까지만 기록한다', () => {
    const r = advance(begin(), T + 300 * MIN);
    expect(r.session).toMatchObject({ focused_seconds: 1800 });
    expect(Date.parse(r.session!.ended_at)).toBe(T + 30 * MIN);
    expect(r.state).toBe(IDLE);
  });

  it('T-07 저장했다가 불러와도 이어진다', () => {
    const restored = JSON.parse(JSON.stringify(begin())) as ActiveTimer;
    expect(elapsed(restored, T + 12 * MIN)).toBe(12 * MIN);
  });

  it('T-10 휴식을 건너뛰면 추가 기록이 없다', () => {
    const brk = advance(begin(), T + 31 * MIN).state;
    expect(stop(brk, T + 32 * MIN)).toMatchObject({ state: IDLE, session: null });
  });

  it('시간이 끝난 직후 그만하기를 눌러도 완료로 기록한다', () => {
    expect(stop(begin(), T + 30 * MIN + 100).session).toMatchObject({ completed: true });
  });

  it('PC 시계가 뒤로 가도 종료 시각이 올바르다', () => {
    const paused = toggle(begin(), T + 5 * MIN);
    expect(Date.parse(stop(paused, T - 60 * MIN).session!.ended_at)).toBe(T + 5 * MIN);
  });

  it('정지 상태에서는 시간이 끝나지 않는다', () => {
    expect(advance(toggle(begin(), T + 10 * MIN), T + 900 * MIN).state.phase).toBe('focus');
  });
});
