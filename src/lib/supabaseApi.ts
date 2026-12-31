import type { SupabaseClient } from '@supabase/supabase-js';
import { ApiError, type Api } from './api';
import type { Card, DayStat, DaySubjectStat, GroupStat, PlanItem, Session, Settings, Subject, Summary } from './types';

interface Result {
  data: unknown;
  error: { message: string; code?: string } | null;
  status: number;
}

async function run<T>(request: PromiseLike<Result>): Promise<T> {
  let result: Result;
  try {
    result = await request;
  } catch (e) {
    throw new ApiError(e instanceof Error ? e.message : 'network error', 0);
  }
  if (result.error) throw new ApiError(result.error.message, result.status, result.error.code || null);
  return result.data as T;
}

/** 다른 기기에서 이미 지운 행은 오류 없이 0건이 된다. */
async function one(request: PromiseLike<Result>): Promise<void> {
  const rows = await run<unknown[]>(request);
  if (!rows.length) throw new ApiError('not found', 404);
}

export function supabaseApi(db: SupabaseClient, userId: string): Api {
  return {
    async getSettings() {
      const rows = await run<Settings[]>(db.from('user_settings').select('*').eq('user_id', userId));
      if (!rows[0]) throw new ApiError('settings not found', 404);
      return rows[0];
    },
    updateSettings: (patch) => one(db.from('user_settings').update(patch).eq('user_id', userId).select('user_id')),

    listSubjects: () => run<Subject[]>(db.from('subjects').select('*').order('created_at')),
    addSubject: (input) => run(db.from('subjects').insert(input)),
    deleteSubject: (id) => run(db.from('subjects').delete().eq('id', id)),
    updateSubject: (id, patch) => one(db.from('subjects').update(patch).eq('id', id).select('id')),

    listCards: () => run<Card[]>(db.from('timer_cards').select('*').order('created_at')),
    addCard: (input) => run<Card>(db.from('timer_cards').insert(input).select().single()),
    updateCard: (id, patch) => one(db.from('timer_cards').update(patch).eq('id', id).select('id')),
    deleteCard: (id) => run(db.from('timer_cards').delete().eq('id', id)),

    listPlan: (date) => run<PlanItem[]>(db.from('plan_items').select('*').eq('plan_date', date).order('position')),
    addPlan: (card_id, plan_date, position) => run(db.from('plan_items').insert({ card_id, plan_date, position })),
    movePlan: (id, position) => one(db.from('plan_items').update({ position }).eq('id', id).select('id')),
    removePlan: (id) => run(db.from('plan_items').delete().eq('id', id)),

    saveSession: (session) =>
      run(db.from('study_sessions').upsert(session, { onConflict: 'id', ignoreDuplicates: true })),
    listSessions({ since, before, limit }) {
      let q = db.from('study_sessions').select('*').order('started_at', { ascending: false }).limit(limit);
      if (since) q = q.gte('started_at', since);
      if (before) q = q.lt('started_at', before);
      return run<Session[]>(q);
    },
    deleteSession: (id) => run(db.from('study_sessions').delete().eq('id', id)),

    async getSummary() {
      const [row] = await run<Summary[]>(db.rpc('get_summary'));
      return row ?? { today_seconds: 0, today_completed: 0, total_seconds: 0, total_completed: 0 };
    },
    getDaily: (p_from, p_to) => run<DayStat[]>(db.rpc('get_daily_stats', { p_from, p_to })),
    getDailyBySubject: (p_from, p_to) => run<DaySubjectStat[]>(db.rpc('get_daily_subject_stats', { p_from, p_to })),
    async getBySubject(p_from, p_to) {
      const rows = await run<(Omit<GroupStat, 'id'> & { subject_id: string | null })[]>(
        db.rpc('get_subject_stats', { p_from, p_to }),
      );
      return rows.map(({ subject_id, ...r }) => ({ ...r, id: subject_id }));
    },
    async getByCard(p_from, p_to) {
      const rows = await run<(Omit<GroupStat, 'id' | 'color'> & { card_id: string | null })[]>(
        db.rpc('get_card_stats', { p_from, p_to }),
      );
      return rows.map(({ card_id, ...r }) => ({ ...r, id: card_id, color: null }));
    },

    deleteAccount: () => run(db.rpc('delete_my_account')),
  };
}
