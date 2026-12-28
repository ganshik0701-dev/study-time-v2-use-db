import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Confirm } from '../components/Dialog';
import { useApi, useCards, useSave, useSettings, useTodayDate } from '../lib/session';
import { addDays, formatDuration, monthRange, weekStart } from '../lib/time';
import type { Session } from '../lib/types';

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

export function Stats() {
  const api = useApi();
  const save = useSave();
  const today = useTodayDate();
  const { data: settings } = useSettings();
  const { data: cards } = useCards();
  const [unit, setUnit] = useState<Unit>('week');
  const [anchor, setAnchor] = useState<string | null>(null);
  const [by, setBy] = useState<'subject' | 'card'>('subject');
  const [deleting, setDeleting] = useState<Session | null>(null);

  const [from, to] = rangeOf(unit, anchor ?? today);
  const daily = useQuery({ queryKey: ['daily', from, to], queryFn: () => api.getDaily(from, to) });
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
  const max = Math.max(1, ...days.map((d) => d.focus_seconds));
  const rows = groups.data ?? [];
  const maxRow = Math.max(1, ...rows.map((r) => r.focus_seconds));
  const label = unit === 'day' ? short(from) : unit === 'month' ? `${from.slice(0, 4)}년 ${Number(from.slice(5, 7))}월` : `${short(from)} ~ ${short(to)}`;
  const time = new Intl.DateTimeFormat('ko-KR', {
    timeZone: settings?.timezone, month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  });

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
      {(daily.error || groups.error || log.error) && <p className="error">통계를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>}

      <div className="stats">
        <section className="panel grow-2">
          <h2>{unit === 'month' ? '날짜별' : unit === 'week' ? '요일별' : '하루'}</h2>
          <ol className={`chart ${unit}`}>
            {days.map((d, i) => (
              <li key={d.day} title={`${short(d.day)} ${formatDuration(d.focus_seconds)}`}>
                <span className={unit === 'month' ? 'sr-only' : ''}>{formatDuration(d.focus_seconds)}</span>
                <i className={d.focus_seconds === max ? 'top-day' : ''} style={{ height: `${(d.focus_seconds / max) * 200}px` }} />
                <b aria-label={short(d.day)}>{unit === 'week' ? WEEKDAYS[i] : unit === 'day' ? short(d.day) : (i % 5 === 0 ? i + 1 : '')}</b>
              </li>
            ))}
          </ol>
        </section>
        <section className="panel grow-1" aria-label="나눠 보기">
          <div className="tabs full" role="group" aria-label="통계 기준">
            <button type="button" aria-pressed={by === 'subject'} onClick={() => setBy('subject')}>유형별</button>
            <button type="button" aria-pressed={by === 'card'} onClick={() => setBy('card')}>카드별</button>
          </div>
          <ul className="bars">
            {rows.map((r) => (
              <li key={`${r.id}-${r.name}`}>
                <div className="row between"><b>{r.name ?? (by === 'subject' ? '미분류' : '빠른 시작')}</b><b>{formatDuration(r.focus_seconds)}</b></div>
                <div className="track"><span style={{ width: `${(r.focus_seconds / maxRow) * 100}%`, background: r.color ?? cards?.find((c) => c.id === r.id)?.color ?? '#FFD93B' }} /></div>
              </li>
            ))}
            {groups.isSuccess && !rows.length && <li>이 기간에는 기록이 없어요.</li>}
          </ul>
          {summary.data && <p className="hint">전체 {summary.data.total_completed}장 · {formatDuration(summary.data.total_seconds)}</p>}
        </section>
      </div>

      <section className="log" aria-labelledby="log">
        <h2 id="log">최근 기록</h2>
        <div className="scroll">
          <table>
            <thead><tr><th scope="col">시작</th><th scope="col">카드</th><th scope="col">공부 시간</th><th scope="col">상태</th><th scope="col">관리</th></tr></thead>
            <tbody>
              {log.data?.pages.flat().map((s) => (
                <tr key={s.id}>
                  <td>{time.format(new Date(s.started_at))}</td>
                  <td><b>{s.card_name ?? '빠른 시작'}</b></td>
                  <td>{formatDuration(s.focused_seconds)}</td>
                  <td>{s.completed ? <b className="done">완료</b> : s.stacked ? '일찍 끝냄' : '중단'}</td>
                  <td><button type="button" aria-label={`${time.format(new Date(s.started_at))} 기록 삭제`} onClick={() => setDeleting(s)}>삭제</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {log.isSuccess && !log.data.pages[0]?.length && <p>첫 카드를 쌓으면 여기에 기록돼요.</p>}
        {log.hasNextPage && <button type="button" className="more" onClick={() => void log.fetchNextPage()}>더 보기</button>}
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
