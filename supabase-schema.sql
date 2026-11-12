-- 서울 청약 대시보드 — Supabase 스키마
-- Supabase 대시보드 → SQL Editor 에 이 내용을 붙여 넣고 Run 하세요. 한 번만 하면 됩니다.

create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text,
  profile      jsonb   not null default '{}'::jsonb,   -- 내 조건(가점·예산·면적 등)
  scraps       text[]  not null default '{}',          -- 스크랩한 공고 id
  watch        jsonb   not null default '{}'::jsonb,   -- 메일 알림 조건
  notify_email boolean not null default false,         -- 알림 수신 여부
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 로그인한 사람은 자기 행만 읽고 쓸 수 있다.
-- (알림 발송은 service_role 키로 서버에서 읽으므로 이 정책의 영향을 받지 않는다)
drop policy if exists "본인 행 조회" on public.profiles;
create policy "본인 행 조회" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "본인 행 생성" on public.profiles;
create policy "본인 행 생성" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "본인 행 수정" on public.profiles;
create policy "본인 행 수정" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- 알림 대상자를 빠르게 찾기 위한 인덱스
create index if not exists profiles_notify_idx on public.profiles (notify_email) where notify_email;

-- 회원 탈퇴: 로그인한 본인 계정만 지운다. profiles 는 on delete cascade 로 함께 지워진다.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- 달력 구독 주소: 사람마다 무작위 토큰 하나. 이 토큰을 아는 사람만 스크랩 일정(.ics)을 받는다.
-- 서버 기능 supabase/functions/calendar 가 service_role 로 이 칸을 찾아 읽는다.
alter table public.profiles add column if not exists cal_token text;
create unique index if not exists profiles_cal_token_idx on public.profiles (cal_token) where cal_token is not null;

-- 내 토큰을 돌려준다. 없거나 reset 이면 새로 만든다(예전 주소는 그 순간부터 안 열린다).
create or replace function public.calendar_token(reset boolean default false)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare t text;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  select cal_token into t from public.profiles where id = auth.uid();
  if t is null or reset then
    t := replace(gen_random_uuid()::text, '-', '');
    update public.profiles set cal_token = t where id = auth.uid();
  end if;
  return t;
end;
$$;

revoke all on function public.calendar_token(boolean) from public, anon;
grant execute on function public.calendar_token(boolean) to authenticated;
