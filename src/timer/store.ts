import { IDLE, advance, type Step, type TimerState } from './core';

const key = (userId: string) => `st2.timer.${userId}`;

/** 타이머 상태를 브라우저에 보관하고 여러 탭이 함께 쓰게 한다. */
export class TimerStore {
  private listeners = new Set<() => void>();
  private state: TimerState;

  constructor(
    private storage: Storage,
    private userId: string,
    private onStep: (step: Step, before: TimerState) => void,
  ) {
    this.state = this.read();
  }

  private read(): TimerState {
    try {
      const saved = JSON.parse(this.storage.getItem(key(this.userId)) ?? 'null') as TimerState | null;
      return saved?.phase === 'focus' || saved?.phase === 'break' ? saved : IDLE;
    } catch {
      return IDLE;
    }
  }

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** 다른 탭이 바꾼 상태를 가져온다. */
  sync = () => {
    this.state = this.read();
    this.listeners.forEach((l) => l());
  };

  /** 항상 최신 상태를 읽은 뒤 바꾼다. */
  update(change: (state: TimerState) => Step | TimerState) {
    const before = this.read();
    const result = change(before);
    const step: Step = 'session' in result ? result : { state: result, session: null, ended: null };
    // 기록을 먼저 보관해, 도중에 창이 닫혀도 사라지지 않게 한다.
    this.onStep(step, before);
    if (step.state.phase === 'idle') this.storage.removeItem(key(this.userId));
    else this.storage.setItem(key(this.userId), JSON.stringify(step.state));
    this.state = step.state;
    this.listeners.forEach((l) => l());
  }

  tick(now: number) {
    if (this.state.phase === 'idle' || !this.state.running) return;
    if (advance(this.state, now).ended) this.update((s) => advance(s, now));
  }
}

