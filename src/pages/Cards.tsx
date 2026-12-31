import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { Mark } from '../components/CardArt';
import { CardEditor } from '../components/CardEditor';
import { Confirm } from '../components/Dialog';
import { BellIcon, SoundIcon } from '../components/Icons';
import { Menu } from '../components/Menu';
import { TypeEditor } from '../components/TypeEditor';
import { newCard } from '../lib/cards';
import { useCards, useSave, useSettings, useSubjects, useToday } from '../lib/session';
import { pattern, symbolOf } from '../lib/symbols';
import type { Card, Subject } from '../lib/types';

export function Cards() {
  const save = useSave();
  const { data: cards = [], error } = useCards();
  const { data: subjects = [] } = useSubjects();
  const { data: settings } = useSettings();
  const { today, items, waiting } = useToday();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState('all');
  const [editing, setEditing] = useState<Card | null>(null);
  const [deleting, setDeleting] = useState<Card | null>(null);
  const [typing, setTyping] = useState<Subject | 'new' | null>(null);
  const creating = params.has('new');
  const picked = subjects.find((s) => s.id === tab && !s.archived_at);
  // 유형을 삭제하거나 보관하면 전체 보기로 돌아간다.
  const view = picked || tab === 'none' || tab === 'archived' ? tab : 'all';

  const tabs = [
    ['all', '전체'],
    ...subjects.filter((s) => !s.archived_at).map((s) => [s.id, s.name]),
    ...(cards.some((c) => !c.archived_at && !c.subject_id) ? [['none', '미분류']] : []),
    ['archived', '보관함'],
  ] as [string, string][];
  const shown = cards.filter((c) =>
    view === 'archived' ? c.archived_at : !c.archived_at && (view === 'all' || (c.subject_id ?? 'none') === view),
  );
  const openNew = () => setParams({ new: '1' });

  return (
    <>
      <div className="row between wrap-row">
        <h1>내 타이머 카드</h1>
        <button type="button" className="btn primary" onClick={openNew}>새 카드</button>
      </div>
      <div className="row wrap-row types">
        <div className="tabs" role="group" aria-label="유형">
          {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setTab(id)}>{label}</button>)}
        </div>
        <button type="button" className="icon-btn" aria-label="유형 추가" onClick={() => setTyping('new')}>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M9 2v14M2 9h14" /></svg>
        </button>
        {picked && <button type="button" className="btn small strong" onClick={() => setTyping(picked)}>‘{picked.name}’ 수정·삭제</button>}
      </div>
      {error && <p className="error">카드를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}
      <div className="card-grid">
        {shown.map((c) => {
          const count = waiting.filter((p) => p.card_id === c.id).length;
          const subject = subjects.find((s) => s.id === c.subject_id);
          const symbol = symbolOf(c.subject_id, subjects);
          const copy = () => {
            const { name, subject_id, focus_minutes, break_minutes, color, sound_enabled, notify_enabled, note } = c;
            void save(
              (api) => api.addCard({ name: `${name.slice(0, 37)} 사본`, subject_id, focus_minutes, break_minutes, color, sound_enabled, notify_enabled, note }),
              '카드를 복제했어요.',
            );
          };
          return (
            <article key={c.id} className="tcard">
              <div className="tcard-art" style={{ backgroundColor: c.color, backgroundImage: pattern(symbol) }}>
                <span className="kind"><Mark path={symbol} size={16} />{subject?.name ?? '미분류'}</span>
                {count > 0 && <span className="count">예약 {count}장</span>}
                <span className="min"><b>{c.focus_minutes}</b>분</span>
                <span className="rest">휴식 {c.break_minutes}분</span>
              </div>
              <div className="tcard-body">
                <div className="row between">
                  <h2>{c.name}</h2>
                  <span className="alerts">
                    <span title={`알림음 ${c.sound_enabled ? '켬' : '끔'}`}><SoundIcon on={c.sound_enabled} /><span className="sr-only">알림음 {c.sound_enabled ? '켬' : '끔'}</span></span>
                    <span title={`알림 표시 ${c.notify_enabled ? '켬' : '끔'}`}><BellIcon on={c.notify_enabled} /><span className="sr-only">알림 표시 {c.notify_enabled ? '켬' : '끔'}</span></span>
                  </span>
                </div>
                <p>{c.note ? `이어서: ${c.note}` : '이어할 내용 없음'}</p>
                <div className="actions">
                  {!c.archived_at && (
                    <button
                      type="button"
                      className="btn flat"
                      onClick={() => void save((api) => api.addPlan(c.id, today, (items.at(-1)?.position ?? 0) + 1), '카드를 예약했어요.')}
                    >
                      {count ? '한 장 더' : '카드 예약'}
                    </button>
                  )}
                  <button type="button" className="btn small strong" aria-label={`${c.name} 설정`} onClick={() => setEditing(c)}>설정</button>
                  <Menu
                    label={`${c.name} 더보기: 복제, 삭제`}
                    items={[
                      { label: '복제', name: `${c.name} 복제`, onSelect: copy },
                      { label: '삭제', name: `${c.name} 삭제`, onSelect: () => setDeleting(c) },
                    ]}
                  />
                </div>
              </div>
            </article>
          );
        })}
        {view !== 'archived' && (
          <button type="button" className="tcard-new" onClick={openNew}>
            <svg width="40" height="40" viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="5" aria-hidden="true"><path d="M20 5v30M5 20h30" /></svg>
            새 카드 만들기
          </button>
        )}
      </div>
      {view === 'archived' && !shown.length && <p>보관한 카드가 없어요.</p>}

      {creating && settings && (
        <CardEditor
          card={null}
          subjects={subjects}
          initial={newCard(settings, picked)}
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
      {typing && <TypeEditor type={typing === 'new' ? null : typing} onClose={() => setTyping(null)} />}
      {deleting && (
        <Confirm
          title="카드를 삭제할까요?"
          text={`‘${deleting.name}’ 카드가 예약에서도 빠져요. 공부 기록은 남아요.`}
          action="삭제하기"
          onConfirm={() => void save((api) => api.deleteCard(deleting.id), '카드를 삭제했어요.')}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
