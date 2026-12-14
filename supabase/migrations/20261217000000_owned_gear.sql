-- =====================================================================
-- 手持ち（その2）：防具・武器・欲しいもの
-- どの表も「本人の行だけ」読み書きできる。user_id は書かなくても自分の ID が入る。
-- =====================================================================

-- ---------------------------------------------------------------------
-- 持っている防具（防具ごとに1行）
-- augment は傀異錬成で変わった分だけ：
--   {"slots": [4,2,1]（錬成後のスロット。変わっていなければ書かない）,
--    "skills": [{"skillId":"s0","lv":1}, {"skillId":"s7","lv":-1}]（増えた・減った Lv）,
--    "def": 12（増えた防御力）}
-- ---------------------------------------------------------------------
create table public.owned_armor (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  armor_id   text not null check (armor_id ~ '^(head|chest|arm|waist|leg)-[0-9]{1,4}$'),
  augment    jsonb not null default '{}'
             check (
               jsonb_typeof(augment) = 'object'
               and (not augment ? 'slots' or (jsonb_typeof(augment->'slots') = 'array' and jsonb_array_length(augment->'slots') <= 3
                    and not jsonb_path_exists(augment, '$.slots[*] ? (!(@ >= 0 && @ <= 4))')))
               and (not augment ? 'skills' or (jsonb_typeof(augment->'skills') = 'array' and jsonb_array_length(augment->'skills') <= 8
                    and not jsonb_path_exists(augment, '$.skills[*] ? (!(@.skillId like_regex "^[sm][0-9]{1,3}$") || !(@.lv >= -7 && @.lv <= 7))')))
               and (not augment ? 'def' or (jsonb_typeof(augment->'def') = 'number' and (augment->>'def')::numeric between -200 and 200))
               and not jsonb_path_exists(augment, '$.keyvalue() ? (!(@.key == "slots" || @.key == "skills" || @.key == "def"))')
             ),
  updated_at timestamptz not null default now(),
  primary key (user_id, armor_id)
);
create trigger owned_armor_updated_at before update on public.owned_armor for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 持っている武器：強化の流れの「ここまで持ってる」武器だけ入れる（前の段階は画面でたどる）
-- ---------------------------------------------------------------------
create table public.owned_weapons (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weapon_id  text not null check (weapon_id ~ '^[A-Za-z]{2,20}-[0-9]{1,4}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, weapon_id)
);

-- ---------------------------------------------------------------------
-- 欲しいもの（防具・武器・珠）
-- ---------------------------------------------------------------------
create table public.wishlist (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  target_kind text not null check (target_kind in ('armor', 'weapon', 'deco')),
  target_id   text not null,
  created_at  timestamptz not null default now(),
  check (
    (target_kind = 'armor'  and target_id ~ '^(head|chest|arm|waist|leg)-[0-9]{1,4}$') or
    (target_kind = 'weapon' and target_id ~ '^[A-Za-z]{2,20}-[0-9]{1,4}$') or
    (target_kind = 'deco'   and target_id ~ '^m?d[0-9]{1,3}$')
  ),
  unique (user_id, target_kind, target_id)
);
create index on public.wishlist (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 欲しいもののために「持ってる」にした素材（素材の数は数えない。チェックだけ）
-- item_key はアイテム ID（i123）か、素材の種類（c:骨MR素材）
-- ---------------------------------------------------------------------
create table public.wish_checked_items (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  item_key   text not null check (item_key ~ '^(i[0-9]{1,5}|c:.{1,30})$'),
  created_at timestamptz not null default now(),
  primary key (user_id, item_key)
);

-- ---------------------------------------------------------------------
-- 権限と見える範囲（本人の行だけ）
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['owned_armor', 'owned_weapons', 'wishlist', 'wish_checked_items'] loop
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
