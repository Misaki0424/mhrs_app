-- =====================================================================
-- [アプリ名]  Supabase スキーマ（最初の土台：ユーザーとログインだけ）
-- 機能の表は、このあと別のファイル（日時_名前.sql）で足していく。
-- 「新しい表を自動で公開」はオフの前提。表を足したら、権限（grant）と見える範囲のルール（RLS）も必ず書く。
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- 共通：updated_at を自動で更新する（表を足すときに使う）
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- ユーザー（auth.users と 1 対 1）
-- ---------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

-- 運営かどうか（見える範囲のルールから使う）
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false);
$$;

alter table public.profiles enable row level security;
grant select on public.profiles to authenticated;
create policy "profiles: ログイン中は誰でも読める" on public.profiles
  for select to authenticated using (true);
create policy "profiles: 本人が作る" on public.profiles
  for insert to authenticated with check (id = auth.uid());
create policy "profiles: 本人が直す" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
-- 自分で「運営」になれないよう、書ける列を絞る
grant insert (id, name) on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;

-- =====================================================================
-- ログインに使った Google の証明の番号（使い回しを防ぐ）
--    google-login 関数（サーバー側）だけが読み書きする。画面からは触れない。
-- =====================================================================
create table public.used_login_tokens (
  jti        text primary key,
  expires_at timestamptz not null,
  used_at    timestamptz not null default now()
);
create index on public.used_login_tokens (expires_at);
alter table public.used_login_tokens enable row level security;
-- ルール（policy）を1つも作らない＝ログイン中の利用者も未ログインの人も読めない・書けない
revoke all on public.used_login_tokens from anon, authenticated;
grant all on public.used_login_tokens to service_role;
