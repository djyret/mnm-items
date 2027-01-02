# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Ett kompisgäng (tre spelare i dag: Gabbex, Derinx, Daremx) som spelar MMO:t Monsters & Memories tillsammans på kvällar. Alla i gänget använder appen: de lägger in items i förrådet, lånar ut till varandras alts och fyller på Krönikan. Vänner som spelar med gänget ibland är **gäster**: de bygger egna karaktärer och önskeset och läser krönikan, men ser inte förrådet.

## Product Purpose

Loot & Lore (tidigare MnM Förrådet) är gängets gemensamma förråd och minnesbok.

- **Förrådet:** items avlästa från skärmdumpar, vem som har vad, lån, försäljning.
- **Startsidan:** ens main med utrustning och gear-bonus, och gängets senaste kvällar spikade på väggen. Besökare ser bara kvällarna.
- **Armory:** en sida per karaktär med porträtt, utrustning slot för slot, upp till fyra önskeset att jämföra stats mot och historik över vad som tagits på och av. Grundstats för ras och klass med de 10 bonuspoängen man placerar vid skapandet, och en trait som höjer ett attribut med 5 % (t.ex. Wise), så att statsrutan visar samma siffror som spelet utan buffar. Håller man musen över en stat (på mobil: trycker på den) listas allt som bygger upp den. **Bygg set** fyller ett önskeset med det bästa från wikin efter vikter per stat som spelaren sätter (klassens förval, bara tomma slots, bara vissa zoner). Högerklick på ett item ger en meny för att redigera, lägga på enchant, byta eller ta av (på mobil knappar i slotpanelen). **Enchants** väljs i en tabell med det slotten kan få, nivå för nivå, även på items i önskeset. **3D:** karaktärer som är ritade (hittills Gabbex) går att visa som en figur i porträttets plats. Den klär sig efter det som sitter i slotarna, även i ett önskeset, och kan vridas, gå, dansa, slå och trolla.
- **Gäster:** egen menyskylt för vänner utanför gänget. Varje gäst har egna karaktärer med samma karaktärsfönster som Armory, "Nu"-utrustning och upp till fyra önskeset, fyllda från wikin eller en avläst skärmdump. Inget av det hamnar i förrådet.
- **Bossar:** en översikt med hur många summons gänget har av varje boss, och ett klick in på bossen: vilka summon-items varje karaktär har till bossarna, hur många summons det räcker till och vad som saknas för en till. Man bockar i sina egna; en redaktör registrerar summonen, som drar av delarna och hamnar i loggen med datum, deltagare, loot (sökt på wikin, med ikon och stats i loggen) och kapitel. Gäster är med på samma villkor för sina egna karaktärer, och guildmedlemmar utan konto läggs in av en redaktör. Nya bossar och delar läggs till på sidan, med uppslag mot wikin.
- **Krönikan:** gängets äventyr, ett kapitel per spelkväll. Under kvällen dumpas skärmdumpar från spelet; efteråt skriver en AI-krönikör berättelsen och föreslår scener, som blir seriebilder i gängets egen stil (genererade i ChatGPT). Målet är att kunna gå tillbaka och minnas tillsammans, som en serietidning om det de upplevt.

## Positioning

Byggt för just det här gänget och det här spelet: läser spelets egna skärmdumpar (chatt, stridslogg, namnskyltar) och berättar deras kvällar med deras karaktärer, deras humor och deras seriestil.

## Operating Context

- Läses oftast tillsammans på Discord (någon delar skärmen efter en kväll) och var för sig på datorn i efterhand.
- Alla i gänget laddar upp, skriver och skapar seriebilder; det finns ingen enskild redaktör. Alla godkända redaktörer får ändra allt delat innehåll.
- Alla med länken kan läsa. För att skriva, ladda upp och använda AI-funktionerna loggar man in med Discord och godkänns av en admin (roller: gäst, läsare, redaktör, admin; se `docs/SECURITY_MODEL.md`). En admin kan välja **Visa som** i kontoraden och se sidan precis som en besökare, gäst, läsare eller redaktör.
- Seriebilder görs utanför appen (ChatGPT) från en prompt appen bygger, och klistras sedan in.

## Capabilities and Constraints

- React + Vite på GitHub Pages; Supabase för databas, bildlagring och Edge Functions (Claude för avläsning och krönika).
- Bilder komprimeras till WebP i webbläsaren innan uppladdning.
- Gränssnittet finns på svenska och engelska (språkval uppe till höger, standard efter webbläsaren); spelets egna namn (zoner, monster, items) på engelska. Det gänget skrivit översätts aldrig. AI-texter skrivs på språket hos den som genererar.

## Brand Commitments

- Krönikan är en del av samma app och behåller Förrådets tavernavärld: målad header, målade menyknappar, järn- och guldramar, Cinzel och Crimson Pro.
- Seriestilen för AI-bilderna: stiliserad 3D (Pixar/Blizzard-lik), 3:2, M&M-logga och pergamentskylt med zonnamn uppe till vänster, pratbubblor på språket hos den som gör bilden.

## Evidence on Hand

- Gängets första kapitel, "Första äventyret i Rothold", med sju seriebilder.
- Referensbilder på karaktärerna i stilbibeln.

## Product Principles

1. Att minnas går före att administrera: läsning ska kännas som ett äventyr, inte som ett formulär.
2. Att lägga in ska vara friktionsfritt mitt i spelet: klistra in och spela vidare.
3. Gängets egna ord och skämt går före AI:ns; AI föreslår, gänget bestämmer.
4. Samma värld överallt: Krönikan ska kännas som en del av Förrådet.
