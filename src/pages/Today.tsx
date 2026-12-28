import { useState } from 'react';
import { CardEditor } from '../components/CardEditor';
import { Cross, Dialog } from '../components/Dialog';
import {
  NO_TYPE_SYMBOL, cardById, symbolOf, useCards, useEngine, useNow, useSave, useSettings, useSubjects, useTimer, useToday,
} from '../lib/session';
import { newCard } from '../lib/cards';
import { formatClock, formatDuration } from '../lib/time';
import type { Card, PlanItem } from '../lib/types';
import { MIN_SESSION_MS, elapsed, remaining, type ActiveTimer } from '../timer/core';

const FAN_MAX = 6;
const WHITE = '#FFFFFF';
const BREAK_SYMBOL = 'M3 10h18v4H3z';

function Corner({ minutes, symbol, bottom }: { minutes: number; symbol: string; bottom?: boolean }) {
  return (
    <span className={bottom ? 'corner bottom' : 'corner'} aria-hidden={bottom}>
      <b>{minutes}</b>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={symbol} /></svg>
    </span>
  );
}

function Clock({ timer }: { timer: ActiveTimer }) {
  const now = useNow();
  const left = remaining(timer, now);
  const urgent = timer.running && left <= 10_000;
  return (
    <>
      <span className={urgent ? 'clock urgent' : 'clock'} role="timer">{formatClock(left)}</span>
      <span className="bar"><span style={{ width: `${(elapsed(timer, now) / timer.plannedMs) * 100}%` }} /></span>
    </>
  );
}

/** now: 지금 카드를 덮고 바로 시작, later: 예약 */
type PickMode = 'now' | 'later';

function CoverNotice({ timer }: { timer: ActiveTimer }) {
  const ms = elapsed(timer, useNow());
  const name = timer.cardName ?? '빠른 시작';
  return (
    <p className="lead">
      {ms >= MIN_SESSION_MS
        ? `고르면 ‘${name}’은 ${formatDuration(ms / 1000)} 공부한 카드로 쌓이고, 새 카드가 바로 시작돼요.`
        : `고르면 새 카드가 바로 시작돼요. ‘${name}’은 1분이 안 돼 쌓이지 않아요.`}
    </p>
  );
}

interface PickerProps {
  mode: PickMode;
  timer: ActiveTimer | null;
  onPick(card: Card): void;
  onQuick?: () => void;
  onNew(): void;
  onClose(): void;
}

function Picker({ mode, timer, onPick, onQuick, onNew, onClose }: PickerProps) {
  const { data: cards = [] } = useCards();
  const { data: subjects = [] } = useSubjects();
  const { data: settings } = useSettings();
  return (
    <Dialog title={mode === 'now' ? '바로 시작할 카드' : '예약할 카드'} wide onClose={onClose}>
      {mode === 'now' && timer?.phase === 'focus' && <CoverNotice timer={timer} />}
      <div className="picker">
        {cards.filter((c) => !c.archived_at).map((c) => (
          <button key={c.id} type="button" className="mini" style={{ background: c.color }} onClick={() => onPick(c)}>
            <Corner minutes={c.focus_minutes} symbol={symbolOf(c.subject_id, subjects)} />
            <span><b>{c.name}</b><small>휴식 {c.break_minutes}분</small></span>
          </button>
        ))}
        {onQuick && settings && (
          <button type="button" className="mini" onClick={onQuick}>
            <Corner minutes={settings.focus_minutes} symbol={NO_TYPE_SYMBOL} />
            <span><b>빠른 시작</b><small>카드 없이 바로 시작</small></span>
          </button>
        )}
        <button type="button" className="mini dashed" onClick={onNew}>새 카드 만들기</button>
      </div>
    </Dialog>
  );
}

function NoteEditor({ card }: { card: Card }) {
  const save = useSave();
  const [note, setNote] = useState(card.note);
  return (
    <form
      className="note"
      onSubmit={(e) => {
        e.preventDefault();
        void save((api) => api.updateCard(card.id, { note: note.trim() }), '이어할 내용을 적어 뒀어요.');
      }}
    >
      <label htmlFor="note">다음에 이어할 내용</label>
      <div className="row">
        <input id="note" value={note} maxLength={200} placeholder="예: 38번부터" onChange={(e) => setNote(e.target.value)} />
        <button type="submit" className="btn small">적어 두기</button>
      </div>
    </form>
  );
}

