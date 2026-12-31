# 06. DB 설계서

PostgreSQL(Supabase) 기준입니다. 아래 SQL이 스키마의 원본이며, 개발 시 첫 마이그레이션 파일로 옮깁니다.

## 1. 핵심 원칙

1. **합계가 아니라 기록을 저장합니다.** 공부 세션 1건이 1행입니다. 오늘/주/월/누적 시간은 모두 이 행을 더해서 구합니다.
2. **세션 ID는 브라우저에서 만듭니다.** 같은 요청이 여러 번 가도 한 번만 저장됩니다.
3. **모든 테이블은 본인 행만 접근할 수 있습니다.** RLS와 `GRANT`를 함께 설정합니다.
4. **이름, 이메일, 프로필 사진은 별도로 복사하지 않습니다.** Supabase Auth의 로그인 정보에서 읽습니다.

## 2. ERD

```mermaid
erDiagram
    AUTH_USERS ||--|| USER_SETTINGS : "설정"
    AUTH_USERS ||--o{ SUBJECTS : "유형"
    AUTH_USERS ||--o{ TIMER_CARDS : "카드"
    AUTH_USERS ||--o{ PLAN_ITEMS : "오늘의 카드"
    AUTH_USERS ||--o{ STUDY_SESSIONS : "공부 기록"
    SUBJECTS |o--o{ TIMER_CARDS : "분류"
    TIMER_CARDS ||--o{ PLAN_ITEMS : "배치"
    SUBJECTS |o--o{ STUDY_SESSIONS : "분류"
    TIMER_CARDS |o--o{ STUDY_SESSIONS : "사용한 카드"
    PLAN_ITEMS |o--o{ STUDY_SESSIONS : "진행"

    AUTH_USERS {
        uuid id PK
    }
    USER_SETTINGS {
        uuid user_id PK
        text timezone
        int focus_minutes
        int break_minutes
        bool sound_enabled
        bool notify_enabled
        int legacy_focus_seconds
        int legacy_session_count
    }
    SUBJECTS {
        uuid id PK
        uuid user_id FK
        text name
        text color
        text symbol
        timestamptz archived_at
    }
    TIMER_CARDS {
        uuid id PK
        uuid user_id FK
        uuid subject_id FK
        text name
        int focus_minutes
        int break_minutes
        text color
        bool sound_enabled
        bool notify_enabled
        text note
        timestamptz archived_at
    }
    PLAN_ITEMS {
        uuid id PK
        uuid user_id FK
        uuid card_id FK
        date plan_date
        float position
    }
    STUDY_SESSIONS {
        uuid id PK
        uuid user_id FK
        uuid subject_id FK
        uuid card_id FK
        uuid plan_item_id FK
        text card_name
        timestamptz started_at
        timestamptz ended_at
        int planned_seconds
        int focused_seconds
        bool completed
        bool stacked
    }
```

## 3. 테이블 설명

### user_settings: 사용자 설정
첫 로그인 때 트리거가 자동으로 1행을 만듭니다. 기본값 30분/10분은 v1과 같으며, 새 카드와 빠른 시작에 사용합니다.
`legacy_*`는 v1에서 가져온 누적값입니다. v1에는 날짜가 없으므로 **전체 누적에만** 더하고 일/주/월 통계에는 넣지 않습니다.

### subjects: 유형
카드의 유형입니다. 과목과 상황을 모두 담습니다. `symbol`은 카드에 그릴 문양의 이름(예: `flask`)이며, 도형은 화면 코드(`src/lib/symbols.ts`)에 있습니다. 화면이 모르는 값이면 미분류 문양으로 그립니다. 보관(`archived_at`)하면 지난 통계에 이름이 남고, 삭제하면 카드와 세션의 `subject_id`가 비워져 미분류가 됩니다. 보관하지 않은 유형끼리는 대소문자 구분 없이 이름이 겹칠 수 없습니다.

### timer_cards: 타이머 카드
저장해 두고 쓰는 타이머입니다. 시간, 색, 알림음, 알림을 카드마다 따로 저장합니다. 새 카드를 만들 때 `user_settings`의 기본값을 복사하며, 이후 기본값을 바꿔도 기존 카드에는 영향이 없습니다. `note`는 이어할 내용입니다. 보관은 `archived_at`으로 표시하고, 삭제하면 행을 지웁니다.

### plan_items: 오늘의 카드
오늘 놓은 카드 1장이 1행입니다. 같은 카드를 세 번 하려면 3행을 만듭니다. 순서는 `position`이 작은 것부터이며, 두 카드 사이로 옮길 때는 두 값의 중간값을 넣어 한 행만 수정합니다.
끝났는지는 따로 저장하지 않습니다. 연결된 세션 중 `stacked`가 있으면 쌓인 카드, 없으면 예약한 카드입니다. 바로 추가한 카드는 이 표를 거치지 않습니다.

### study_sessions: 공부 기록
| 컬럼 | 의미 |
|---|---|
| `planned_seconds` | 시작할 때 정한 공부 시간 |
| `focused_seconds` | 일시정지를 뺀 실제 공부 시간. 60초 이상, 계획 시간 이하 |
| `completed` | 계획 시간을 다 채웠으면 `true` |
| `stacked` | 카드 1장으로 쌓였으면 `true`. 다 채웠거나, 새 카드로 덮었거나, "쌓고 끝내기"를 고른 경우. **장수는 이 값으로 셉니다** |

`card_name`은 공부할 당시의 카드 이름입니다. 카드를 삭제하면 `card_id`는 비워지지만 이름은 남아 기록과 통계에 표시됩니다. 카드 없이 시작했으면 둘 다 비어 있습니다.

휴식은 저장하지 않습니다. v1은 휴식까지 끝나야 1교시였지만, v2는 **공부 시간을 채우면 카드 1장**입니다.

### 날짜 기준
시각은 UTC로 저장하고, 통계를 낼 때 `user_settings.timezone`으로 날짜를 정합니다. 자정을 넘긴 세션은 **시작한 날**에 전부 포함합니다.

## 4. 스키마 SQL

```sql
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
  -- (id, user_id)를 함께 참조해 남의 유형을 연결하지 못하게 함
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
```

## 5. 용량 예상

세션 1행은 인덱스를 포함해 넉넉히 0.5KB로 봅니다. 하루 10세션이면 1년에 약 2MB이므로, 무료 한도 500MB 안에서 100명이 2년 넘게 매일 사용할 수 있습니다. 실제 크기는 운영하면서 확인합니다.

## 6. 변경 규칙

- 운영 DB를 대시보드에서 직접 고치지 않습니다. 변경은 항상 새 마이그레이션 파일로 만듭니다.
- 새 테이블에는 **RLS, 정책, `GRANT`를 같은 파일에** 넣습니다. Supabase는 새 테이블을 API에 자동 공개하지 않습니다([변경 공지](https://supabase.com/changelog/45329)).
- 컬럼 삭제는 두 번에 나눠 배포합니다. 먼저 코드에서 사용을 멈추고, 다음 배포에서 삭제합니다.
