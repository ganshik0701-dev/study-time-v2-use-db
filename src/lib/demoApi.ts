import { ApiError, type Api } from './api';
import { SYMBOLS } from './symbols';
import { addDays, zonedDate } from './time';
import type { Card, DaySubjectStat, GroupStat, PlanItem, Session, Settings, Subject } from './types';

// 체험 모드: Supabase 설정이 없을 때 이 브라우저에만 저장한다.
interface Data {
  settings: Settings;
  subjects: Subject[];
  cards: Card[];
  plan: PlanItem[];
  sessions: Session[];
}

const KEY = 'st2.demo';

function seed(timezone: string): Data {
  const math: Subject = { id: crypto.randomUUID(), name: '수학', color: '#8FD3FF', symbol: 'diamond', archived_at: null };
  const eng: Subject = { id: crypto.randomUUID(), name: '영어', color: '#FFB8D2', symbol: 'circle', archived_at: null };
  const situation: Subject = { id: crypto.randomUUID(), name: '상황', color: '#9BE3B4', symbol: 'triangle', archived_at: null };
  const card = (name: string, subject: Subject, focus: number, rest: number, color: string): Card => ({
    id: crypto.randomUUID(), name, subject_id: subject.id, focus_minutes: focus, break_minutes: rest,
    color, sound_enabled: true, notify_enabled: false, note: '', archived_at: null,
  });
  return {
    settings: {
      timezone, focus_minutes: 30, break_minutes: 10, sound_enabled: true, notify_enabled: false,
      legacy_focus_seconds: 0, legacy_session_count: 0,
    },
    subjects: [math, eng, situation],
    cards: [
      card('수학 문제풀이', math, 40, 10, '#8FD3FF'),
      card('영어 단어', eng, 25, 5, '#FFB8D2'),
      card('이동 중 복습', situation, 15, 5, '#9BE3B4'),
    ],
    plan: [],
    sessions: [],
  };
}

