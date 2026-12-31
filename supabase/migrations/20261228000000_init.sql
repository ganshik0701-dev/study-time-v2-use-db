-- 설계: docs/06-database.md

-- ========== 테이블 ==========
create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  timezone text not null default 'Asia/Seoul',
  focus_minutes int not null default 30 check (focus_minutes between 1 and 180),
  break_minutes int not null default 10 check (break_minutes between 1 and 60),
  sound_enabled boolean not null default true,
  notify_enabled boolean not null default false,
  legacy_focus_seconds int not null default 0 check (legacy_focus_seconds >= 0),
  legacy_session_count int not null default 0 check (legacy_session_count >= 0),
  updated_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  color text not null default '#DA7756' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  symbol text not null default 'diamond' check (symbol ~ '^[a-z]{1,20}$'),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create unique index subjects_active_name_key
  on public.subjects (user_id, lower(btrim(name))) where archived_at is null;

create table public.timer_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  focus_minutes int not null check (focus_minutes between 1 and 180),
  break_minutes int not null check (break_minutes between 1 and 60),
  color text not null default '#FFD93B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  sound_enabled boolean not null default true,
  notify_enabled boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  -- (id, user_id)를 함께 참조해 남의 과목을 연결하지 못하게 함
  foreign key (subject_id, user_id) references public.subjects (id, user_id)
    on delete set null (subject_id)
);
create index timer_cards_user_idx on public.timer_cards (user_id, created_at);

create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  plan_date date not null,
  position double precision not null,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (card_id, user_id) references public.timer_cards (id, user_id)
    on delete cascade
);
create index plan_items_user_date_idx on public.plan_items (user_id, plan_date, position);
create index plan_items_card_idx on public.plan_items (card_id);

create table public.study_sessions (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid,
  card_id uuid,
  plan_item_id uuid,
  card_name text check (char_length(btrim(card_name)) between 1 and 40),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  planned_seconds int not null check (planned_seconds between 60 and 10800),
  focused_seconds int not null,
  completed boolean not null,
  stacked boolean not null,
  created_at timestamptz not null default now(),
  check (card_id is null or card_name is not null),
  check (focused_seconds between 60 and planned_seconds),
  check (completed = (focused_seconds = planned_seconds)),
  -- 끝까지 채운 카드는 항상 쌓인다. 새 카드로 덮은 카드는 덜 채워도 쌓인다.
  check (stacked or not completed),
  -- 실제로 흐른 시간보다 오래 공부할 수 없음 (반올림 오차 1초 허용)
  check (extract(epoch from (ended_at - started_at)) + 1 >= focused_seconds),
  foreign key (subject_id, user_id) references public.subjects (id, user_id)
    on delete set null (subject_id),
  foreign key (card_id, user_id) references public.timer_cards (id, user_id)
    on delete set null (card_id),
  foreign key (plan_item_id, user_id) references public.plan_items (id, user_id)
    on delete set null (plan_item_id)
);
create index study_sessions_user_started_idx
  on public.study_sessions (user_id, started_at desc);
create index study_sessions_card_idx on public.study_sessions (card_id);
create index study_sessions_plan_item_idx on public.study_sessions (plan_item_id);

-- ========== 트리거 ==========
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger user_settings_touch before update on public.user_settings
  for each row execute function public.touch_updated_at();

-- ========== 행 단위 보안(RLS) ==========
alter table public.user_settings enable row level security;
alter table public.subjects enable row level security;
alter table public.timer_cards enable row level security;
alter table public.plan_items enable row level security;
alter table public.study_sessions enable row level security;

create policy own_rows on public.user_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.subjects for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.timer_cards for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.plan_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy own_rows on public.study_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ========== API 권한 ==========
-- 프로젝트 기본값과 무관하게 같은 결과가 되도록 모두 회수한 뒤 필요한 것만 부여
revoke all on public.user_settings, public.subjects, public.timer_cards,
  public.plan_items, public.study_sessions
  from anon, authenticated;

grant select on public.user_settings to authenticated;
grant update (timezone, focus_minutes, break_minutes, sound_enabled, notify_enabled,
  legacy_focus_seconds, legacy_session_count) on public.user_settings to authenticated;

grant select, delete on public.subjects to authenticated;
grant insert (name, color, symbol) on public.subjects to authenticated;
grant update (name, color, symbol, archived_at) on public.subjects to authenticated;

grant select, delete on public.timer_cards to authenticated;
grant insert (subject_id, name, focus_minutes, break_minutes, color,
  sound_enabled, notify_enabled, note)
  on public.timer_cards to authenticated;
grant update (subject_id, name, focus_minutes, break_minutes, color,
  sound_enabled, notify_enabled, note, archived_at)
  on public.timer_cards to authenticated;

