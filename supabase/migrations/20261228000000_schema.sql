-- FlagTop schema. All writes go through the Next.js server using the service role.

create table public.countries (
  id integer generated always as identity primary key,
  name_uz text not null,
  name_en text not null,
  iso_code_2 char(2) not null unique check (iso_code_2 ~ '^[A-Z]{2}$'),
  iso_code_3 char(3) not null unique check (iso_code_3 ~ '^[A-Z]{3}$'),
  capital_uz text not null,
  capital_en text not null,
  continent text not null check (continent in ('asia', 'europe', 'africa', 'north_america', 'south_america', 'oceania')),
  flag_url text not null,
  is_hidden boolean not null default false
);

create table public.users (
  id uuid primary key default gen_random_uuid(),
  telegram_id bigint not null unique,
  first_name text not null,
  username text,
  photo_url text,
  language text not null default 'uz' check (language in ('uz', 'en')),
  sound_enabled boolean not null default true,
  vibration_enabled boolean not null default true,
  total_score integer not null default 0 check (total_score >= 0),
  created_at timestamptz not null default now()
);

create table public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  game_mode text not null,
  difficulty text not null check (difficulty in ('easy', 'medium', 'hard')),
  daily_date date,
  questions jsonb not null,
  answers jsonb not null default '[]'::jsonb,
  score integer not null default 0,
  streak integer not null default 0,
  best_streak integer not null default 0,
  version integer not null default 0,
  question_started_at timestamptz not null default now(),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create index game_sessions_user_idx on public.game_sessions (user_id, started_at desc);
create unique index game_sessions_daily_idx on public.game_sessions (user_id, daily_date) where daily_date is not null;

create table public.game_results (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  session_id uuid unique references public.game_sessions (id) on delete set null,
  game_mode text not null,
  difficulty text not null default 'medium',
  daily_date date,
  score integer not null check (score >= 0),
  correct_answers integer not null check (correct_answers >= 0),
  total_questions integer not null check (total_questions >= 0),
  accuracy numeric(5, 2) not null check (accuracy between 0 and 100),
  best_streak integer not null default 0,
  created_at timestamptz not null default now(),
  check (correct_answers <= total_questions)
);

create index game_results_user_idx on public.game_results (user_id, created_at desc);
create unique index game_results_daily_idx on public.game_results (user_id, daily_date) where daily_date is not null;

create table public.user_flags (
  user_id uuid not null references public.users (id) on delete cascade,
  country_id integer not null references public.countries (id) on delete cascade,
  learned_at timestamptz not null default now(),
  primary key (user_id, country_id)
);

create table public.achievements (
  id text primary key,
  title_uz text not null,
  title_en text not null,
  description_uz text not null,
  description_en text not null,
  icon text not null,
  condition jsonb not null,
  points integer not null default 0 check (points >= 0)
);

