-- Bossar: bossar som summonas med items. Vem har vilka delar, hur många summons räcker de till och
-- en logg över vad som summonats.
--   * Delarna hamnar INTE i förrådet (items): de är förbrukningsvaror, räknas i antal och gästerna ska
--     också kunna ha dem. Egna tabeller, precis som gästernas armory.
--   * Eget område (area_access 'bossar'), öppet från Gäst. Gäster ser inte characters, så boss_roster()
--     lämnar ut namn, klass och en hashad spelarnyckel för den som ser området, inget mer.
--   * Redaktörer bockar i åt alla och registrerar summons. En gäst ändrar bara sina egna karaktärer.
--   * Guildmedlemmar utan konto läggs in för hand av en redaktör (boss_allies), så att hela guilden kan räknas.
--   * Innehav ändras bara via funktionerna nedan, så att avdraget vid en summon blir allt eller inget.

-- ---------- Området ----------

alter table public.area_access drop constraint area_access_area_check;
alter table public.area_access add constraint area_access_area_check
  check (area in ('forradet', 'kronikan', 'stilbibeln', 'gaster', 'bossar'));
insert into public.area_access (area, min_role) values ('bossar', 'guest') on conflict (area) do nothing;

-- ---------- Tabeller ----------

-- rule = hur delarna får vara fördelade vid en summon:
--   shared   = vem som helst i gruppen har dem
--   distinct = varje del hålls av en egen spelare (Pustulax: en plattform var)
--   bearer   = delarna som inte går att ge bort sitter på samma karaktär, som kombinerar (Bone Construct)
create table public.bosses (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(trim(name)) between 1 and 80),
  zone        text check (zone is null or length(zone) <= 80),
  group_size  int check (group_size is null or group_size between 1 and 100),
  rule        text not null default 'shared' check (rule in ('shared', 'distinct', 'bearer')),
  note        text check (note is null or length(note) <= 1000),
  wiki_url    text check (wiki_url is null or wiki_url like 'https://monstersandmemories.wiki/%'),
  position    int not null default 0,
  created_at  timestamptz not null default now()
);

create table public.boss_parts (
  id          uuid primary key default gen_random_uuid(),
  boss_id     uuid not null references public.bosses(id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 120),
  qty         int not null default 1 check (qty between 1 and 100),   -- antal per summon
  is_unique   boolean not null default false,   -- UNIQUE: högst en per karaktär
  tradeable   boolean not null default false,   -- saknar NODROP: går att ge bort
  completes   boolean not null default false,   -- ensam räcker till en summon (förseglad Reliquary)
  dropped_by  text check (dropped_by is null or length(dropped_by) <= 200),
  wiki_url    text check (wiki_url is null or wiki_url like 'https://monstersandmemories.wiki/%'),
  wiki_icon   text check (wiki_icon is null or wiki_icon like 'https://monstersandmemories.wiki/%'),
  position    int not null default 0
);
create index boss_parts_boss_idx on public.boss_parts(boss_id, position);