grant select, delete on public.plan_items to authenticated;
grant insert (card_id, plan_date, position) on public.plan_items to authenticated;
grant update (position) on public.plan_items to authenticated;

grant select, delete on public.study_sessions to authenticated;
grant insert (id, subject_id, card_id, plan_item_id, card_name, started_at, ended_at, planned_seconds,
  focused_seconds, completed, stacked) on public.study_sessions to authenticated;
grant update (subject_id) on public.study_sessions to authenticated;

-- ========== 통계 함수 ==========
create function public.get_summary()
returns table (today_seconds bigint, today_completed bigint,
               total_seconds bigint, total_completed bigint)
language sql stable security invoker set search_path = '' as $$
  select
    coalesce(sum(s.focused_seconds) filter (where d.is_today), 0)::bigint,
    count(s.id) filter (where s.stacked and d.is_today),
    (coalesce(sum(s.focused_seconds), 0) + u.legacy_focus_seconds)::bigint,
    count(s.id) filter (where s.stacked) + u.legacy_session_count
  from public.user_settings u
  left join public.study_sessions s on s.user_id = u.user_id
  left join lateral (
    select (s.started_at at time zone u.timezone)::date
         = (now() at time zone u.timezone)::date as is_today
  ) d on true
  where u.user_id = (select auth.uid())
  group by u.user_id, u.legacy_focus_seconds, u.legacy_session_count
$$;

create function public.get_daily_stats(p_from date, p_to date)
returns table (day date, focus_seconds bigint, completed_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare tz text;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  select u.timezone into tz from public.user_settings u
    where u.user_id = (select auth.uid());
  return query
    select g.d::date, coalesce(sum(s.focused_seconds), 0)::bigint,
           count(s.id) filter (where s.stacked)
    from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') g(d)
    left join public.study_sessions s
      on s.user_id = (select auth.uid())
     and s.started_at >= (g.d at time zone tz)
     and s.started_at < ((g.d + interval '1 day') at time zone tz)
    group by g.d order by g.d;
end $$;

create function public.get_daily_subject_stats(p_from date, p_to date)
returns table (day date, subject_id uuid, focus_seconds bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare tz text;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  select u.timezone into tz from public.user_settings u
    where u.user_id = (select auth.uid());
  return query
    select (s.started_at at time zone tz)::date, s.subject_id, sum(s.focused_seconds)::bigint
    from public.study_sessions s
    where s.user_id = (select auth.uid())
      and s.started_at >= (p_from::timestamp at time zone tz)
      and s.started_at < ((p_to + 1)::timestamp at time zone tz)
    group by 1, 2
    order by 1, 3 desc;
end $$;

create function public.get_subject_stats(p_from date, p_to date)
returns table (subject_id uuid, name text, color text,
               focus_seconds bigint, completed_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare tz text;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  select u.timezone into tz from public.user_settings u
    where u.user_id = (select auth.uid());
  return query
    select b.id, b.name, b.color, sum(s.focused_seconds)::bigint,
           count(s.id) filter (where s.stacked)
    from public.study_sessions s
    left join public.subjects b on b.id = s.subject_id
    where s.user_id = (select auth.uid())
      and s.started_at >= (p_from::timestamp at time zone tz)
      and s.started_at < ((p_to + 1)::timestamp at time zone tz)
    group by b.id, b.name, b.color
    order by 4 desc;
end $$;

create function public.get_card_stats(p_from date, p_to date)
returns table (card_id uuid, name text, focus_seconds bigint, completed_count bigint)
language plpgsql stable security invoker set search_path = '' as $$
declare tz text;
begin
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'invalid date range' using errcode = '22023';
  end if;
  select u.timezone into tz from public.user_settings u
    where u.user_id = (select auth.uid());
  return query
    select s.card_id, coalesce(c.name, s.card_name), sum(s.focused_seconds)::bigint,
           count(s.id) filter (where s.stacked)
    from public.study_sessions s
    left join public.timer_cards c on c.id = s.card_id
    where s.user_id = (select auth.uid())
      and s.started_at >= (p_from::timestamp at time zone tz)
      and s.started_at < ((p_to + 1)::timestamp at time zone tz)
    group by s.card_id, coalesce(c.name, s.card_name)
    order by 3 desc;
end $$;

-- ========== 계정 삭제 ==========
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke execute on function public.handle_new_user(), public.touch_updated_at(),
  public.get_summary(), public.get_daily_stats(date, date),
  public.get_daily_subject_stats(date, date),
  public.get_subject_stats(date, date), public.get_card_stats(date, date),
  public.delete_my_account()
  from public, anon, authenticated;
grant execute on function public.get_summary(), public.get_daily_stats(date, date),
  public.get_daily_subject_stats(date, date),
  public.get_subject_stats(date, date), public.get_card_stats(date, date),
  public.delete_my_account() to authenticated;
