import { describe, expect, it, vi } from 'vitest';
import { ApiError, type Api } from '../src/lib/api';
import type { Session } from '../src/lib/types';
import { IDLE, start } from '../src/timer/core';
import { enqueue, flush, readOutbox } from '../src/timer/outbox';
import { TimerStore } from '../src/timer/store';
import { memoryStorage } from './helpers';

const session = (id: string): Session => ({
  id, subject_id: 's', card_id: 'c', card_name: '수학', plan_item_id: 'p',
  started_at: '2026-12-28T01:00:00Z', ended_at: '2026-12-28T01:30:00Z',
  planned_seconds: 1800, focused_seconds: 1800, completed: true, stacked: true,
});
const withSave = (saveSession: Api['saveSession']) => ({ saveSession }) as Api;

describe('미전송 기록', () => {
  it('T-08 실패하면 남겨 두고 성공하면 지운다', async () => {
    const st = memoryStorage();
    enqueue(st, 'u', session('1'));
    enqueue(st, 'u', session('2'));
    enqueue(st, 'u', session('1'));
    expect(readOutbox(st, 'u')).toHaveLength(2);
    const down = vi.fn(async () => { throw new ApiError('offline', 0); });
    expect(await flush(st, 'u', withSave(down))).toBe(0);
    expect(down).toHaveBeenCalledTimes(1);
    expect(await flush(st, 'u', withSave(async () => {}))).toBe(2);
    expect(readOutbox(st, 'u')).toHaveLength(0);
  });

  it('T-09 카드가 삭제됐으면 연결을 비우고 이름은 남긴다', async () => {
    const st = memoryStorage();
    enqueue(st, 'u', session('1'));
    const sent: Session[] = [];
    await flush(st, 'u', withSave(async (s) => {
      if (s.card_id) throw new ApiError('fk', 409, '23503');
      sent.push(s);
    }));
    expect(sent[0]).toMatchObject({ card_id: null, plan_item_id: null, card_name: '수학' });
  });

  it('규칙에 어긋난 기록은 멈추고, 다른 기록은 계속 보낸다', async () => {
    const st = memoryStorage();
    enqueue(st, 'u', session('bad'));
    enqueue(st, 'u', session('ok'));
    const save = vi.fn(async (s: Session) => { if (s.id === 'bad') throw new ApiError('check', 400, '23514'); });
    expect(await flush(st, 'u', withSave(save))).toBe(1);
    expect(readOutbox(st, 'u')).toMatchObject([{ failed: true, session: { id: 'bad' } }]);
    await flush(st, 'u', withSave(save));
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('사용자마다 따로 보관한다', () => {
    const st = memoryStorage();
    enqueue(st, 'a', session('1'));
    expect(readOutbox(st, 'b')).toHaveLength(0);
  });
});

describe('여러 탭', () => {
  it('두 탭이 함께 끝을 처리해도 기록은 하나다', () => {
    const st = memoryStorage();
    const open = () => new TimerStore(st, 'u', (step) => step.session && enqueue(st, 'u', step.session));
    const card = {
      id: 'c', name: '수학', subject_id: null, focus_minutes: 1, break_minutes: 1,
      color: '#fff', sound_enabled: false, notify_enabled: false,
    };
    const a = open();
    a.update(() => start(card, null, 'same', 0));
    const b = open();
    expect(b.get().phase).toBe('focus');
    a.tick(61_000);
    b.tick(61_000);
    expect(readOutbox(st, 'u')).toHaveLength(1);
    a.tick(130_000);
    expect(a.get()).toBe(IDLE);
    b.sync();
    expect(b.get()).toBe(IDLE);
  });
});
