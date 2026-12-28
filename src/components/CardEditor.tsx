import { useState } from 'react';
import { useSave } from '../lib/session';
import { clampInt } from '../lib/time';
import type { Card, CardInput, Subject } from '../lib/types';
import { askNotification } from '../timer/alerts';
import { ColorPicker } from './ColorPicker';
import { Dialog } from './Dialog';

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange(on: boolean): void }) {
  return (
    <div className="row between">
      <b>{label}</b>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={on ? 'switch on' : 'switch'} onClick={() => onChange(!on)}>
        {on ? '켜짐' : '꺼짐'}
      </button>
    </div>
  );
}

interface EditorProps {
  card: Card | null;
  initial: CardInput;
  subjects: Subject[];
  /** 새 카드를 만든 뒤 바로 쓰려는 화면에서 받는다. */
  onCreated?(card: Card): void;
  onClose(): void;
}

export function CardEditor({ card, initial, subjects, onCreated, onClose }: EditorProps) {
  const save = useSave();
  const [d, setD] = useState({ ...initial, focus: String(initial.focus_minutes), rest: String(initial.break_minutes) });
  const [error, setError] = useState('');
  const [blocked, setBlocked] = useState(false);
  const set = (patch: Partial<typeof d>) => {
    setD({ ...d, ...patch });
    setError('');
  };

  const submit = async () => {
    const name = d.name.trim();
    if (!name) return setError('카드 이름을 입력해 주세요.');
    const { focus, rest, ...input } = d;
    const value: CardInput = {
      ...input,
      name,
      note: d.note.trim(),
      focus_minutes: clampInt(focus, 1, 180),
      break_minutes: clampInt(rest, 1, 60),
    };
    let created: Card | undefined;
    const ok = card
      ? await save((api) => api.updateCard(card.id, value), '카드 설정을 저장했어요.')
      : await save(async (api) => {
          created = await api.addCard(value);
        }, onCreated ? undefined : '카드를 만들었어요.');
    if (!ok) return;
    onClose();
    if (created) onCreated?.(created);
  };

  return (
    <Dialog title={card ? '카드 설정' : '새 카드'} color={d.color} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="row wrap-row">
          <label className="grow">카드 이름
            <input autoFocus value={d.name} maxLength={40} placeholder="예: 수학 오답 정리" onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>유형
            <select
              value={d.subject_id ?? ''}
              onChange={(e) => {
                const subject = subjects.find((s) => s.id === e.target.value);
                set({ subject_id: subject?.id ?? null, ...(card ? {} : { color: subject?.color ?? '#FFD93B' }) });
              }}
            >
              <option value="">미분류</option>
              {subjects.filter((s) => !s.archived_at || s.id === d.subject_id).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
        </div>
        <div className="two">
          <label>공부(분)
            <input type="number" inputMode="numeric" min={1} max={180} value={d.focus} onChange={(e) => set({ focus: e.target.value })} onBlur={() => set({ focus: String(clampInt(d.focus, 1, 180)) })} />
          </label>
          <label>휴식(분)
            <input type="number" inputMode="numeric" min={1} max={60} value={d.rest} onChange={(e) => set({ rest: e.target.value })} onBlur={() => set({ rest: String(clampInt(d.rest, 1, 60)) })} />
          </label>
        </div>
        <ColorPicker label="카드 색" value={d.color} onChange={(color) => set({ color })} />
        <div className="soft">
          <Switch label="알림음" on={d.sound_enabled} onChange={(sound_enabled) => set({ sound_enabled })} />
          <Switch
            label="알림 표시"
            on={d.notify_enabled}
            onChange={(notify_enabled) => {
              set({ notify_enabled });
              if (notify_enabled) void askNotification().then((p) => setBlocked(p !== 'granted'));
              else setBlocked(false);
            }}
          />
          {blocked && <p className="hint">브라우저에서 알림이 막혀 있어요. 주소창의 사이트 설정에서 알림을 허용해 주세요.</p>}
        </div>
        <label>이어할 내용
          <input value={d.note} maxLength={200} placeholder="예: 38번부터" onChange={(e) => set({ note: e.target.value })} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row wrap-row">
          <button type="submit" className="btn primary grow">{card ? '이 카드에 저장' : '카드 만들기'}</button>
          {card && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                void save(
                  (api) => api.updateCard(card.id, { archived_at: card.archived_at ? null : new Date().toISOString() }),
                  card.archived_at ? '카드를 다시 꺼냈어요.' : '카드를 보관했어요.',
                ).then((ok) => ok && onClose())
              }
            >
              {card.archived_at ? '다시 꺼내기' : '보관하기'}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