export function demoApi(storage: Storage, timezone: string): Api {
  const read = (): Data => {
    const saved = storage.getItem(KEY);
    if (saved) {
      const data = JSON.parse(saved) as Data;
      for (const s of data.sessions) s.stacked ??= s.completed;
      // 문양을 고를 수 없던 때의 유형은 그때 보이던 문양을 그대로 쓴다.
      data.subjects.forEach((s, i) => (s.symbol ??= SYMBOLS[i % 5]![0]));
      return data;
    }
    const data = seed(timezone);
    storage.setItem(KEY, JSON.stringify(data));
    return data;
  };
  const write = async (change: (d: Data) => void) => {
    const data = read();
    change(data);
    storage.setItem(KEY, JSON.stringify(data));
  };
  const patchById = (list: { id: string }[], id: string, patch: object) => {
    const row = list.find((x) => x.id === id);
    if (!row) throw new ApiError('not found', 404);
    Object.assign(row, patch);
  };
  const dayOf = (d: Data, s: Session) => zonedDate(s.started_at, d.settings.timezone);
  const between = (d: Data, from: string, to: string) =>
    d.sessions.filter((s) => dayOf(d, s) >= from && dayOf(d, s) <= to);
  const group = (list: Session[], key: (s: Session) => Omit<GroupStat, 'focus_seconds' | 'completed_count'>) => {
    const map = new Map<string, GroupStat>();
    for (const s of list) {
      const k = key(s);
      const id = JSON.stringify([k.id, k.name]);
      const row = map.get(id) ?? { ...k, focus_seconds: 0, completed_count: 0 };
      row.focus_seconds += s.focused_seconds;
      row.completed_count += Number(s.stacked);
      map.set(id, row);
    }
    return [...map.values()].sort((a, b) => b.focus_seconds - a.focus_seconds);
  };
  const checkName = (d: Data, name: string, self?: string) => {
    const norm = name.trim().toLowerCase();
    if (d.subjects.some((s) => s.id !== self && !s.archived_at && s.name.trim().toLowerCase() === norm)) {
      throw new ApiError('duplicate', 409, '23505');
    }
  };

  return {
    getSettings: async () => read().settings,
    updateSettings: (patch) => write((d) => Object.assign(d.settings, patch)),

    listSubjects: async () => read().subjects,
    addSubject: (input) =>
      write((d) => {
        checkName(d, input.name);
        d.subjects.push({ ...input, id: crypto.randomUUID(), archived_at: null });
      }),
    deleteSubject: (id) =>
      write((d) => {
        d.subjects = d.subjects.filter((s) => s.id !== id);
        for (const row of [...d.cards, ...d.sessions]) if (row.subject_id === id) row.subject_id = null;
      }),
    updateSubject: (id, patch) =>
      write((d) => {
        if (patch.name) checkName(d, patch.name, id);
        patchById(d.subjects, id, patch);
      }),

    listCards: async () => read().cards,
    async addCard(input) {
      const card: Card = { ...input, id: crypto.randomUUID(), archived_at: null };
      await write((d) => void d.cards.push(card));
      return card;
    },
    updateCard: (id, patch) => write((d) => patchById(d.cards, id, patch)),
    deleteCard: (id) =>
      write((d) => {
        d.cards = d.cards.filter((c) => c.id !== id);
        d.plan = d.plan.filter((p) => p.card_id !== id);
        for (const s of d.sessions) if (s.card_id === id) Object.assign(s, { card_id: null, plan_item_id: null });
      }),

    listPlan: async (date) =>
      read().plan.filter((p) => p.plan_date === date).sort((a, b) => a.position - b.position),
    addPlan: (card_id, plan_date, position) =>
      write((d) => void d.plan.push({ id: crypto.randomUUID(), card_id, plan_date, position })),
    movePlan: (id, position) => write((d) => patchById(d.plan, id, { position })),
    removePlan: (id) => write((d) => void (d.plan = d.plan.filter((p) => p.id !== id))),

    saveSession: (session) =>
      write((d) => {
        if (d.sessions.some((s) => s.id === session.id)) return;
        const known = d.cards.some((c) => c.id === session.card_id);
        d.sessions.push(known ? session : { ...session, card_id: null, plan_item_id: null });
      }),
    listSessions: async ({ since, before, limit }) =>
      read()
        .sessions.filter((s) => (!since || s.started_at >= since) && (!before || s.started_at < before))
        .sort((a, b) => b.started_at.localeCompare(a.started_at))
        .slice(0, limit),
    deleteSession: (id) => write((d) => void (d.sessions = d.sessions.filter((s) => s.id !== id))),

    async getSummary() {
      const d = read();
      const today = zonedDate(Date.now(), d.settings.timezone);
      const sum = (list: Session[]) => ({
        seconds: list.reduce((a, s) => a + s.focused_seconds, 0),
        completed: list.filter((s) => s.stacked).length,
      });
      const t = sum(between(d, today, today));
      const all = sum(d.sessions);
      return {
        today_seconds: t.seconds,
        today_completed: t.completed,
        total_seconds: all.seconds + d.settings.legacy_focus_seconds,
        total_completed: all.completed + d.settings.legacy_session_count,
      };
    },
    async getDaily(from, to) {
      const d = read();
      const rows = [];
      for (let day = from; day <= to; day = addDays(day, 1)) {
        const list = between(d, day, day);
        rows.push({
          day,
          focus_seconds: list.reduce((a, s) => a + s.focused_seconds, 0),
          completed_count: list.filter((s) => s.stacked).length,
        });
      }
      return rows;
    },
    async getDailyBySubject(from, to) {
      const d = read();
      const map = new Map<string, DaySubjectStat>();
      for (const s of between(d, from, to)) {
        const day = dayOf(d, s);
        const subject_id = d.subjects.some((x) => x.id === s.subject_id) ? s.subject_id : null;
        const row = map.get(`${day}/${subject_id}`) ?? { day, subject_id, focus_seconds: 0 };
        row.focus_seconds += s.focused_seconds;
        map.set(`${day}/${subject_id}`, row);
      }
      return [...map.values()].sort((a, b) => a.day.localeCompare(b.day));
    },
    async getBySubject(from, to) {
      const d = read();
      return group(between(d, from, to), (s) => {
        const sub = d.subjects.find((x) => x.id === s.subject_id);
        return { id: sub?.id ?? null, name: sub?.name ?? null, color: sub?.color ?? null };
      });
    },
    async getByCard(from, to) {
      const d = read();
      return group(between(d, from, to), (s) => ({
        id: s.card_id,
        name: d.cards.find((c) => c.id === s.card_id)?.name ?? s.card_name,
        color: null,
      }));
    },

    deleteAccount: async () => storage.removeItem(KEY),
  };
}