-- Guildmedlemmar som inte har konto här. player = vem som spelar karaktären, så att två karaktärer
-- hos samma person räknas som en spelare. Lämnas bara ut till redaktörer; övriga får boss_roster().
create table public.boss_allies (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) between 1 and 40),
  class       text check (class is null or length(class) <= 10),
  player      text check (player is null or length(player) <= 40),
  created_by  uuid default auth.uid() references auth.users(id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index boss_allies_name_idx on public.boss_allies(lower(trim(name)));

create table public.boss_holdings (
  id            uuid primary key default gen_random_uuid(),
  part_id       uuid not null references public.boss_parts(id) on delete cascade,
  character_id  uuid references public.characters(id) on delete cascade,
  guest_id      uuid references public.guest_characters(id) on delete cascade,
  ally_id       uuid references public.boss_allies(id) on delete cascade,
  qty           int not null check (qty between 0 and 999),
  updated_at    timestamptz not null default now(),
  check (num_nonnulls(character_id, guest_id, ally_id) = 1),
  unique nulls not distinct (part_id, character_id, guest_id, ally_id)
);
create index boss_holdings_character_idx on public.boss_holdings(character_id);
create index boss_holdings_guest_idx on public.boss_holdings(guest_id);
create index boss_holdings_ally_idx on public.boss_holdings(ally_id);

-- used = det som drogs av: [{"part","name","kind","id","who","qty"}], så att en summon går att ångra
create table public.boss_kills (
  id            uuid primary key default gen_random_uuid(),
  boss_id       uuid not null references public.bosses(id) on delete cascade,
  killed_on     date not null default current_date,
  participants  text[] not null default '{}',
  loot          text check (loot is null or length(loot) <= 1000),
  used          jsonb not null default '[]',
  chapter_id    uuid references public.chronicle_chapters(id) on delete set null,
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index boss_kills_date_idx on public.boss_kills(killed_on desc, created_at desc);

-- ---------- RLS ----------

do $$
declare t text;
begin
  foreach t in array array['bosses', 'boss_parts', 'boss_holdings', 'boss_kills'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to anon, authenticated', t);
    execute format('create policy "%1$s: läs om bossarna syns" on public.%1$I for select to anon, authenticated using (public.can_view_area(''bossar''))', t);
  end loop;
  alter table public.boss_allies enable row level security;
  revoke all on public.boss_allies from anon, authenticated;
  grant select on public.boss_allies to authenticated;
  create policy "boss_allies: redaktör läser" on public.boss_allies for select to authenticated using (public.can_edit());
  -- Bossar, delar och guildmedlemmar redigeras direkt; innehav och summons bara via funktionerna
  foreach t in array array['bosses', 'boss_parts', 'boss_allies'] loop
    execute format('grant insert, update, delete on public.%I to authenticated', t);
    execute format('create policy "%1$s: redaktör skapar" on public.%1$I for insert to authenticated with check (public.can_edit())', t);
    execute format('create policy "%1$s: redaktör ändrar" on public.%1$I for update to authenticated using (public.can_edit()) with check (public.can_edit())', t);
    execute format('create policy "%1$s: redaktör raderar" on public.%1$I for delete to authenticated using (public.can_edit())', t);
  end loop;
end $$;

-- ---------- Karaktärerna på bossidan ----------
-- player = hashad nyckel: karaktärer med samma nyckel spelas av samma person och kan inte vara inne
-- samtidigt. Ett konto i gänget som också har gästkaraktärer räknas som samma spelare som sin main.

create or replace function public.boss_roster()
returns table (kind text, id uuid, name text, class text, player text, has_player boolean, is_main boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  with me as (
    select lower(trim(c.player)) as player, c.id from public.memberships m
    join public.characters c on c.id = m.main_character_id where m.user_id = auth.uid()
  )
  select 'char', c.id, c.name, c.class,
         md5(coalesce(nullif(lower(trim(c.player)), ''), c.id::text)),
         coalesce(trim(c.player), '') <> '', c.is_main,
         exists (select 1 from me where me.id = c.id or me.player = nullif(lower(trim(c.player)), ''))
  from public.characters c where public.can_view_area('bossar')
  union all
  select 'guest', g.id, g.name, g.class,
         md5(coalesce(nullif(lower(trim(mc.player)), ''), mc.id::text, g.owner_id::text)),
         true, false, coalesce(g.owner_id = auth.uid(), false)
  from public.guest_characters g
  left join public.memberships m on m.user_id = g.owner_id
  left join public.characters mc on mc.id = m.main_character_id
  where public.can_view_area('bossar')
  union all
  select 'ally', a.id, a.name, a.class,
         md5(coalesce(nullif(lower(trim(a.player)), ''), a.id::text)),
         true, false, false
  from public.boss_allies a where public.can_view_area('bossar')
$$;

-- ---------- Ändra innehav ----------

create or replace function public.set_boss_qty(p_part uuid, p_kind text, p_id uuid, p_qty int) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uniq boolean;
begin
  if p_kind not in ('char', 'guest', 'ally') or p_qty is null or p_qty not between 0 and 999 then
    raise exception 'Ogiltigt antal' using errcode = '22023';
  end if;
  if not public.can_view_area('bossar')
     or not (public.can_edit() or (p_kind = 'guest' and public.is_guest() and public.owns_guest(p_id))) then
    raise exception 'Du kan bara ändra dina egna karaktärer' using errcode = '42501';
  end if;
  select is_unique into uniq from public.boss_parts where id = p_part;
  if not found then raise exception 'Delen finns inte (längre)' using errcode = 'P0002'; end if;
  if uniq and p_qty > 1 then
    raise exception 'Delen är UNIQUE: högst en per karaktär' using errcode = '23514';
  end if;
  if p_qty = 0 then
    delete from public.boss_holdings
    where part_id = p_part and p_id = case p_kind when 'char' then character_id when 'guest' then guest_id else ally_id end;
  else
    insert into public.boss_holdings (part_id, character_id, guest_id, ally_id, qty)
    values (p_part, case p_kind when 'char' then p_id end, case p_kind when 'guest' then p_id end,
            case p_kind when 'ally' then p_id end, p_qty)
    on conflict (part_id, character_id, guest_id, ally_id) do update set qty = excluded.qty, updated_at = now();
  end if;
end $$;

-- Drar av delarna i p_use ([{"part","kind","id","qty"}]) och ger tillbaka listan med namn för loggen.
-- Kontrollerar att det är exakt vad en summon kostar. Räcker något inte avbryts allt. Anropas bara av
-- funktionerna nedan.
create or replace function public.boss_take_parts(p_boss uuid, p_use jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u record;
  part public.boss_parts;
  left_qty int;
  used jsonb := '[]';
begin
  if exists (
    select 1 from jsonb_to_recordset(p_use) as x(part uuid, kind text, id uuid, qty int)
    where x.qty is null or x.qty < 1 or x.kind is null or x.kind not in ('char', 'guest', 'ally')
       or not exists (select 1 from public.boss_parts p where p.id = x.part and p.boss_id = p_boss)
  ) then
    raise exception 'Ogiltiga delar' using errcode = '22023';
  end if;
  -- Antingen en färdig del (completes) ensam, eller exakt antal av var och en av de andra
  if not exists (
    select 1 from jsonb_to_recordset(p_use) as x(part uuid, qty int)
    join public.boss_parts p on p.id = x.part
    having count(*) = 1 and bool_and(p.completes) and sum(x.qty) = 1
  ) and (
    not exists (select 1 from public.boss_parts p where p.boss_id = p_boss and not p.completes)
    or exists (
      select 1 from public.boss_parts p
      left join (
        select x.part, sum(x.qty) as n from jsonb_to_recordset(p_use) as x(part uuid, qty int) group by x.part
      ) s on s.part = p.id
      where p.boss_id = p_boss and coalesce(s.n, 0) <> case when p.completes then 0 else p.qty end
    )
  ) then
    raise exception 'Delarna stämmer inte med vad bossen kräver' using errcode = '22023';
  end if;
  for u in select * from jsonb_to_recordset(p_use) as x(part uuid, kind text, id uuid, qty int) loop
    select * into part from public.boss_parts where id = u.part;
    update public.boss_holdings h set qty = h.qty - u.qty, updated_at = now()
    where h.part_id = u.part and h.qty >= u.qty
      and u.id = case u.kind when 'char' then h.character_id when 'guest' then h.guest_id else h.ally_id end
    returning h.qty into left_qty;
    if not found then
      raise exception '% räcker inte. Någon kan ha ändrat antalet, ladda om sidan.', part.name using errcode = 'P0001';
    end if;
    used := used || jsonb_build_object(
      'part', u.part, 'name', part.name, 'kind', u.kind, 'id', u.id, 'qty', u.qty,
      'who', case u.kind when 'char' then (select c.name from public.characters c where c.id = u.id)
                         when 'guest' then (select g.name from public.guest_characters g where g.id = u.id)
                         else (select a.name from public.boss_allies a where a.id = u.id) end);
  end loop;
  delete from public.boss_holdings h using public.boss_parts p
  where p.id = h.part_id and p.boss_id = p_boss and h.qty = 0;
  return used;
end $$;

-- Registrera en summon: drar av delarna och skriver loggen
create or replace function public.summon_boss(
  p_boss uuid, p_use jsonb, p_date date, p_participants text[], p_loot text, p_chapter uuid
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  if not (public.can_edit() and public.can_view_area('bossar')) then
    raise exception 'Du behöver vara redaktör för att registrera en summon' using errcode = '42501';
  end if;
  insert into public.boss_kills (boss_id, killed_on, participants, loot, used, chapter_id)
  values (p_boss, coalesce(p_date, current_date), coalesce(p_participants, '{}'), nullif(trim(p_loot), ''),
          public.boss_take_parts(p_boss, p_use), p_chapter)
  returning id into new_id;
  return new_id;
end $$;

-- Kombinera delarna till den färdiga delen (Bone Construct: förseglad Reliquary) på en karaktär
create or replace function public.combine_boss_parts(p_boss uuid, p_use jsonb, p_kind text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  done public.boss_parts;
begin
  if not (public.can_edit() and public.can_view_area('bossar')) then
    raise exception 'Du behöver vara redaktör för att kombinera delar' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('char', 'guest', 'ally') then raise exception 'Ogiltig karaktär' using errcode = '22023'; end if;
  select * into done from public.boss_parts where boss_id = p_boss and completes order by position limit 1;
  if not found then raise exception 'Bossen har ingen färdig del att kombinera till' using errcode = '22023'; end if;
  if exists (select 1 from jsonb_to_recordset(p_use) as x(part uuid) where x.part = done.id) then
    raise exception 'Delarna är redan kombinerade' using errcode = '22023';
  end if;
  perform public.boss_take_parts(p_boss, p_use);
  insert into public.boss_holdings as h (part_id, character_id, guest_id, ally_id, qty)
  values (done.id, case p_kind when 'char' then p_id end, case p_kind when 'guest' then p_id end,
          case p_kind when 'ally' then p_id end, 1)
  on conflict (part_id, character_id, guest_id, ally_id) do update set qty = h.qty + 1, updated_at = now()
    where not done.is_unique;
  if not found then
    raise exception 'Karaktären har redan en %', done.name using errcode = '23514';
  end if;
end $$;

-- Ångra en summon: loggraden tas bort och delarna läggs tillbaka hos dem som fortfarande finns
create or replace function public.undo_summon(p_kill uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  k public.boss_kills;
begin
  if not (public.can_edit() and public.can_view_area('bossar')) then
    raise exception 'Du behöver vara redaktör för att ångra en summon' using errcode = '42501';
  end if;
  delete from public.boss_kills where id = p_kill returning * into k;
  if not found then return; end if;
  insert into public.boss_holdings as h (part_id, character_id, guest_id, ally_id, qty)
  select u.part, case u.kind when 'char' then u.id end, case u.kind when 'guest' then u.id end,
         case u.kind when 'ally' then u.id end, sum(u.qty)::int
  from jsonb_to_recordset(k.used) as u(part uuid, kind text, id uuid, qty int)
  where exists (select 1 from public.boss_parts p where p.id = u.part)
    and (exists (select 1 from public.characters c where u.kind = 'char' and c.id = u.id)
         or exists (select 1 from public.guest_characters g where u.kind = 'guest' and g.id = u.id)
         or exists (select 1 from public.boss_allies a where u.kind = 'ally' and a.id = u.id))
  group by u.part, u.kind, u.id
  on conflict (part_id, character_id, guest_id, ally_id) do update
    set qty = case when (select p.is_unique from public.boss_parts p where p.id = excluded.part_id)
                   then 1 else least(h.qty + excluded.qty, 999) end,
        updated_at = now();
end $$;

revoke all on function public.boss_take_parts(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.boss_roster() from public;
grant execute on function public.boss_roster() to anon, authenticated;
revoke all on function public.set_boss_qty(uuid, text, uuid, int),
  public.summon_boss(uuid, jsonb, date, text[], text, uuid),
  public.combine_boss_parts(uuid, jsonb, text, uuid),
  public.undo_summon(uuid) from public, anon;
grant execute on function public.set_boss_qty(uuid, text, uuid, int),
  public.summon_boss(uuid, jsonb, date, text[], text, uuid),
  public.combine_boss_parts(uuid, jsonb, text, uuid),
  public.undo_summon(uuid) to authenticated;

-- ---------- Bossarna som finns 2027-01 (Monsters and Memories Wiki, patch 0.31.0.0–0.31.1.0) ----------

insert into public.bosses (name, zone, group_size, rule, note, wiki_url, position) values
  ('Ghostodon', 'Grimtide Sanctum', 6, 'shared',
   'Bilda gruppen innan den första tanden läggs, den låser gruppen. Sedan har ni 3 minuter på er att lägga de andra två.',
   'https://monstersandmemories.wiki/npcs/ghostodon', 1),
  ('Skyseer Illya', 'Ancient Crypt', 6, 'shared',
   'Antalet per summon är inte bekräftat.',
   'https://monstersandmemories.wiki/npcs/skyseer-illya', 2),
  ('Pustulax the Avatar of Plagues', 'Fallen Pass', null, 'distinct',
   'Fyra spelare står på varsin plattform med varsin spira och aktiverar dem i ordning. Spirorna är märkta 1 till 4.',
   'https://monstersandmemories.wiki/npcs/pustulax-the-avatar-of-plagues', 3),
  ('Bone Construct', 'Tomb of the Last Wyrmsbane', null, 'bearer',
   'Lägg delarna i Reliquaryn och kombinera. Ställ den förseglade mitt i rummet med /place.',
   'https://monstersandmemories.wiki/npcs/bone-construct', 4);

insert into public.boss_parts (boss_id, name, qty, is_unique, tradeable, completes, dropped_by, wiki_url, wiki_icon, position)
select b.id, v.name, v.qty, v.uniq, v.trade, v.done, v.src,
       'https://monstersandmemories.wiki/items/' || v.slug,
       'https://monstersandmemories.wiki/api/icons/proxy?id=' || v.icon || '&size=64', v.pos
from (values
  ('Ghostodon', 'Grimtide Odon (Flattened)', 1, true, false, false, 'Braggla, Vesska, Devourhymn Glomenda', 'grimtide-odon-flattened', 'Game_rattooth_7a5b43', 1),
  ('Ghostodon', 'Grimtide Odon (Needle-Like)', 1, true, false, false, 'Braggla, Vesska, Devourhymn Glomenda', 'grimtide-odon-needle-like', 'Game_rattooth_7a5b43', 2),
  ('Ghostodon', 'Grimtide Odon (Triangular)', 1, true, false, false, 'Braggla, Vesska, Devourhymn Glomenda', 'grimtide-odon-triangular', 'Game_rattooth_7a5b43', 3),
  ('Skyseer Illya', 'Sun Ember', 1, false, false, false, 'Elementals, Sungreet Strand', 'sun-ember', 'Game_earring_gem_stone_0_785b46', 1),
  ('Skyseer Illya', 'Deep Rime Shard', 1, false, false, false, 'a deep rime elemental, Sungreet Strand', 'deep-rime-shard', 'Game_earring_gem_stone_0_66696e', 2),
  ('Pustulax the Avatar of Plagues', 'Mayor Oisin''s Sceptre', 1, true, false, false, 'Mayor Oisin, Fallen Pass', 'mayor-oisins-sceptre', 'Custom_WandofCinder', 1),
  ('Pustulax the Avatar of Plagues', 'Sherrif Bahram''s Sceptre', 1, true, false, false, 'Sherrif Bahram, Fallen Pass', 'sherrif-bahrams-sceptre', 'Custom_WandofCinder', 2),
  ('Pustulax the Avatar of Plagues', 'Magistrate Sivash''s Sceptre', 1, true, false, false, 'Magistrate Sivash, Fallen Pass', 'magistrate-sivashs-sceptre', 'Custom_WandofCinder', 3),
  ('Pustulax the Avatar of Plagues', 'Blightcaller Torvak''s Sceptre', 1, true, false, false, 'Blightcaller Torvak, Fallen Pass (bara på natten)', 'blightcaller-torvaks-sceptre', 'Custom_WandofCinder', 4),
  ('Bone Construct', 'The Leviathan''s Reliquary', 1, true, true, false, 'a cultist, Glass Flats', 'the-leviathans-reliquary', 'Itemicon0240AA', 1),
  ('Bone Construct', 'Fyr-Corrupted Bone Shard', 8, false, true, false, 'Crystallized-skelett, Glass Flats', 'fyr-corrupted-bone-shard', 'Custom_FyrCorruptedBoneShard', 2),
  ('Bone Construct', 'Pale Dragonbone Splinter', 1, true, false, false, 'a sun-bleached drake, Glass Flats', 'pale-dragonbone-splinter', 'Game_bone_femur_bodypart_e8cc98', 3),
  ('Bone Construct', 'Cracked Marshal''s Seal', 1, true, false, false, 'a knight watchman, Fallen Watch', 'cracked-marshals-seal', 'Itemicon0144AA', 4),
  ('Bone Construct', 'The Leviathan''s Reliquary (Sealed)', 1, true, false, true, 'Kombinera delarna ovan', 'the-leviathans-reliquary', 'Itemicon0240AA', 5)
) as v(boss, name, qty, uniq, trade, done, src, slug, icon, pos)
join public.bosses b on b.name = v.boss;

notify pgrst, 'reload schema';
