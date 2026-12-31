import type { CardInput, Session, Settings, Subject } from './types';

/** 새 카드의 처음 값. 고른 유형이 있으면 그 유형과 색으로 시작한다. */
export function newCard(settings: Settings, subject?: Subject): CardInput {
  return {
    name: '',
    subject_id: subject?.id ?? null,
    focus_minutes: settings.focus_minutes,
    break_minutes: settings.break_minutes,
    color: subject?.color ?? '#FFD93B',
    sound_enabled: settings.sound_enabled,
    notify_enabled: settings.notify_enabled,
    note: '',
  };
}

export interface PileGroup {
  key: string;
  card_id: string | null;
  subject_id: string | null;
  name: string | null;
  count: number;
  seconds: number;
}

/** 쌓은 기록을 같은 카드끼리 묶는다. 오래 공부한 순서. 삭제한 카드는 이름으로 구분한다. */
export function groupPile(sessions: Session[]): PileGroup[] {
  const map = new Map<string, PileGroup>();
  for (const s of sessions) {
    const key = s.card_id ?? `이름:${s.card_name ?? ''}`;
    const row = map.get(key) ?? { key, card_id: s.card_id, subject_id: s.subject_id, name: s.card_name, count: 0, seconds: 0 };
    row.count += 1;
    row.seconds += s.focused_seconds;
    map.set(key, row);
  }
  return [...map.values()].sort((a, b) => b.seconds - a.seconds);
}