create table public.user_achievements (
  user_id uuid not null references public.users (id) on delete cascade,
  achievement_id text not null references public.achievements (id) on delete cascade,
  unlocked_at timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- Row level security -------------------------------------------------------

alter table public.countries enable row level security;
alter table public.users enable row level security;
alter table public.game_sessions enable row level security;
alter table public.game_results enable row level security;
alter table public.user_flags enable row level security;
alter table public.achievements enable row level security;
alter table public.user_achievements enable row level security;

-- Resolves the caller from a `telegram_id` JWT claim. Returns null for anyone else.
create function public.current_app_user_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.id from public.users u
  where u.telegram_id::text = (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'telegram_id')
$$;

revoke all on function public.current_app_user_id() from public, anon;
grant execute on function public.current_app_user_id() to authenticated, service_role;

revoke all on public.countries, public.users, public.game_sessions, public.game_results,
  public.user_flags, public.achievements, public.user_achievements from anon, authenticated;

grant select on public.countries, public.achievements to anon, authenticated;
grant select on public.users, public.game_results, public.user_flags, public.user_achievements to authenticated;
grant all on public.countries, public.users, public.game_sessions, public.game_results,
  public.user_flags, public.achievements, public.user_achievements to service_role;

create policy countries_read on public.countries for select to anon, authenticated using (not is_hidden);
create policy achievements_read on public.achievements for select to anon, authenticated using (true);
create policy users_read_own on public.users for select to authenticated using (id = (select public.current_app_user_id()));
create policy game_results_read_own on public.game_results for select to authenticated using (user_id = (select public.current_app_user_id()));
create policy user_flags_read_own on public.user_flags for select to authenticated using (user_id = (select public.current_app_user_id()));
create policy user_achievements_read_own on public.user_achievements for select to authenticated using (user_id = (select public.current_app_user_id()));
-- game_sessions has no policies: it holds the correct answers and is server-only.

-- Server functions ---------------------------------------------------------

create function public.upsert_telegram_user(
  p_telegram_id bigint, p_first_name text, p_username text, p_photo_url text, p_language text
) returns public.users
language plpgsql set search_path = '' as $$
declare v_user public.users;
begin
  insert into public.users (telegram_id, first_name, username, photo_url, language)
  values (p_telegram_id, p_first_name, p_username, p_photo_url, p_language)
  on conflict (telegram_id) do update
    set first_name = excluded.first_name, username = excluded.username, photo_url = excluded.photo_url
  returning * into v_user;
  return v_user;
end $$;

-- Finishes a session exactly once: stores the result, adds the score and unlocks achievements.
create function public.finish_game_session(
  p_session_id uuid, p_user_id uuid, p_version integer, p_bonus integer
) returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_session public.game_sessions;
  v_result public.game_results;
  v_total integer;
  v_correct integer;
  v_unlocked text[] := '{}';
  v_ach public.achievements;
  v_games_won integer;
  v_all_correct integer;
  v_flags integer;
  v_countries integer;
  v_need integer;
  v_ok boolean;
begin
  select * into v_session from public.game_sessions
  where id = p_session_id and user_id = p_user_id for update;
  if not found then raise exception 'session_not_found'; end if;

  if v_session.finished_at is not null then
    select * into v_result from public.game_results where session_id = p_session_id;
    return jsonb_build_object('result', to_jsonb(v_result), 'unlocked', '[]'::jsonb);
  end if;
  if v_session.version <> p_version then raise exception 'version_conflict'; end if;

  perform 1 from public.users where id = p_user_id for update;

  v_total := jsonb_array_length(v_session.answers);
  select count(*) into v_correct from jsonb_array_elements(v_session.answers) a where (a ->> 'correct')::boolean;

  insert into public.game_results (user_id, session_id, game_mode, difficulty, daily_date, score,
    correct_answers, total_questions, accuracy, best_streak)
  values (p_user_id, p_session_id, v_session.game_mode, v_session.difficulty, v_session.daily_date,
    v_session.score + greatest(p_bonus, 0), v_correct, v_total,
    case when v_total = 0 then 0 else round(v_correct * 100.0 / v_total, 2) end, v_session.best_streak)
  returning * into v_result;

  update public.game_sessions set finished_at = now(), version = version + 1 where id = p_session_id;
  update public.users set total_score = total_score + v_result.score where id = p_user_id;

  insert into public.user_flags (user_id, country_id)
  select distinct p_user_id, (a ->> 'countryId')::integer
  from jsonb_array_elements(v_session.answers) a
  where (a ->> 'correct')::boolean and (a ->> 'flag')::boolean
  on conflict do nothing;

  select count(*) filter (where correct_answers > 0), coalesce(sum(correct_answers), 0)
    into v_games_won, v_all_correct from public.game_results where user_id = p_user_id;
  select count(*) into v_flags from public.user_flags f join public.countries c on c.id = f.country_id
    where f.user_id = p_user_id and not c.is_hidden;
  select count(*) into v_countries from public.countries where not is_hidden;

  for v_ach in
    select * from public.achievements a
    where not exists (select 1 from public.user_achievements ua where ua.user_id = p_user_id and ua.achievement_id = a.id)
  loop
    v_need := coalesce((v_ach.condition ->> 'value')::integer, 0);
    v_ok := case v_ach.condition ->> 'type'
      when 'games_won' then v_games_won >= v_need
      when 'unique_flags' then v_flags >= v_need
      when 'correct_answers' then v_all_correct >= v_need
      when 'perfect_round' then v_total >= v_need and v_correct = v_total
      when 'all_flags' then v_countries > 0 and v_flags >= v_countries
      else false end;
    if v_ok then
      insert into public.user_achievements (user_id, achievement_id) values (p_user_id, v_ach.id);
      update public.users set total_score = total_score + v_ach.points where id = p_user_id;
      v_unlocked := v_unlocked || v_ach.id;
    end if;
  end loop;

  return jsonb_build_object('result', to_jsonb(v_result), 'unlocked', to_jsonb(v_unlocked));
end $$;

create function public.get_user_progress(p_user_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'games', count(*),
    'correct', coalesce(sum(correct_answers), 0),
    'wrong', coalesce(sum(total_questions - correct_answers), 0),
    'best_score', coalesce(max(score), 0),
    'best_streak', coalesce(max(best_streak), 0),
    'learned_flags', (select count(*) from public.user_flags where user_id = p_user_id),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object('date', d.day, 'games', d.games, 'score', d.score) order by d.day)
      from (
        select (created_at at time zone 'utc')::date as day, count(*) as games, sum(score) as score
        from public.game_results
        where user_id = p_user_id and created_at >= (now() at time zone 'utc')::date - 13
        group by 1
      ) d
    ), '[]'::jsonb)
  )
  from public.game_results where user_id = p_user_id
$$;

revoke all on function public.upsert_telegram_user(bigint, text, text, text, text) from public, anon, authenticated;
revoke all on function public.finish_game_session(uuid, uuid, integer, integer) from public, anon, authenticated;
revoke all on function public.get_user_progress(uuid) from public, anon, authenticated;
grant execute on function public.upsert_telegram_user(bigint, text, text, text, text) to service_role;
grant execute on function public.finish_game_session(uuid, uuid, integer, integer) to service_role;
grant execute on function public.get_user_progress(uuid) to service_role;
