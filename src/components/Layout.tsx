import { useEffect, useState, useSyncExternalStore } from 'react';
import { NavLink, Outlet } from 'react-router';
import { isDemo, useAuth } from '../lib/auth';
import { useEngine, useNow, usePending, useTimer } from '../lib/session';
import { formatClock } from '../lib/time';
import { toastStore } from '../lib/toast';
import { remaining } from '../timer/core';
import { discard } from '../timer/outbox';
import { Dialog } from './Dialog';
import { MenuIcon } from './Icons';

const MENU = [['/', '오늘', 'today'], ['/cards', '카드', 'cards'], ['/stats', '통계', 'stats'], ['/settings', '설정', 'settings']] as const;

function useTitle() {
  const timer = useTimer();
  const now = useNow();
  const clock = timer.phase === 'idle' ? '' : formatClock(remaining(timer, now));
  const label =
    timer.phase === 'idle' ? '' : !timer.running ? '일시정지' : timer.phase === 'break' ? '휴식 중' : timer.cardName ?? '공부 중';
  useEffect(() => {
    document.title = clock ? `[${clock}] ${label} - 스터디 타임` : '스터디 타임';
  }, [clock, label]);
}

function useOnline() {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('online', notify);
      window.addEventListener('offline', notify);
      return () => {
        window.removeEventListener('online', notify);
        window.removeEventListener('offline', notify);
      };
    },
    () => navigator.onLine,
  );
}

function PendingBadge() {
  const pending = usePending();
  const engine = useEngine();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const failed = pending.filter((p) => p.failed);
  if (!pending.length) return null;
  return (
    <>
      <button type="button" className="badge" onClick={() => (failed.length ? setOpen(true) : void engine.send())}>
        {failed.length ? `저장하지 못한 기록 ${failed.length}건` : `저장 대기 ${pending.length}건`}
      </button>
      {open && (
        <Dialog title="저장하지 못한 기록" onClose={() => setOpen(false)}>
          <p className="lead">시간 정보가 올바르지 않아 저장할 수 없는 기록이에요. 확인한 뒤 지울 수 있어요.</p>
          <ul className="plain">
            {failed.map(({ session: s }) => (
              <li key={s.id} className="row between">
                <span>{s.card_name ?? '빠른 시작'} · {Math.floor(s.focused_seconds / 60)}분</span>
                <button type="button" className="btn small" onClick={() => { discard(localStorage, user!.id, s.id); void engine.send(); }}>
                  지우기
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </>
  );
}

export function Layout() {
  useTitle();
  const online = useOnline();
  const toast = useSyncExternalStore(toastStore.subscribe, toastStore.get);
  return (
    <>
      <header className="top">
        <div className="wrap top-in">
          <span className="logo"><i /><i />스터디 타임</span>
          {isDemo && <span className="demo">체험 모드<span> · 이 브라우저에만 저장</span></span>}
          <PendingBadge />
          <nav aria-label="주 메뉴">
            {MENU.map(([to, label, icon]) => <NavLink key={to} to={to} end><MenuIcon name={icon} />{label}</NavLink>)}
          </nav>
        </div>
      </header>
      {!online && <p className="notice">오프라인이에요. 공부 기록은 연결되면 저장돼요.</p>}
      <main className="wrap page"><Outlet /></main>
      <div className="toast-area" aria-live="polite">
        {/* popover로 띄워 열린 창 위에도 보이게 한다. */}
        {toast && (
          <div key={toast.id} popover="manual" ref={(el) => el?.showPopover()} className={toast.error ? 'toast error' : 'toast'}>{toast.text}</div>
        )}
      </div>
    </>
  );
}
