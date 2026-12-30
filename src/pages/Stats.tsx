import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Chip } from '../components/CardArt';
import { Confirm } from '../components/Dialog';
import { TrashIcon } from '../components/Icons';
import { WHITE } from '../lib/colors';
import { cardById, useApi, useCards, useSave, useSettings, useSubjects, useTodayDate } from '../lib/session';
import { NO_TYPE_SYMBOL, pattern, symbolOf } from '../lib/symbols';
import { addDays, chartTicks, formatDuration, monthRange, weekStart, zonedDate } from '../lib/time';
import type { DayStat, DaySubjectStat, Session, Subject } from '../lib/types';

type Unit = 'day' | 'week' | 'month';
const PAGE = 20;
const WEEKDAYS = '월화수목금토일';
const short = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;

function rangeOf(unit: Unit, date: string): [string, string] {
  if (unit === 'day') return [date, date];
  if (unit === 'month') return monthRange(date);
  const from = weekStart(date);
  return [from, addDays(from, 6)];
}

const EMPTY = '#DFE4E9';

/** 날짜별 공부 시간을 유형별 색으로 쌓은 막대 */
function Chart({ unit, days, parts, subjects, today }: { unit: Unit; days: DayStat[]; parts: DaySubjectStat[]; subjects: Subject[]; today: string }) {
  const ticks = chartTicks(Math.max(0, ...days.map((d) => d.focus_seconds)));
  const top = ticks.at(-1)!;
  const height = (seconds: number) => `${(seconds / top) * 100}%`;
  // 막대 안의 순서를 모든 날짜에서 같게 한다. 유형이 없는 기록은 맨 위에 둔다.
  const order = (id: string | null) => { const i = subjects.findIndex((s) => s.id === id); return i < 0 ? subjects.length : i; };
  return (
    <div className="chart-box">
      <div className="grid" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: height(t) }}>{formatDuration(t)}</span>)}</div>
      <ol className={`chart ${unit}`}>
        {days.map((d, i) => (
          <li key={d.day} className={d.day === today ? 'today-col' : ''} title={`${short(d.day)} ${formatDuration(d.focus_seconds)}`}>
            <div className="col">
              {/* 오지 않은 날은 0분이 아니라 빈칸으로 둔다. */}
              {d.day <= today && <span className={unit === 'month' ? 'sr-only' : ''}>{formatDuration(d.focus_seconds)}</span>}
              {d.focus_seconds > 0 && (
                <div className="bar-stack" style={{ height: height(d.focus_seconds) }}>
                  {parts.filter((p) => p.day === d.day).sort((a, b) => order(b.subject_id) - order(a.subject_id)).map((p) => (
                    <i
                      key={p.subject_id ?? ''}
                      style={{
                        flexGrow: p.focus_seconds, backgroundColor: subjects.find((s) => s.id === p.subject_id)?.color ?? EMPTY,
                        backgroundImage: unit === 'month' ? undefined : pattern(symbolOf(p.subject_id, subjects), 34, 0.16),
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
            <b aria-label={short(d.day)}>
              {unit === 'week' ? WEEKDAYS[i] : unit === 'day' ? short(d.day) : (i % 5 === 0 ? i + 1 : '')}
              {unit === 'week' && d.day === today && <small>오늘</small>}
            </b>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Stats() {
  const api = useApi();
  const save = useSave();
  const today = useTodayDate();
  const { data: settings } = useSettings();
  const { data: cards } = useCards();
  const { data: subjects = [] } = useSubjects();
  const [unit, setUnit] = useState<Unit>('week');
  const [anchor, setAnchor] = useState<string | null>(null);
  const [by, setBy] = useState<'subject' | 'card'>('subject');
  const [deleting, setDeleting] = useState<Session | null>(null);

  const [from, to] = rangeOf(unit, anchor ?? today);
  const daily = useQuery({ queryKey: ['daily', from, to], queryFn: () => api.getDaily(from, to) });
  const parts = useQuery({ queryKey: ['parts', from, to], queryFn: () => api.getDailyBySubject(from, to) });
  const groups = useQuery({
    queryKey: ['groups', by, from, to],
    queryFn: () => (by === 'subject' ? api.getBySubject(from, to) : api.getByCard(from, to)),
  });
  const summary = useQuery({ queryKey: ['summary', today], queryFn: api.getSummary });
  const log = useInfiniteQuery({
    queryKey: ['log'],
    queryFn: ({ pageParam }) => api.listSessions({ before: pageParam, limit: PAGE }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => (last.length === PAGE ? last.at(-1)!.started_at : undefined),
  });

  const days = daily.data ?? [];
  const total = days.reduce((a, d) => a + d.focus_seconds, 0);
  const count = days.reduce((a, d) => a + d.completed_count, 0);
  const legend = [
    ...subjects.map((s) => s.id).filter((id) => parts.data?.some((p) => p.subject_id === id)),
    ...(parts.data?.some((p) => !subjects.some((s) => s.id === p.subject_id)) ? [null] : []),
  ];
  const rows = groups.data ?? [];
  const maxRow = Math.max(1, ...rows.map((r) => r.focus_seconds));
  const label = unit === 'day' ? short(from) : unit === 'month' ? `${from.slice(0, 4)}년 ${Number(from.slice(5, 7))}월` : `${short(from)} ~ ${short(to)}`;
  const tz = settings?.timezone ?? 'Asia/Seoul';
  const time = new Intl.DateTimeFormat('ko-KR', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false });
  const logDays = new Map<string, Session[]>();
  for (const s of log.data?.pages.flat() ?? []) {
    const day = zonedDate(s.started_at, tz);
    logDays.set(day, [...(logDays.get(day) ?? []), s]);
  }
  const lastDay = [...logDays.keys()].at(-1);
  return (
    <>
      <div className="row between wrap-row">
        <h1>{count}장, {formatDuration(total)}</h1>
        <div className="row wrap-row">
          <div className="tabs" role="group" aria-label="기간">
            {([['day', '일'], ['week', '주'], ['month', '월']] as const).map(([u, l]) => (
              <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)}>{l}</button>
            ))}
          </div>
          <button type="button" className="icon-btn" aria-label="이전 기간" onClick={() => setAnchor(addDays(from, -1))}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3.2" aria-hidden="true"><path d="M13 3l-7 7 7 7" /></svg>
          </button>
          <b>{label}</b>
          <button type="button" className="icon-btn" aria-label="다음 기간" disabled={to >= today} onClick={() => setAnchor(addDays(to, 1))}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="3.2" aria-hidden="true"><path d="M7 3l7 7-7 7" /></svg>
          </button>
        </div>
      </div>
      {(daily.error || parts.error || groups.error || log.error) && <p className="error">통계를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}

      <div className="stats">
        <section className="panel grow-2">
          <div className="row between wrap-row">
            <h2>{unit === 'month' ? '날짜별' : unit === 'week' ? '요일별' : '하루'}</h2>
            <ul className="legend">
              {legend.map((id) => {
                const subject = subjects.find((s) => s.id === id);
                return <li key={id ?? ''}><Chip color={subject?.color ?? EMPTY} symbol={symbolOf(id, subjects)} />{subject?.name ?? '미분류'}</li>;
              })}
            </ul>
          </div>
          <Chart unit={unit} days={days} parts={parts.data ?? []} subjects={subjects} today={today} />
        </section>
        <section className="panel grow-1" aria-label="나눠 보기">
          <div className="tabs full" role="group" aria-label="통계 기준">
            <button type="button" aria-pressed={by === 'subject'} onClick={() => setBy('subject')}>유형별</button>
            <button type="button" aria-pressed={by === 'card'} onClick={() => setBy('card')}>카드별</button>
          </div>
          <ul className="bars">
            {rows.map((r) => {
              const card = by === 'card' ? cardById(cards, r.id) : undefined;
              const color = r.color ?? card?.color ?? EMPTY;
              const symbol = by === 'subject' ? symbolOf(r.id, subjects) : card ? symbolOf(card.subject_id, subjects) : NO_TYPE_SYMBOL;
              return (
                <li key={`${r.id}-${r.name}`}>
                  <div className="row between"><b>{r.name ?? (by === 'subject' ? '미분류' : '빠른 시작')}</b><b>{formatDuration(r.focus_seconds)}</b></div>
                  <div className="track"><span style={{ width: `${(r.focus_seconds / maxRow) * 100}%`, backgroundColor: color, backgroundImage: pattern(symbol, 30, 0.16) }} /></div>
                </li>
              );
            })}
            {groups.isSuccess && !rows.length && <li>이 기간에는 기록이 없어요.</li>}
          </ul>
          {summary.data && <p className="hint">전체 {summary.data.total_completed}장 · {formatDuration(summary.data.total_seconds)}</p>}
        </section>
      </div>

      <section className="log" aria-labelledby="log">
        <h2 id="log">최근 기록</h2>
        {[...logDays].map(([day, list]) => (
          <section key={day} aria-label={short(day)}>
            <h3>
              <b>{day === today ? `오늘 · ${short(day)}` : `${short(day)} (${WEEKDAYS[(new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7]})`}</b>
              {/* 뒤에 더 불러올 기록이 있으면 마지막 날의 합계는 아직 정확하지 않다. */}
              {(day !== lastDay || !log.hasNextPage) && <span>{list.filter((s) => s.stacked).length}장 · {formatDuration(list.reduce((a, s) => a + s.focused_seconds, 0))}</span>}
            </h3>
            <ul>
              {list.map((s) => (
                <li key={s.id}>
                  <span className="at">{time.format(new Date(s.started_at))}</span>
                  <Chip color={cardById(cards, s.card_id)?.color ?? WHITE} symbol={symbolOf(s.subject_id, subjects)} />
                  <b className="grow">{s.card_name ?? '빠른 시작'}</b>
                  {!s.completed && <span className="state">{s.stacked ? '일찍 끝냄' : '중단'}</span>}
                  <span>{formatDuration(s.focused_seconds)}</span>
                  <button type="button" className="ghost" aria-label={`${short(day)} ${time.format(new Date(s.started_at))} 기록 삭제`} onClick={() => setDeleting(s)}><TrashIcon /></button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {log.isSuccess && !log.data.pages[0]?.length && <p>첫 카드를 쌓으면 여기에 기록돼요.</p>}
        {log.hasNextPage && <button type="button" className="btn small more" onClick={() => void log.fetchNextPage()}>더 보기</button>}
      </section>

      {deleting && (
        <Confirm
          title="기록을 삭제할까요?"
          text={`${deleting.card_name ?? '빠른 시작'} ${formatDuration(deleting.focused_seconds)} 기록이 통계에서도 빠져요. 되돌릴 수 없어요.`}
          action="삭제하기"
          onConfirm={() => void save((a) => a.deleteSession(deleting.id), '기록을 삭제했어요.')}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  );
}
