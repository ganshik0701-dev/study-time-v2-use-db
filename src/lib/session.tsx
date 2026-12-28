import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createEngine, type Engine } from '../timer/engine';
import { errorMessage, type Api } from './api';
import { useAuth } from './auth';
import { zonedDate } from './time';
import { toast } from './toast';
import type { Card, Session, Subject } from './types';

const EngineContext = createContext<Engine | null>(null);

export function EngineProvider({ children }: { children: ReactNode }) {
  const { user, api } = useAuth();
  const qc = useQueryClient();
  const [engine] = useState(() => createEngine(user!.id, api!, () => qc.invalidateQueries()));
  useEffect(() => engine.run(), [engine]);
  return <EngineContext value={engine}>{children}</EngineContext>;
}

export function useEngine(): Engine {
  const engine = use(EngineContext);
  if (!engine) throw new Error('EngineProvider가 필요합니다.');
  return engine;
}

export const useTimer = () => {
  const { timer } = useEngine();
  return useSyncExternalStore(timer.subscribe, timer.get);
};
export const useNow = () => {
  const e = useEngine();
  return useSyncExternalStore(e.subscribe, e.getNow);
};
export const usePending = () => {
  const e = useEngine();
  return useSyncExternalStore(e.subscribe, e.getPending);
};

export function useApi(): Api {
  return useAuth().api!;
}

/** 저장하고, 화면을 새로 고치고, 실패하면 알린다. 성공 여부를 돌려준다. */
export function useSave() {
  const api = useApi();
  const qc = useQueryClient();
  return useCallback(
    async (work: (api: Api) => Promise<unknown>, done?: string): Promise<boolean> => {
      try {
        await work(api);
        if (done) toast(done);
        return true;
      } catch (e) {
        toast(errorMessage(e), true);
        return false;
      } finally {
        await qc.invalidateQueries();
      }
    },
    [api, qc],
  );
}

export const useSettings = () => {
  const api = useApi();
  return useQuery({ queryKey: ['settings'], queryFn: api.getSettings });
};
export const useSubjects = () => {
  const api = useApi();
  return useQuery({ queryKey: ['subjects'], queryFn: api.listSubjects });
};
export const useCards = () => {
  const api = useApi();
  return useQuery({ queryKey: ['cards'], queryFn: api.listCards });
};

export function useTodayDate(): string {
  const { data } = useSettings();
  const now = useNow();
  const tz = data?.timezone ?? 'Asia/Seoul';
  const minute = Math.floor(now / 60_000);
  return useMemo(() => zonedDate(minute * 60_000, tz), [minute, tz]);
}

const DAY = 86_400_000;

/** 오늘 놓은 카드와 오늘의 기록. 아직 보내지 못한 기록도 함께 센다. */
export function useToday() {
  const api = useApi();
  const today = useTodayDate();
  const { data: settings } = useSettings();
  const pending = usePending();
  const timer = useTimer();
  const plan = useQuery({ queryKey: ['plan', today], queryFn: () => api.listPlan(today) });
  const recent = useQuery({
    queryKey: ['recent', today],
    // 시간대와 관계없이 오늘이 모두 들어오도록 넉넉히 가져와 날짜로 거른다.
    queryFn: () =>
      api.listSessions({ since: new Date(Date.parse(`${today}T00:00:00Z`) - DAY).toISOString(), limit: 500 }),
  });

  const sessions = useMemo(() => {
    const tz = settings?.timezone ?? 'Asia/Seoul';
    const byId = new Map<string, Session>();
    for (const s of [...(recent.data ?? []), ...pending.map((p) => p.session)]) {
      if (zonedDate(s.started_at, tz) === today) byId.set(s.id, byId.get(s.id) ?? s);
    }
    return [...byId.values()].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  }, [recent.data, pending, settings, today]);

  const items = plan.data ?? [];
  const finished = new Set(sessions.filter((s) => s.stacked).map((s) => s.plan_item_id));
  const activeId = timer.phase === 'focus' ? timer.planItemId : null;
  return {
    today,
    ready: plan.isSuccess && recent.isSuccess,
    error: plan.error ?? recent.error,
    items,
    waiting: items.filter((p) => !finished.has(p.id) && p.id !== activeId),
    pile: sessions.filter((s) => s.stacked),
    seconds: sessions.reduce((a, s) => a + s.focused_seconds, 0),
  };
}

const SHAPES = [
  'M12 1L23 12L12 23L1 12Z',
  'M12 1.5a10.5 10.5 0 1 0 .01 0z',
  'M12 2L23.5 22H0.5z',
  'M2 2h20v20H2z',
  'M12 1l3.2 7.3 7.8.8-5.9 5.2 1.7 7.7L12 18l-6.8 4 1.7-7.7L1 9.1l7.8-.8z',
];
/** 유형이 없는 카드와 빠른 시작 */
export const NO_TYPE_SYMBOL = 'M12 1a11 11 0 1 0 .01 0zM12 6.5a5.5 5.5 0 1 1-.01 0z';

/** 유형마다 다른 기호 */
export function symbolOf(subjectId: string | null, subjects: Subject[]): string {
  const i = subjects.findIndex((s) => s.id === subjectId);
  return i < 0 ? NO_TYPE_SYMBOL : SHAPES[i % SHAPES.length]!;
}

export const cardById = (cards: Card[] | undefined, id: string | null) => cards?.find((c) => c.id === id);
