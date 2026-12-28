/* eslint-disable @typescript-eslint/no-explicit-any */
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

// 마이그레이션을 메모리 PostgreSQL에 적용하고 D-01~D-13을 확인한다.
const dir = 'supabase/migrations';
const sql = readdirSync(dir).sort().map((f) => readFileSync(`${dir}/${f}`, 'utf8')).join('\n');
const ok = (name: string, pass: boolean | undefined, detail: unknown) =>
  expect.soft(pass, `${name}: ${JSON.stringify(detail)}`).toBe(true);

it('본인 데이터만 다룰 수 있고 기록 규칙을 지킨다', async () => {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
  grant usage on schema auth, public to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;`);
  await db.exec(sql);
  const A = '00000000-0000-0000-0000-00000000000a', B = '00000000-0000-0000-0000-00000000000b';
  await db.exec(`insert into auth.users values ('${A}'),('${B}')`);
  type R = { rows: { rows: any[]; affectedRows?: number }; err?: string };
    const as = async (role: string, uid: string, q: string): Promise<R> => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid || ''}',false); set role ${role}`);
    try { return { rows: await db.query<any>(q) }; } catch (e) { return { rows: { rows: [] }, err: (e as { code: string }).code }; } finally { await db.exec('reset role') }
  };
  const a = (q: string) => as('authenticated', A, q), b = (q: string) => as('authenticated', B, q);
  let r: R;
  r = await a('select * from user_settings'); ok('settings auto-created, own only', r.rows.rows.length === 1, r);
  r = await a(`insert into subjects(name) values('수학') returning id`); ok('add subject', !r.err, r); const sub = r.rows.rows[0].id;
  r = await a(`insert into subjects(name) values(' 수학 ')`); ok('dup subject 23505', r.err === '23505', r);
  r = await b('select * from subjects'); ok('B cannot see', r.rows.rows.length === 0, r);
  r = await b(`update subjects set name='x' where id='${sub}'`); ok('B update 0 rows', r.rows.affectedRows === 0, r);
  r = await b(`delete from subjects`); ok('B cannot delete subject', r.rows.affectedRows === 0, r);
  r = await b(`insert into subjects(name,user_id) values('h','${A}')`); ok('forge user_id denied', r.err === '42501', r);
  const CI = `insert into timer_cards(name,focus_minutes,break_minutes,subject_id) values('수학 문제풀이',30,10,'${sub}') returning id`;
  r = await a(CI); ok('card', !r.err, r); const card = r.rows.rows[0].id;
  r = await b(CI); ok('foreign subject on card 23503', r.err === '23503', r);
  r = await a(`insert into timer_cards(name,focus_minutes,break_minutes) values('x',181,10)`); ok('focus limit', r.err === '23514', r);
  r = await a(`update timer_cards set color='#9BE3B4', sound_enabled=false, notify_enabled=true where id='${card}'`); ok('per-card settings', r.rows.affectedRows === 1, r);
  await a(`update user_settings set sound_enabled=true, focus_minutes=55`); r = await a(`select sound_enabled s, focus_minutes f from timer_cards where id='${card}'`); ok('defaults do not touch card', r.rows.rows[0].s === false && r.rows.rows[0].f === 30, r);
  r = await a(`update timer_cards set color='red'`); ok('bad color', r.err === '23514', r);
  const PI = (p: number) => `insert into plan_items(card_id,plan_date,position) values('${card}','2026-12-27',${p}) returning id`;
  r = await a(PI(1)); ok('plan item', !r.err, r); const plan = r.rows.rows[0].id;
  r = await a(PI(2)); ok('same card twice', !r.err, r);
  r = await a(`update plan_items set position=0.5 where position=2`); ok('reorder one row', r.rows.affectedRows === 1, r);
  r = await b(PI(1)); ok('foreign card in plan 23503', r.err === '23503', r);
  r = await b(`select (select count(*) from timer_cards)::int+(select count(*) from plan_items)::int n`); ok('B sees no cards/plan', r.rows.rows[0].n === 0, r);
  r = await b(`delete from timer_cards where id='${card}'`); ok('B cannot delete card', r.rows.affectedRows === 0, r);
  const S = (id: string, st: string, en: string, pl: number, fo: number, co: boolean, s = 'null', t = 'null', p = 'null', n = 'null') => `insert into study_sessions(id,started_at,ended_at,planned_seconds,focused_seconds,completed,stacked,subject_id,card_id,plan_item_id,card_name) values('10000000-0000-0000-0000-0000000000${id}','${st}','${en}',${pl},${fo},${co},${co},${s},${t},${p},${n}) on conflict (id) do nothing`;
  const s1 = S('01', '2026-12-27T14:50:00Z', '2026-12-27T15:20:00Z', 1800, 1800, true, `'${sub}'`, `'${card}'`, `'${plan}'`, `'수학 문제풀이'`);
  r = await a(s1); ok('save session', r.rows.affectedRows === 1, r);
  r = await a(s1); ok('resend ignored', r.rows.affectedRows === 0, r);
    r = await b(s1); ok('B same id', !r.rows.affectedRows, r);
  r = await a(S('02', '2026-12-27T15:30:00Z', '2026-12-27T15:40:00Z', 1800, 600, false)); ok('stopped session', !r.err, r);
  r = await a(S('03', '2026-12-27T15:30:00Z', '2026-12-27T15:30:40Z', 1800, 40, false)); ok('<60s rejected', r.err === '23514', r);
  r = await a(S('04', '2026-12-27T15:30:00Z', '2026-12-27T15:31:40Z', 1800, 1800, true)); ok('impossible time rejected', r.err === '23514', r);
  r = await a(S('05', '2026-12-27T15:30:00Z', '2026-12-27T18:31:40Z', 1800, 1800, false)); ok('completed mismatch rejected', r.err === '23514', r);
  r = await a(`update study_sessions set focused_seconds=999`); ok('time edit denied', r.err === '42501', r);
  r = await a(`select day::text, focus_seconds::int f, completed_count::int c from get_daily_stats('2026-12-26','2026-12-28')`);
  ok('KST day split', JSON.stringify(r.rows.rows) === JSON.stringify([{ day: '2026-12-26', f: 0, c: 0 }, { day: '2026-12-27', f: 1800, c: 1 }, { day: '2026-12-28', f: 600, c: 0 }]), r);
  r = await a(`select name, focus_seconds::int f from get_subject_stats('2026-12-26','2026-12-28')`); ok('subject stats', r.rows.rows.length === 2 && r.rows.rows[1].name === null, r);
  r = await a(`select * from get_daily_stats('2026-01-01','2028-12-28')`); ok('range guard 22023', r.err === '22023', r);
  r = await a(`update user_settings set legacy_focus_seconds=5400, legacy_session_count=3`); ok('import legacy', !r.err, r);
  r = await a('select total_seconds::int t,total_completed::int c from get_summary()'); ok('summary incl legacy', r.rows.rows[0].t === 7800 && r.rows.rows[0].c === 4, r);
  r = await b('select total_seconds::int t, today_seconds::int d from get_summary()'); ok('empty summary = 0', r.rows.rows[0]?.t === 0 && r.rows.rows[0].d === 0, r);
  r = await as('anon', '', 'select * from study_sessions'); ok('anon denied', r.err === '42501', r);
  r = await as('anon', '', 'select get_summary()'); ok('anon rpc denied', r.err === '42501', r);
  r = await a(S('06','2026-12-28T01:00:00Z','2026-12-28T01:30:00Z',1800,1800,true,'null',`'${card}'`)); ok('card needs name', r.err === '23514', r);
  r = await b(S('07','2026-12-28T01:00:00Z','2026-12-28T01:30:00Z',1800,1800,true,'null',`'${card}'`,'null',`'x'`)); ok('foreign card on session', r.err === '23503', r);
  r = await a(`select count(*)::int n from study_sessions where plan_item_id='${plan}' and completed`); ok('plan progress', r.rows.rows[0].n === 1, r);
  r = await a(`select p.position::float x from plan_items p where not exists (select 1 from study_sessions s where s.plan_item_id=p.id and s.stacked)`); ok('waiting = no completed session', r.rows.rows.length === 1, r);
  r = await a(`update timer_cards set archived_at=now(), note='38번부터'`); ok('archive + note', !r.err, r);
  r = await a(`delete from timer_cards where id='${card}'`); ok('delete card', r.rows.affectedRows === 1, r);
  r = await a(`select count(*)::int n from plan_items`); ok('plan items gone', r.rows.rows[0].n === 0, r);
  r = await a(`select card_id,name,focus_seconds::int f,completed_count::int c from get_card_stats('2026-12-26','2026-12-28')`); ok('card stats keep name', r.rows.rows.length===2 && r.rows.rows[0].card_id===null && r.rows.rows[0].name==='수학 문제풀이' && r.rows.rows[0].f===1800 && r.rows.rows[1].name===null, r);
  r = await as('anon','',`select * from get_card_stats('2026-12-26','2026-12-28')`); ok('anon card stats denied', r.err === '42501', r);
  r = await a(CI); const c2=r.rows.rows[0].id; await a(PI(1).replace(card,c2)); await a(S('08','2026-12-28T02:00:00Z','2026-12-28T02:30:00Z',1800,1800,true,`'${sub}'`,`'${c2}'`,'null',`'y'`));
  await a(`update study_sessions set subject_id='${sub}'`);
  r = await a(`insert into study_sessions(id,started_at,ended_at,planned_seconds,focused_seconds,completed,stacked,subject_id) values('10000000-0000-0000-0000-000000000099','2026-12-26T01:00:00Z','2026-12-26T01:12:00Z',1800,720,false,true,'${sub}')`); ok('covered card', !r.err, r);
  r = await a(`insert into study_sessions(id,started_at,ended_at,planned_seconds,focused_seconds,completed,stacked) values('10000000-0000-0000-0000-000000000098','2026-12-26T02:00:00Z','2026-12-26T02:30:00Z',1800,1800,true,false)`); ok('completed must stack', r.err === '23514', r);
  r = await a(`select focus_seconds::int f, completed_count::int c from get_daily_stats('2026-12-26','2026-12-26')`); ok('covered counts as one', r.rows.rows[0].f === 720 && r.rows.rows[0].c === 1, r);
  r = await a(`delete from subjects where id='${sub}'`); ok('delete type', r.rows.affectedRows === 1, r);
  r = await a(`select (select count(*) from study_sessions where subject_id is not null)::int s, (select count(*) from study_sessions)::int n, (select count(*) from timer_cards where subject_id is null)::int c`); ok('type deleted, rest kept', r.rows.rows[0].s === 0 && r.rows.rows[0].n > 2 && r.rows.rows[0].c > 0, r);
  r = await a('select delete_my_account()'); ok('delete account', !r.err, r);
  const left = await db.query<any>(`select (select count(*) from study_sessions)::int s,((select count(*) from subjects)+(select count(*) from timer_cards)+(select count(*) from plan_items))::int b,(select count(*) from auth.users)::int u`); ok('cascade; B remains', left.rows[0].s === 0 && left.rows[0].b === 0 && left.rows[0].u === 1, left.rows);
}, 60_000);
