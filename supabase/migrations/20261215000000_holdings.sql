-- =====================================================================
-- 手持ち（その1）：護石・珠・モンスターのメモ
-- どの表も「本人の行だけ」読み書きできる。user_id は書かなくても自分の ID が入る。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 護石
-- ---------------------------------------------------------------------
create table public.charms (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  skill1_id  text not null check (skill1_id ~ '^[sm][0-9]{1,3}$'),
  skill1_lv  smallint not null check (skill1_lv between 1 and 7),
  skill2_id  text check (skill2_id ~ '^[sm][0-9]{1,3}$'),
  skill2_lv  smallint check (skill2_lv between 1 and 7),
  -- スロット：大きい順に3つ（0 = なし）。例 {2,1,0}
  slots      smallint[] not null default '{0,0,0}'
             check (array_length(slots, 1) = 3 and slots[1] between 0 and 4 and slots[2] between 0 and 4 and slots[3] between 0 and 4
                    and slots[1] >= slots[2] and slots[2] >= slots[3]),
  memo       text not null default '' check (char_length(memo) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 2つ目のスキルは、名前と Lv の両方あるか、両方ないか。1つ目と同じスキルは不可
  check ((skill2_id is null) = (skill2_lv is null)),
  check (skill2_id is null or skill2_id <> skill1_id)
);
create index on public.charms (user_id, created_at desc);
create trigger charms_updated_at before update on public.charms for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 珠の個数（珠ごとに1行）
-- ---------------------------------------------------------------------
create table public.owned_decorations (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  deco_id    text not null check (deco_id ~ '^m?d[0-9]{1,3}$'),
  count      smallint not null check (count between 0 and 999),
  updated_at timestamptz not null default now(),
  primary key (user_id, deco_id)
);
create trigger owned_decorations_updated_at before update on public.owned_decorations for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- モンスターのメモ（モンスターごとに1行）
-- ---------------------------------------------------------------------
create table public.monster_notes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  monster_id text not null check (monster_id ~ '^[0-9]{3}_[0-9]{2}$'),
  tags       text[] not null default '{}' check (cardinality(tags) <= 20),
  memo       text not null default '' check (char_length(memo) <= 2000),
  updated_at timestamptz not null default now(),
  primary key (user_id, monster_id)
);
create trigger monster_notes_updated_at before update on public.monster_notes for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 権限と見える範囲（本人の行だけ）
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['charms', 'owned_decorations', 'monster_notes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%s: 本人だけ読む" on public.%I for select to authenticated using (user_id = auth.uid())', t, t);
    execute format('create policy "%s: 本人だけ作る" on public.%I for insert to authenticated with check (user_id = auth.uid())', t, t);
    execute format('create policy "%s: 本人だけ直す" on public.%I for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
    execute format('create policy "%s: 本人だけ消す" on public.%I for delete to authenticated using (user_id = auth.uid())', t, t);
  end loop;
end $$;
