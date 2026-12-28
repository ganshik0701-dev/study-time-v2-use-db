import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Confirm, Dialog } from '../components/Dialog';
import { useCards, useSave, useSettings, useSubjects, useToday } from '../lib/session';
import { clampInt } from '../lib/time';
import type { Card, CardInput, Subject } from '../lib/types';
import { askNotification } from '../timer/alerts';

const COLORS = [
  ['하늘', '#8FD3FF'], ['분홍', '#FFB8D2'], ['노랑', '#FFD93B'], ['초록', '#9BE3B4'], ['보라', '#CDB9FF'], ['주황', '#FFB672'],
] as const;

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
  onClose(): void;
}

function CardEditor({ card, initial, subjects, onClose }: EditorProps) {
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
    const ok = card
      ? await save((api) => api.updateCard(card.id, value), '카드 설정을 저장했어요.')
      : await save((api) => api.addCard(value), '카드를 만들었어요.');
    if (ok) onClose();
  };

  return (
    <Dialog title={card ? '카드 설정' : '새 카드'} color={d.color} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="row wrap-row">
          <label className="grow">카드 이름
            <input autoFocus value={d.name} maxLength={40} placeholder="예: 수학 오답 정리" onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label>분류
            <select
              value={d.subject_id ?? ''}
              onChange={(e) => {
                const subject = subjects.find((s) => s.id === e.target.value);
                set({ subject_id: subject?.id ?? null, ...(card ? {} : { color: subject?.color ?? '#FFD93B' }) });
              }}
            >
              <option value="">상황</option>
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
        <fieldset>
          <legend>카드 색</legend>
          <div className="row wrap-row">
            {COLORS.map(([name, color]) => (
              <button key={color} type="button" className="swatch" style={{ background: color }} aria-label={name} aria-pressed={d.color === color} onClick={() => set({ color })}>
                {d.color === color && <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#111" strokeWidth="3.2" aria-hidden="true"><path d="M3.5 10.5l4.3 4.2L16.5 5.5" /></svg>}
              </button>
            ))}
          </div>
        </fieldset>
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

export function Cards() {
  const save = useSave();
  const { data: cards = [], error } = useCards();
  const { data: subjects = [] } = useSubjects();
  const { data: settings } = useSettings();
  const { today, items } = useToday();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState<Card | null>(null);
  const [deleting, setDeleting] = useState<Card | null>(null);
  const creating = params.has('new');

  const tabs = [
    ['all', '전체'],
    ...subjects.filter((s) => !s.archived_at).map((s) => [s.id, s.name]),
    ['none', '상황'],
    ['archived', '보관함'],
  ] as [string, string][];
  const shown = cards.filter((c) =>
    tab === 'archived' ? c.archived_at : !c.archived_at && (tab === 'all' || (c.subject_id ?? 'none') === tab),
  );
  const openNew = () => setParams({ new: '1' });

  return (
    <>
      <div className="row between wrap-row">
        <h1>내 타이머 카드</h1>
        <button type="button" className="btn primary" onClick={openNew}>새 카드</button>
      </div>
      <div className="tabs" role="group" aria-label="카드 분류">
        {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {error && <p className="error">카드를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}
      <div className="card-grid">
        {shown.map((c) => {
          const count = items.filter((p) => p.card_id === c.id).length;
          const subject = subjects.find((s) => s.id === c.subject_id);
          return (
            <article key={c.id} className="tcard">
              <div className="tcard-top"><span>{subject ? `과목 · ${subject.name}` : '상황'}</span><span>{count ? `오늘 ${count}장` : ''}</span></div>
              <div className="tcard-art" style={{ background: c.color }}>
                <span><b>{c.focus_minutes}</b>분</span><span className="tag">휴식 {c.break_minutes}분</span>
              </div>
              <div className="tcard-body">
                <h2>{c.name}</h2>
                <p>알림음 {c.sound_enabled ? '켬' : '끔'} · 알림 {c.notify_enabled ? '켬' : '끔'}<br />{c.note && `이어서: ${c.note}`}</p>
                {!c.archived_at && (
                  <button
                    type="button"
                    className="btn flat"
                    onClick={() => void save((api) => api.addPlan(c.id, today, (items.at(-1)?.position ?? 0) + 1), '오늘의 다음 카드에 놓았어요.')}
                  >
                    {count ? '한 장 더 놓기' : '오늘에 놓기'}
                  </button>
                )}
                <div className="three">
                  <button type="button" className="btn small strong" aria-label={`${c.name} 설정`} onClick={() => setEditing(c)}>설정</button>
                  <button
                    type="button"
                    className="btn small"
                    aria-label={`${c.name} 복제`}
                    onClick={() => {
                      const { name, subject_id, focus_minutes, break_minutes, color, sound_enabled, notify_enabled, note } = c;
                      void save(
                        (api) => api.addCard({ name: `${name.slice(0, 37)} 사본`, subject_id, focus_minutes, break_minutes, color, sound_enabled, notify_enabled, note }),
                        '카드를 복제했어요.',
                      );
                    }}
                  >
                    복제
                  </button>
                  <button type="button" className="btn small" aria-label={`${c.name} 삭제`} onClick={() => setDeleting(c)}>삭제</button>
                </div>
              </div>
            </article>
          );
        })}
        {tab !== 'archived' && (
          <button type="button" className="tcard-new" onClick={openNew}>
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="5" aria-hidden="true"><path d="M20 5v30M5 20h30" /></svg>
            새 카드 만들기
          </button>
        )}
      </div>
      {tab === 'archived' && !shown.length && <p>보관한 카드가 없어요.</p>}

      {creating && settings && (
        <CardEditor
          card={null}
          subjects={subjects}
          initial={{
            name: '', subject_id: null, focus_minutes: settings.focus_minutes, break_minutes: settings.break_minutes,
            color: '#FFD93B', sound_enabled: settings.sound_enabled, notify_enabled: settings.notify_enabled, note: '',
          }}
          onClose={() => setParams({}, { replace: true })}
        />
      )}
      {editing && (
        <CardEditor
          key={editing.id}
          card={editing}
          subjects={subjects}
          initial={{
            name: editing.name, subject_id: editing.subject_id, focus_minutes: editing.focus_minutes,
            break_minutes: editing.break_minutes, color: editing.color, sound_enabled: editing.sound_enabled,
            notify_enabled: editing.notify_enabled, note: editing.note,
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && (
        <Confirm
          title="카드를 삭제할까요?"
          text={`‘${deleting.name}’ 카드가 다음 카드에서도 빠져요. 공부 기록은 남아요.`}
          action="삭제하기"
          onConfirm={() => void save((api) => api.deleteCard(deleting.id), '카드를 삭제했어요.')}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
