-- =====================================================================
-- 装備セット（「装備をくむ」で作ったもの）
-- 本人の行だけ読み書きできる。はめた珠は持たず、開くたびに今の手持ちで計算し直す
-- =====================================================================

-- 装備セットから護石を指すとき、自分の護石しか指せないようにするため
alter table public.charms add constraint charms_id_user_key unique (id, user_id);

create table public.loadouts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 40),
  weapon_id   text check (weapon_id ~ '^[A-Za-z]{2,20}-[0-9]{1,4}$'),
  head_id     text check (head_id  ~ '^head-[0-9]{1,4}$'),
  chest_id    text check (chest_id ~ '^chest-[0-9]{1,4}$'),
  arm_id      text check (arm_id   ~ '^arm-[0-9]{1,4}$'),
  waist_id    text check (waist_id ~ '^waist-[0-9]{1,4}$'),
  leg_id      text check (leg_id   ~ '^leg-[0-9]{1,4}$'),
  charm_id    uuid,
  -- 欲しいスキル（上ほど優先）：[{"skillId":"s7","lv":3}, ...]
  skills      jsonb not null default '[]'
              check (jsonb_typeof(skills) = 'array' and jsonb_array_length(skills) <= 20
                     and not jsonb_path_exists(skills, '$[*] ? (!(@.skillId like_regex "^[sm][0-9]{1,3}$") || !(@.lv >= 1 && @.lv <= 7))')),
  -- このセットを使うモンスター
  monster_ids text[] not null default '{}'
              check (cardinality(monster_ids) <= 10
                     and array_to_string(monster_ids, ',') ~ '^([0-9]{3}_[0-9]{2}(,[0-9]{3}_[0-9]{2})*)?$'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  foreign key (charm_id, user_id) references public.charms (id, user_id) on delete set null (charm_id)
);
create index on public.loadouts (user_id, updated_at desc);
create index on public.loadouts using gin (monster_ids);
create trigger loadouts_updated_at before update on public.loadouts for each row execute function public.set_updated_at();

alter table public.loadouts enable row level security;
revoke all on public.loadouts from anon, authenticated;
grant all on public.loadouts to service_role;
grant select, insert, update, delete on public.loadouts to authenticated;
create policy "loadouts: 本人だけ読む" on public.loadouts for select to authenticated using (user_id = auth.uid());
create policy "loadouts: 本人だけ作る" on public.loadouts for insert to authenticated with check (user_id = auth.uid());
create policy "loadouts: 本人だけ直す" on public.loadouts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "loadouts: 本人だけ消す" on public.loadouts for delete to authenticated using (user_id = auth.uid());
