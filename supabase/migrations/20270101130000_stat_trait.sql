-- Trait som höjer ett attribut med 5 % (Wise = WIS, Tough = STA …), på gängets och gästernas
-- karaktärer. Namnen och uträkningen ligger i webben (lib/basestats.ts). Samma policyer och grants
-- som för resten av raden gäller: redaktörer ändrar gängets karaktärer, gäster sina egna.

alter table public.characters
  add column stat_trait text
  constraint characters_stat_trait_check check (stat_trait in ('STR', 'STA', 'DEX', 'AGI', 'INT', 'WIS', 'CHA'));
alter table public.guest_characters
  add column stat_trait text
  constraint guest_characters_stat_trait_check check (stat_trait in ('STR', 'STA', 'DEX', 'AGI', 'INT', 'WIS', 'CHA'));

notify pgrst, 'reload schema';
