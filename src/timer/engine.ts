import type { Api } from '../lib/api';
import { alertEnd, prepareSound } from './alerts';
import { cover, start, stop, toggle, type StartCard } from './core';
import { enqueue, flush, readOutbox, type Pending } from './outbox';
import { TimerStore } from './store';
import TickerWorker from './ticker.worker?worker';

const RETRY_MS = 60_000;
/** 절전에서 늦게 깨어났을 때 뒤늦은 소리를 내지 않는다. */
const ALERT_WINDOW_MS = 90_000;

/** 로그인한 사용자 한 명의 타이머와 기록 전송을 맡는다. */
export function createEngine(userId: string, api: Api, onSaved: () => Promise<void>) {
  let now = Date.now();
  let pending: Pending[] = readOutbox(localStorage, userId);
  let flushing: Promise<void> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  const refreshPending = () => {
    pending = readOutbox(localStorage, userId);
    emit();
  };

  const send = () => {
    flushing ??= flush(localStorage, userId, api)
      .then(async (saved) => {
        // 서버에서 다시 읽은 뒤에 목록을 비워, 쌓인 카드가 잠깐 사라져 보이지 않게 한다.
        if (saved) await onSaved();
        refreshPending();
      })
      .finally(() => {
        flushing = null;
      });
    return flushing;
  };

  const store = new TimerStore(localStorage, userId, (step, before) => {
    if (step.session) {
      enqueue(localStorage, userId, step.session);
      refreshPending();
      void send();
    }
    if (step.ended && before.phase !== 'idle' && Date.now() - step.ended.at < ALERT_WINDOW_MS) {
      alertEnd(step.ended.phase, {
        id: before.sessionId, name: before.cardName, sound: before.sound, notify: before.notify,
      });
    }
  });

  return {
    timer: store,
    getNow: () => now,
    getPending: () => pending,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    send,

    start(card: StartCard, planItemId: string | null) {
      prepareSound();
      now = Date.now();
      store.update((s) => (s.phase === 'idle' ? start(card, planItemId, crypto.randomUUID(), now) : s));
    },
    /** 예약보다 먼저, 지금 카드를 덮고 바로 시작한다. */
    startNow(card: StartCard) {
      prepareSound();
      now = Date.now();
      store.update((s) => cover(s, start(card, null, crypto.randomUUID(), now), now));
    },
    toggle() {
      prepareSound();
      now = Date.now();
      store.update((s) => (s.phase === 'idle' ? s : toggle(s, now)));
    },
    stop(stack = false) {
      now = Date.now();
      store.update((s) => stop(s, now, stack));
    },

    /** 화면이 열려 있는 동안 실행한다. */
    run() {
      const tick = () => {
        now = Date.now();
        store.tick(now);
        emit();
      };
      const worker = new TickerWorker();
      worker.onmessage = tick;
      const onStorage = (e: StorageEvent) => {
        if (e.key === `st2.timer.${userId}` || e.key === null) store.sync();
        if (e.key === `st2.outbox.${userId}` || e.key === null) refreshPending();
      };
      const onOnline = () => void send();
      const retry = setInterval(() => {
        if (pending.some((p) => !p.failed)) void send();
      }, RETRY_MS);
      window.addEventListener('storage', onStorage);
      window.addEventListener('online', onOnline);
      document.addEventListener('visibilitychange', tick);
      tick();
      void send();
      return () => {
        worker.terminate();
        clearInterval(retry);
        window.removeEventListener('storage', onStorage);
        window.removeEventListener('online', onOnline);
        document.removeEventListener('visibilitychange', tick);
      };
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
