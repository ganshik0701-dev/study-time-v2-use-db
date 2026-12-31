import { useState, type ReactNode } from 'react';
import { Chip, Corner, Fill } from '../components/CardArt';
import { CardEditor } from '../components/CardEditor';
import { Dialog } from '../components/Dialog';
import { CUP, CheckIcon, CrossIcon, PauseIcon, PlayIcon, PlusIcon, StopIcon, UpIcon } from '../components/Icons';
import { groupPile, newCard } from '../lib/cards';
import { WHITE, tintOf } from '../lib/colors';
import { cardById, useCards, useEngine, useNow, useSave, useSettings, useSubjects, useTimer, useToday } from '../lib/session';
import { NO_TYPE_SYMBOL, pattern, symbolOf } from '../lib/symbols';
import { formatClock, formatDuration, formatTime } from '../lib/time';
import type { Card, PlanItem } from '../lib/types';
import { MIN_SESSION_MS, elapsed, remaining, type ActiveTimer } from '../timer/core';

const FAN_MAX = 6;
const BREAK_COLOR = '#FFE88A';

interface FaceProps {
  color: string;
  symbol: string;
  minutes: number;
  status: string;
  name: string;
  memo: string;
}

function Face({ color, symbol, minutes, status, name, memo, className = '', fill, icon, clock, sub }: FaceProps & {
  className?: string; fill?: ReactNode; icon?: ReactNode; clock: ReactNode; sub?: string;
}) {
  return (
    <article className={`pcard front ${className}`} style={{ background: tintOf(color) }}>
      {fill}
      <Corner minutes={minutes} symbol={symbol} />
      <Corner minutes={minutes} symbol={symbol} bottom />
      <span className="pill">{icon}<span aria-live="polite">{status}</span></span>
      {clock}
      <h2>{name}</h2>
      {sub && <span className="progress">{sub}</span>}
      {memo && <span className="memo">{memo}</span>}
    </article>
  );
}

