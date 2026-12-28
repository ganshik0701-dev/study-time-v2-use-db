import type { Card, Session } from '../lib/types';

// 화면, 저장소, 네트워크를 쓰지 않는 순수 함수만 둔다. 설계: docs/08-timer-state.md
export interface ActiveTimer {
  phase: 'focus' | 'break';
  running: boolean;
  sessionId: string;
  startedAt: number;
  plannedMs: number;
  breakMs: number;
  elapsedMs: number;
  resumedAt: number;
  subjectId: string | null;
  cardId: string | null;
  cardName: string | null;
  planItemId: string | null;
  color: string;
  sound: boolean;
  notify: boolean;
}
export type TimerState = { phase: 'idle' } | ActiveTimer;

export const IDLE: TimerState = { phase: 'idle' };
export const MIN_SESSION_MS = 60_000;

/** 빠른 시작은 카드가 없으므로 id와 이름이 비어 있다. */
export type StartCard = Pick<
  Card,
  'subject_id' | 'focus_minutes' | 'break_minutes' | 'color' | 'sound_enabled' | 'notify_enabled'
> & { id: string | null; name: string | null };

export function elapsed(s: ActiveTimer, now: number): number {
  const live = s.running ? Math.max(0, now - s.resumedAt) : 0;
  return Math.min(s.plannedMs, s.elapsedMs + live);
}

export function remaining(s: ActiveTimer, now: number): number {
  return s.plannedMs - elapsed(s, now);
}

export function start(card: StartCard, planItemId: string | null, sessionId: string, now: number): ActiveTimer {
  return {
    phase: 'focus', running: true, sessionId, startedAt: now,
    plannedMs: card.focus_minutes * 60_000, breakMs: card.break_minutes * 60_000,
    elapsedMs: 0, resumedAt: now,
    subjectId: card.subject_id, cardId: card.id, cardName: card.name, planItemId,
    color: card.color, sound: card.sound_enabled, notify: card.notify_enabled,
  };
}

export function toggle(s: ActiveTimer, now: number): ActiveTimer {
  return s.running
    ? { ...s, running: false, elapsedMs: elapsed(s, now) }
    : { ...s, running: true, resumedAt: now };
}

function toSession(s: ActiveTimer, focusedMs: number, endedAt: number): Session {
  return {
    id: s.sessionId,
    subject_id: s.subjectId,
    card_id: s.cardId,
    card_name: s.cardName,
    plan_item_id: s.planItemId,
    started_at: new Date(s.startedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    planned_seconds: s.plannedMs / 1000,
    focused_seconds: Math.floor(focusedMs / 1000),
    completed: focusedMs >= s.plannedMs,
    stacked: focusedMs >= s.plannedMs,
  };
}

export interface Step {
  state: TimerState;
  session: Session | null;
  /** 이번에 끝난 단계와 실제로 끝난 시각. 알림에 사용한다. */
  ended: { phase: 'focus' | 'break'; at: number } | null;
}

/** 시간이 지난 단계를 처리한다. 절전에서 깨어나면 밀린 단계를 한 번에 넘긴다. */
export function advance(state: TimerState, now: number): Step {
  let s = state;
  let session: Session | null = null;
  let ended: Step['ended'] = null;
  if (s.phase === 'focus' && s.running && remaining(s, now) <= 0) {
    const at = s.resumedAt + (s.plannedMs - s.elapsedMs);
    session = toSession(s, s.plannedMs, at);
    ended = { phase: 'focus', at };
    s = { ...s, phase: 'break', plannedMs: s.breakMs, elapsedMs: 0, resumedAt: at };
  }
  if (s.phase === 'break' && s.running && remaining(s, now) <= 0) {
    ended = { phase: 'break', at: s.resumedAt + (s.plannedMs - s.elapsedMs) };
    s = IDLE;
  }
  return { state: s, session, ended };
}

/** 그만하기, 휴식 건너뛰기. stack이면 덜 채웠어도 카드 1장으로 쌓는다. */
export function stop(state: TimerState, now: number, stack = false): Step {
  const step = advance(state, now);
  if (step.session || step.state.phase !== 'focus') return { ...step, state: IDLE };
  const s = step.state;
  const ms = elapsed(s, now);
  // PC 시계가 뒤로 바뀌어도 종료 시각이 공부한 시간보다 앞서지 않게 한다.
  const endedAt = Math.max(now, s.startedAt + ms);
  if (ms < MIN_SESSION_MS) return { state: IDLE, session: null, ended: null };
  const session = toSession(s, ms, endedAt);
  return { state: IDLE, session: { ...session, stacked: stack || session.completed }, ended: null };
}

/** 지금 카드를 덮고 새 카드를 시작한다. 덮인 카드는 사용한 시간만큼 쌓인다. */
export function cover(state: TimerState, next: ActiveTimer, now: number): Step {
  return { state: next, session: stop(state, now, true).session, ended: null };
}