function StopDialog({ timer, onClose }: { timer: ActiveTimer; onClose(): void }) {
  const engine = useEngine();
  const ms = elapsed(timer, useNow());
  const end = (stack: boolean) => {
    engine.stop(stack);
    onClose();
  };
  const enough = ms >= MIN_SESSION_MS;
  return (
    <Dialog title="여기까지 할까요?" onClose={onClose}>
      <p className="lead">
        {enough
          ? `지금까지 ${formatDuration(ms / 1000)} 공부했어요. 어느 쪽을 골라도 공부 시간은 기록돼요.`
          : '1분이 안 돼 기록되지 않고, 카드도 쌓이지 않아요.'}
      </p>
      <div className="choices">
        {enough && <button type="button" className="btn primary" onClick={() => end(true)}>쌓고 끝내기</button>}
        <button type="button" className="btn" onClick={() => end(false)}>{enough ? '쌓지 않고 그만하기' : '그만하기'}</button>
        <button type="button" className="btn small" onClick={onClose}>계속 공부하기</button>
      </div>
    </Dialog>
  );
}

export function Today() {
  const engine = useEngine();
  const timer = useTimer();
  const save = useSave();
  const { data: cards } = useCards();
  const { data: subjects = [] } = useSubjects();
  const { data: settings } = useSettings();
  const { today, ready, error, items, waiting, pile, seconds } = useToday();
  const [picking, setPicking] = useState<PickMode | null>(null);
  const [creating, setCreating] = useState<PickMode | null>(null);
  const [stopping, setStopping] = useState(false);

  const active = timer.phase === 'idle' ? null : timer;
  const isBreak = active?.phase === 'break';
  const next = waiting.find((p) => cardById(cards, p.card_id));
  const nextCard = next && cardById(cards, next.card_id);
  const queue = active ? waiting : waiting.filter((p) => p !== next);
  const activeCard = cardById(cards, active?.cardId ?? null);

  const back = pile.slice(-FAN_MAX);
  const step = back.length ? Math.min(11, 46 / back.length) : 0;

  const pick = (card: Card, mode: PickMode) => {
    setPicking(null);
    if (mode === 'now') return engine.startNow(card);
    const last = items.at(-1)?.position ?? 0;
    void save((api) => api.addPlan(card.id, today, last + 1));
  };
  const quick = () => {
    if (!settings) return;
    setPicking(null);
    engine.startNow({ ...settings, id: null, name: null, subject_id: null, color: WHITE });
  };
  const moveUp = (item: PlanItem) => {
    const i = waiting.indexOf(item);
    const before = waiting[i - 1];
    if (!before) return;
    const top = waiting[i - 2];
    void save((api) => api.movePlan(item.id, top ? (top.position + before.position) / 2 : before.position - 1));
  };

  const front = active
    ? {
        color: isBreak ? WHITE : active.color,
        minutes: active.plannedMs / 60_000,
        symbol: isBreak ? BREAK_SYMBOL : symbolOf(active.subjectId, subjects),
        name: isBreak ? '쉬는 시간' : active.cardName ?? '빠른 시작',
        memo: isBreak ? '카드 한 장을 쌓았어요' : activeCard?.note ? `이어서: ${activeCard.note}` : '',
        status: isBreak ? (active.running ? '휴식 중' : '휴식 멈춤') : active.running ? '공부 중' : '일시정지',
      }
    : nextCard
      ? {
          color: nextCard.color, minutes: nextCard.focus_minutes, symbol: symbolOf(nextCard.subject_id, subjects),
          name: nextCard.name, memo: nextCard.note ? `이어서: ${nextCard.note}` : '', status: '예약한 카드',
        }
      : null;

  return (
    <div className="today">
      <h1 className="sr-only">오늘의 카드</h1>
      <section className="stage-col" aria-label="지금 카드">
        <div className="stage">
          <div role="img" aria-label={`오늘 쌓은 카드 ${pile.length}장`}>
            {back.map((s, i) => (
              <div
                key={s.id}
                className="pcard fan"
                style={{
                  background: cardById(cards, s.card_id)?.color ?? WHITE,
                  transform: `rotate(${(3 - (back.length - i) * step).toFixed(1)}deg)`,
                }}
              >
                <Corner minutes={Math.floor(s.focused_seconds / 60)} symbol={symbolOf(s.subject_id, subjects)} />
              </div>
            ))}
          </div>

          {front ? (
            <article className="pcard front" style={{ background: front.color }}>
              <Corner minutes={front.minutes} symbol={front.symbol} />
              <Corner minutes={front.minutes} symbol={front.symbol} bottom />
              <span className="pill" aria-live="polite">{front.status}</span>
              {active ? <Clock timer={active} /> : (
                <>
                  <span className="clock">{formatClock(front.minutes * 60_000)}</span>
                  <span className="bar"><span style={{ width: 0 }} /></span>
                </>
              )}
              <h2>{front.name}</h2>
              <span className="memo">{front.memo}</span>
            </article>
          ) : (
            <button type="button" className="pcard front slot" onClick={() => setPicking('now')} disabled={!ready && !error}>
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="7" aria-hidden="true"><path d="M32 8v48M8 32h48" /></svg>
              카드 놓기
              <small>고르면 바로 시작해요</small>
            </button>
          )}

          {front && (
            <div className="controls">
              {active ? (
                <>
                  <button type="button" className="btn primary" onClick={engine.toggle}>{active.running ? '일시정지' : '이어서 하기'}</button>
                  <button type="button" className="btn" onClick={() => (isBreak ? engine.stop() : setStopping(true))}>{isBreak ? '건너뛰기' : '그만하기'}</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn primary" onClick={() => engine.start(nextCard!, next!.id)}>시작</button>
                  <button type="button" className="btn" onClick={() => void save((api) => api.removePlan(next!.id))}>빼기</button>
                </>
              )}
            </div>
          )}
        </div>
        {front && (
          <button type="button" className="btn now" onClick={() => setPicking('now')}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="3.4" aria-hidden="true"><path d="M9 2v14M2 9h14" /></svg>
            카드 바로 추가
          </button>
        )}
        {isBreak && activeCard && <NoteEditor key={active.sessionId} card={activeCard} />}
      </section>

      <aside>
        <section className="pile" aria-labelledby="pile">
          <h2 id="pile">오늘 쌓은 카드</h2>
          <p className="pile-sum" aria-live="polite" aria-atomic="true"><b>{pile.length}장</b> <span>{formatDuration(seconds)}</span></p>
          <ol>
            {pile.slice(-4).reverse().map((s) => (
              <li key={s.id}>
                <span className="chip" style={{ background: cardById(cards, s.card_id)?.color ?? WHITE }} />
                <b>{s.card_name ?? '빠른 시작'}</b>
                <span>{formatDuration(s.focused_seconds)}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="next">
          <div className="row between">
            <h2 id="next">예약한 카드</h2>
            <span>
              {queue.length
                ? `${queue.length}장 · ${formatDuration(queue.reduce((a, p) => a + (cardById(cards, p.card_id)?.focus_minutes ?? 0) * 60, 0))}`
                : '아직 없어요'}
            </span>
          </div>
          <ul className="queue">
            {queue.map((p) => {
              const card = cardById(cards, p.card_id);
              if (!card) return null;
              return (
                <li key={p.id} style={{ background: card.color }}>
                  <b className="num">{card.focus_minutes}</b>
                  <b className="grow">{card.name}</b>
                  {waiting.indexOf(p) > 0 && (
                    <button type="button" className="icon-btn" aria-label={`${card.name} 앞으로 옮기기`} onClick={() => moveUp(p)}>
                      <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M3 11l6-6 6 6" /></svg>
                    </button>
                  )}
                  <button type="button" className="icon-btn" aria-label={`${card.name} 빼기`} onClick={() => void save((api) => api.removePlan(p.id))}><Cross /></button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="add" onClick={() => setPicking('later')}>카드 예약</button>
          {error && <p className="error">카드를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}
        </section>
      </aside>

      {picking && (
        <Picker
          mode={picking}
          timer={active}
          onPick={(card) => pick(card, picking)}
          onQuick={picking === 'now' ? quick : undefined}
          onNew={() => { setCreating(picking); setPicking(null); }}
          onClose={() => setPicking(null)}
        />
      )}
      {creating && settings && (
        <CardEditor
          card={null}
          initial={newCard(settings)}
          subjects={subjects}
          onCreated={(card) => pick(card, creating)}
          onClose={() => setCreating(null)}
        />
      )}
      {stopping && active?.phase === 'focus' && <StopDialog timer={active} onClose={() => setStopping(false)} />}
    </div>
  );
}