/** 진행 중인 카드. 공부하면 차오르고, 쉬는 동안에는 줄어든다. */
function RunningFace({ timer, timezone, ...face }: FaceProps & { timer: ActiveTimer; timezone: string }) {
  const now = useNow();
  const left = remaining(timer, now);
  const done = elapsed(timer, now);
  const isBreak = timer.phase === 'break';
  const percent = ((isBreak ? left : done) / timer.plannedMs) * 100;
  const end = timer.running ? ` · ${formatTime(now + left, timezone)} 끝` : '';
  return (
    <Face
      {...face}
      className={timer.running ? '' : 'paused'}
      fill={<Fill color={face.color} symbol={isBreak ? null : face.symbol} percent={percent} notch />}
      icon={!timer.running && <PauseIcon size={13} />}
      clock={<span className={timer.running && left <= 10_000 ? 'clock urgent' : 'clock'} role="timer">{formatClock(left)}</span>}
      sub={`${Math.floor(done / 60_000)}분 지남${end}`}
    />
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
          <button key={c.id} type="button" className="mini" style={{ backgroundColor: c.color, backgroundImage: pattern(symbolOf(c.subject_id, subjects), 44) }} onClick={() => onPick(c)}>
            <Corner minutes={c.focus_minutes} symbol={symbolOf(c.subject_id, subjects)} />
            <span className="tag"><b>{c.name}</b><small>휴식 {c.break_minutes}분</small></span>
          </button>
        ))}
        {onQuick && settings && (
          <button type="button" className="mini" onClick={onQuick}>
            <Corner minutes={settings.focus_minutes} symbol={NO_TYPE_SYMBOL} />
            <span className="tag"><b>빠른 시작</b><small>카드 없이 바로 시작</small></span>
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

function StopDialog({ timer, symbol, count, onClose }: { timer: ActiveTimer; symbol: string; count: number; onClose(): void }) {
  const engine = useEngine();
  const ms = elapsed(timer, useNow());
  const end = (stack: boolean) => {
    engine.stop(stack);
    onClose();
  };
  const enough = ms >= MIN_SESSION_MS;
  const studied = formatDuration(ms / 1000);
  return (
    <Dialog title="여기까지 할까요?" onClose={onClose}>
      <div className="row">
        <Chip color={timer.color} symbol={symbol} big />
        <span className="grow">
          <b>{timer.cardName ?? '빠른 시작'}</b>
          <small className="sub">{enough ? `${formatDuration(timer.plannedMs / 1000)} 중 ${studied} 공부했어요` : '1분이 안 돼 기록되지 않고, 카드도 쌓이지 않아요.'}</small>
        </span>
        <span className="bar" aria-hidden="true"><span style={{ width: `${(ms / timer.plannedMs) * 100}%` }} /></span>
      </div>
      <div className="choices">
        {enough && (
          <button type="button" className="choice primary" onClick={() => end(true)}>
            <CheckIcon /><span><b>쌓고 끝내기</b><small>카드 1장으로 쌓여요 · 오늘 {count}장 → {count + 1}장</small></span>
          </button>
        )}
        <button type="button" className="choice" onClick={() => end(false)}>
          <StopIcon />
          <span>
            <b>{enough ? '쌓지 않고 그만하기' : '그만하기'}</b>
            <small>{enough ? `공부 시간 ${studied}만 기록돼요 · 오늘 ${count}장 그대로` : '기록 없이 끝나요'}</small>
          </span>
        </button>
        <button type="button" className="text-btn" onClick={onClose}>계속 공부하기</button>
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

  const groups = groupPile(pile);
  const stacked = groups.reduce((a, g) => a + g.seconds, 0);
  const loose = seconds - stacked;
  const colorOf = (id: string | null) => cardById(cards, id)?.color ?? WHITE;

  const front: FaceProps | null = active
    ? {
        color: isBreak ? BREAK_COLOR : active.color,
        minutes: active.plannedMs / 60_000,
        symbol: isBreak ? CUP : symbolOf(active.subjectId, subjects),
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
                style={{ background: tintOf(colorOf(s.card_id)), transform: `rotate(${(3 - (back.length - i) * step).toFixed(1)}deg)` }}
              >
                <Fill color={colorOf(s.card_id)} symbol={symbolOf(s.subject_id, subjects)} percent={s.completed ? 100 : (s.focused_seconds / s.planned_seconds) * 100} />
                <Corner minutes={Math.floor(s.focused_seconds / 60)} symbol={symbolOf(s.subject_id, subjects)} />
              </div>
            ))}
          </div>

          {front ? (
            active
              ? <RunningFace {...front} timer={active} timezone={settings?.timezone ?? 'Asia/Seoul'} />
              : <Face {...front} clock={<span className="clock">{formatClock(front.minutes * 60_000)}</span>} />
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
                  <button type="button" className="btn primary" onClick={engine.toggle}>{active.running ? <PauseIcon /> : <PlayIcon />}{active.running ? '일시정지' : '이어서 하기'}</button>
                  <button type="button" className="btn" onClick={() => (isBreak ? engine.stop() : setStopping(true))}>{!isBreak && <StopIcon />}{isBreak ? '건너뛰기' : '그만하기'}</button>
                </>
              ) : (
                <>
                  <button type="button" className="btn primary" onClick={() => engine.start(nextCard!, next!.id)}><PlayIcon />시작</button>
                  <button type="button" className="btn" onClick={() => void save((api) => api.removePlan(next!.id))}>빼기</button>
                </>
              )}
            </div>
          )}
        </div>
        {front && (
          <button type="button" className="now" onClick={() => setPicking('now')}>
            <PlusIcon />
            <span>
              <b>{active && !isBreak ? '다른 카드로 바꾸기' : '다른 카드 바로 시작'}</b>
              <small>{isBreak ? '휴식을 끝내고 바로 시작해요' : active ? '지금 카드는 쌓고 바로 시작해요' : '예약보다 먼저 시작해요'}</small>
            </span>
          </button>
        )}
        {isBreak && activeCard && <NoteEditor key={active.sessionId} card={activeCard} />}
      </section>

      <aside>
        <section className="pile" aria-labelledby="pile">
          <h2 id="pile">오늘 쌓은 카드</h2>
          <p className="pile-sum" aria-live="polite" aria-atomic="true"><b>{pile.length}장</b> <span>{formatDuration(seconds)}</span></p>
          {groups.length > 0 && (
            <div className="share" aria-hidden="true">
              {groups.map((g) => <i key={g.key} style={{ flexGrow: g.seconds, background: colorOf(g.card_id) }} />)}
            </div>
          )}
          <ul>
            {groups.map((g) => (
              <li key={g.key}>
                <Chip color={colorOf(g.card_id)} symbol={symbolOf(g.subject_id, subjects)} />
                <b>{cardById(cards, g.card_id)?.name ?? g.name ?? '빠른 시작'}</b>
                <span className="times">{g.count}장</span>
                <span>{formatDuration(g.seconds)}</span>
              </li>
            ))}
            {loose >= 60 && <li className="loose"><span>쌓지 않은 공부</span><span>{formatDuration(loose)}</span></li>}
          </ul>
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
              const at = waiting.indexOf(p);
              return (
                <li key={p.id}>
                  <span className={at ? 'order' : 'order first'}>{at ? at + 1 : '다음'}</span>
                  <Chip color={card.color} symbol={symbolOf(card.subject_id, subjects)} big />
                  <span className="grow"><b>{card.name}</b><small className="sub">{card.focus_minutes}분</small></span>
                  <button type="button" className="ghost" aria-label={`${card.name} 앞으로 옮기기`} disabled={!at} onClick={() => moveUp(p)}><UpIcon /></button>
                  <button type="button" className="ghost" aria-label={`${card.name} 빼기`} onClick={() => void save((api) => api.removePlan(p.id))}><CrossIcon /></button>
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
      {stopping && active?.phase === 'focus' && <StopDialog timer={active} symbol={symbolOf(active.subjectId, subjects)} count={pile.length} onClose={() => setStopping(false)} />}
    </div>
  );
}
