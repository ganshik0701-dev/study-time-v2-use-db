import type { CardInput, Settings, Subject } from './types';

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
