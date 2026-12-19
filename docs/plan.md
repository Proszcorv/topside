# Terv: a hátralévő UX-lista (2026-12-19)

Ezt a tervet a felhasználó reggel átnézi, és válaszol a **Kérdések** részre. Utána a cloud chat dolgozik rajta, és a végén ide írja a riportot (lásd a fájl alját).

## Ami már kész

| # | Pont | Commit |
|---|---|---|
| 1 | Megosztás + link-előnézet (og.png), egyetlen Share gomb | 8942b59, 3f61079 |
| 2 | Gazdagabb megosztott szöveg, szivárványos bullseye | 5dbfacd |
| 3 | How to play lap (első látogatáskor magától, menüből bármikor) | 2edcd87 |
| 4 | Visszaszámlálás a következő napiig | korábban is megvolt |
| 5 | Flight log: bullseye, legjobb combo, tiszta napok, kategóriák | caf0258 |
| – | db.html: ikonok és adatlap a Monsters, Buffs, Rift fülön | acd6fcf |
| – | Favicon | ef02096 |

## Ami hátravan, javasolt sorrendben

A sorrend szempontja az, hogy előbb azok jöjjenek, amikhez nem kell a felhasználó kézi lépése, a Supabase-es rész pedig a végére kerül.

### A. Buffok saját ikonjai a db.html-ben (lista 11.)
- **Mit:** most minden buff a szörny portréját mutatja. Helyette a buff játékbeli ikonja jönne (Hand of Baron, Infernal Might, Dragon Soul, Crest of Cinders stb.).
- **Hogyan:** a CommunityDragon játékfájljaiban keresem meg (a szörnyek `hud/icons2d/` mappái, illetve az `assets/ux/` és a buff `.bin` fájlok `iconPath` mezői). A `scripts/fetch-monsters.ts` `ICONS` táblája bővül, és a script ezeket is ellenőrzi (HEAD). Ahol nincs biztos ikon, ott marad a szörny portréja.
- **Kockázat:** kicsi. Ha egy buffnak nincs külön ikonja a fájlokban, marad a mostani megoldás.
- **Méret:** kb. 1 óra.

### B. Ikonok az autocomplete-ben (lista 10.)
- **Mit:** a javaslatlistában a nevek mellett kis ikon (champion-portré, item-ikon, szörny-portré).
- **Hogyan:** a CLAUDE.md szerint a játék futás közben nem hívhat külső forrást, ezért az ikonokat build előtt letöltjük, és **egyetlen sprite sheetbe** tesszük (24×24 px, kb. 450 ikon, várhatóan 300–600 KB WebP/PNG). Ezt egy új `scripts/fetch-icons.ts` készíti el, a koordináták JSON-ba kerülnek. Új npm-függőség nem kell, a képet a böngészőben canvasszal raknám össze. Vagy, ha ez nehézkes, sok kis fájl a `public/icons/`-ban, lusta betöltéssel (`loading="lazy"`).
- **Kockázat:** a letöltési méret nő. Mobilon is gyorsnak kell maradnia: a sprite csak az első gépeléskor töltődik be.
- **Méret:** 2–3 óra.

### C. Archívum (lista 8.)
- **Mit:** a korábbi napok feladványai visszajátszhatók a menüből („Archive”). A streaket, a statisztikát és a Supabase-t nem érinti, és megosztás sincs.
- **Hogyan:** a seed-alapú generálás már most is bármelyik napot előállítja (`?day=` a dev módban). Kell egy naplista (az 1. naptól tegnapig), és a játékos látja, melyik napot játszotta már. A mentés külön kulcson megy (`archive:<day>`), hogy ne keveredjen a napi mentéssel és a history-val. A vége-képernyőn „Archive #N” felirat lesz, Share gomb nélkül.
- **Kockázat:** közepes. Az a fő veszély, hogy egy archív kör véletlenül beírja magát a napi statisztikába vagy elküldi az eredményt. Ezt teszttel védeném.
- **Méret:** 2–3 óra.

### D. Gyakorlás kategóriánként (lista 9.)
- **Mit:** a menüben „Practice”: kiválasztasz egy kategóriát (például Item cost), és végtelen kérdést kapsz belőle, süllyedés és rekord nélkül. A végén összegzés.
- **Hogyan:** az endless körgenerátorát használnám kategóriaszűrővel. Az idő a napi időkorlát, a kártya és az eredményjelzés ugyanaz. Ez nem kerül a Flight logba, és nem megy fel online.
- **Kockázat:** kicsi.
- **Méret:** 2 óra.

### E. Hajó-kozmetikumok (lista 7.)
- **Mit:** a streak vagy a rang feloldhat más hajószínt vagy díszt: zászlót, más színű ballont, a gőzpamacs színét.
- **Hogyan:** a hajó sprite-ja palettára van kvantálva, így a színcsere egyszerű palettacserével megoldható, új rajz nem kell. Feloldások például: 3 napos streak → zászló, 7 → réz ballon, „To the stars” rang → arany díszítés, 10 bullseye → szivárványos füst. Választó a Flight logban, a választás a localStorage-ba kerül.
- **Kockázat:** ízlés kérdése, ezért előbb 2–3 változatot csinálnék, és képernyőképet raknék a riportba.
- **Méret:** 3–4 óra.

### F. Baráti csoportok (lista 6.)
- **Mit:** privát csoport kóddal vagy linkkel (például `?group=K7Q2`). A csoport tagjai a vége-képernyőn és egy külön fülön látják egymás napi eredményét.
- **Hogyan:** új Supabase-táblák (`groups`, `group_members`) és egy `group_day(p_group, p_day)` függvény, RLS-sel, a meglévő minta szerint (`supabase/schema.sql`). A kliens oldalon csoport létrehozása, csatlakozás linkről, név megadása (a toplista nevét használja), és kilépés.
- **Kockázat:** **a sémát a felhasználónak kell lefuttatnia** a Supabase SQL-szerkesztőjében, mert a cloud chat nem fér hozzá. A kódot úgy írnám meg, hogy séma nélkül a csoport-rész rejtve maradjon (mint most az online részek), így a deploy séma nélkül sem tör el semmit.
- **Méret:** 4–5 óra.

## Kisebb, nyitott dolgok
- **Ancient Krug HP 1400 és Chemtech AD 47:** felajánlottam, hogy beengedjük őket (ezek most „excluded”), de nem jött válasz.
- **Békák száma:** a havas pálya miatt elhalasztva.

## Kérdések (reggelre)
1. **Sorrend:** jó az A → F sorrend, vagy valamit előrébb vennél?
2. **Archívum:** az archív körök eredménye ne számítson sehova (se streak, se statisztika)? Ez a javaslatom.
3. **Gyakorlás:** legyen időkorlát, vagy nyugodt tempó, óra nélkül?
4. **Kozmetikumok:** jók a feloldási ötletek (streak, rang, bullseye), vagy legyen minden elérhető már az elején?
5. **Baráti csoportok:** kell egyáltalán (ehhez neked kell SQL-t futtatnod)? Hány fős csoportokkal számoljunk, és lehessen-e egy játékos több csoportban?
6. **Autocomplete-ikonok:** belefér kb. +0,5 MB letöltés (csak az első gépeléskor töltődik be)?
7. **Krug/Chemtech:** beengedjük a két vitatott értéket?

## Munkaszabályok a cloud chatnek
- Minden pont külön commit(ok), és minden lépés után `npx vitest run` és `npm run build`.
- Ha a régi napok kérdései megváltoznának, a daily snapshot teszt megfogja. A már lejátszott napok nem változhatnak.
- Napi kört a dev szerveren csak régi nappal (`?day=2026-12-14` stb.) szabad végigjátszani, mert a mai és a tegnapi eredmény felmegy a Supabase-be. Utána a `leghajo:daily:<day>` kulcsot törölni kell.
- Új npm-függőség csak a felhasználó jóváhagyásával.
- Titkos kulcs nem kerülhet a kódba. A játék szövegei angolok, a riport magyar.

## Riport
Ág: `ux-batch` (a `main` 2ec48c3-ból). Minden pont előtt lefutott a `npx vitest run` és az `npm run build`, mindkettő zöld volt. A végén 12 tesztfájl és 77 teszt fut, a régi napi kérdéseket őrző snapshot-teszt végig zöld maradt. A böngészős próbák Playwrighttal mentek a dev szerveren (asztali 1280×720 és iPhone 13 nézet). A Supabase-hívásokat mindig mock fogta el, és a cloud környezetből a Supabase amúgy sem érhető el, így semmi nem ment fel.

### A. Buffok saját ikonjai – **részben kész**, commit `63fca95`
- **Előzmény:** az első körben elakadt, mert a cloud környezetből a CommunityDragon, a Data Dragon és a wiki nem volt elérhető. Ezért előbb a C–F pontokat csináltam meg. Utána egy új, csak ezekkel a hostokkal bővített környezetet kértem (`topside`), és miután jóváhagytad, ott folytattam.
- **Mi készült:** a Hand of Baron (3 sor) és a hat Dragon Soul (10 sor) a db.html-ben már a saját játékbeli buff-ikonját mutatja, a szörny portréja helyett. A `scripts/fetch-monsters.ts` kapott egy `BUFF_ICONS` táblát, a script ezeket is ellenőrzi (HEAD), mint a többi ikont.
- **Hogyan kerestem:** a CommunityDragon teljes fájllistájában (`files.exported.txt`) kerestem jelölteket, és mindegyiket összevetettem a wiki buff-ikonjával (`File:<buff> buff.png`). A Hand of Baron fájlja (`exaltedwithbaron.png`) pixelre egyezik, a soul-ikonok (`dragonsoulicon<elem>.png`) csak az átméretezés miatt térnek el kicsit.
- **Mi maradt nyitva:** a Crest of Insight, a Crest of Cinders, az Aspect of the Dragon (Elder) és a Dragon Slayer stackek (Infernal Might stb.) mai ikonját nem találtam meg a játékfájlokban. A talált `crestofcinders.png` és `s3_crestoftheancientgolem.png` régi (Season 3-as) ikon, nem egyezik a wikivel. Ezért ezeknél a terv szerint maradt a szörny portréja.
- **Kipróbálva:** a script újrafuttatása után a `monsters.json`-ban csak a 13 ikon-URL és a `fetchedAt` változott, minden szám ugyanaz (a Krug és a Chemtech is, ahogy kérted). A db.html Buffs fülén Playwrighttal megnéztem: minden ikon betöltődik, törött kép nincs.
- **Döntöttem:** a wiki képeit nem vettem át, csak a játékfájlokat (CommunityDragon), ahogy a terv írta. Ahol nem volt biztos egyezés, ott maradt a portré.

### B. Ikonok az autocomplete-ben – **kész**, commit `a2aedb4`
- **Mi készült:** a javaslatlistában minden név mellett ott a kis ikon (champion-portré, item-ikon, szörny-portré). Az új `scripts/fetch-icons.ts` (`npm run fetch-icons`) mind a 457 ikont egyetlen 24×24-es sprite-ba teszi (`src/data/icons.png` + `icons.json`). Új npm-függőség nincs: a PNG olvasása és írása a `scripts/png.ts`-ben van, Node zlib-bel (canvas és headless böngésző sem kell hozzá).
- **Méret:** az első változat 746 KB volt. A színeket 6-os lépésekre kerekítettem (24 px-en szemmel nem látszik, egymás mellé tett képen összevetettem), így 491 KB lett (a buildben 503 KB).
- **Lusta betöltés:** a sprite CSS-háttér, így a böngésző csak az első javaslatlista megjelenésekor tölti le. Playwrighttal ellenőriztem: a kép kérése csak a gépelés után ment ki. Futás közben külső hívás nincs.
- **Kipróbálva:** `src/data/icons.test.ts` (minden championnak, itemnek és szörnynek van ikonja; a sprite mérete egyezik az indexszel; 600 KB alatt van). Playwrighttal asztali és iPhone nézetben a Practice / Item cost körben „bla”-ra 8 javaslat jött, mindegyik ikonnal.
- **Döntöttem:** (Kérdések 6.) a javaslatod szerint belefér a kb. 0,5 MB, mert csak gépeléskor töltődik be. A sprite-ot a terv szerint egyben hagytam, nem lett belőle sok kis fájl.
- **Nyitva:** új patch után a `fetch-data` mellett a `fetch-icons`-t is futtatni kell. Ha elmarad, a teszt jelzi.

### C. Archívum (lista 8.)
- **Mit:** a korábbi napok feladványai visszajátszhatók a menüből („Archive”). A streaket, a statisztikát és a Supabase-t nem érinti, és megosztás sincs.
- **Hogyan:** a seed-alapú generálás már most is bármelyik napot előállítja (`?day=` a dev módban). Kell egy naplista (az 1. naptól tegnapig), és a játékos látja, melyik napot játszotta már. A mentés külön kulcson megy (`archive:<day>`), hogy ne keveredjen a napi mentéssel és a history-val. A vége-képernyőn „Archive #N” felirat lesz, Share gomb nélkül.
- **Kockázat:** közepes. Az a fő veszély, hogy egy archív kör véletlenül beírja magát a napi statisztikába vagy elküldi az eredményt. Ezt teszttel védeném.
- **Méret:** 2–3 óra.

### D. Gyakorlás kategóriánként (lista 9.)
- **Mit:** a menüben „Practice”: kiválasztasz egy kategóriát (például Item cost), és végtelen kérdést kapsz belőle, süllyedés és rekord nélkül. A végén összegzés.
- **Hogyan:** az endless körgenerátorát használnám kategóriaszűrővel. Az idő a napi időkorlát, a kártya és az eredményjelzés ugyanaz. Ez nem kerül a Flight logba, és nem megy fel online.
- **Kockázat:** kicsi.
- **Méret:** 2 óra.

### E. Hajó-kozmetikumok (lista 7.)
- **Mit:** a streak vagy a rang feloldhat más hajószínt vagy díszt: zászlót, más színű ballont, a gőzpamacs színét.
- **Hogyan:** a hajó sprite-ja palettára van kvantálva, így a színcsere egyszerű palettacserével megoldható, új rajz nem kell. Feloldások például: 3 napos streak → zászló, 7 → réz ballon, „To the stars” rang → arany díszítés, 10 bullseye → szivárványos füst. Választó a Flight logban, a választás a localStorage-ba kerül.
- **Kockázat:** ízlés kérdése, ezért előbb 2–3 változatot csinálnék, és képernyőképet raknék a riportba.
- **Méret:** 3–4 óra.

### F. Baráti csoportok (lista 6.)
- **Mit:** privát csoport kóddal vagy linkkel (például `?group=K7Q2`). A csoport tagjai a vége-képernyőn és egy külön fülön látják egymás napi eredményét.
- **Hogyan:** új Supabase-táblák (`groups`, `group_members`) és egy `group_day(p_group, p_day)` függvény, RLS-sel, a meglévő minta szerint (`supabase/schema.sql`). A kliens oldalon csoport létrehozása, csatlakozás linkről, név megadása (a toplista nevét használja), és kilépés.
- **Kockázat:** **a sémát a felhasználónak kell lefuttatnia** a Supabase SQL-szerkesztőjében, mert a cloud chat nem fér hozzá. A kódot úgy írnám meg, hogy séma nélkül a csoport-rész rejtve maradjon (mint most az online részek), így a deploy séma nélkül sem tör el semmit.
- **Méret:** 4–5 óra.

## Kisebb, nyitott dolgok
- **Ancient Krug HP 1400 és Chemtech AD 47:** felajánlottam, hogy beengedjük őket (ezek most „excluded”), de nem jött válasz.
- **Békák száma:** a havas pálya miatt elhalasztva.

## Kérdések (reggelre)
1. **Sorrend:** jó az A → F sorrend, vagy valamit előrébb vennél?
2. **Archívum:** az archív körök eredménye ne számítson sehova (se streak, se statisztika)? Ez a javaslatom.
3. **Gyakorlás:** legyen időkorlát, vagy nyugodt tempó, óra nélkül?
4. **Kozmetikumok:** jók a feloldási ötletek (streak, rang, bullseye), vagy legyen minden elérhető már az elején?
5. **Baráti csoportok:** kell egyáltalán (ehhez neked kell SQL-t futtatnod)? Hány fős csoportokkal számoljunk, és lehessen-e egy játékos több csoportban?
6. **Autocomplete-ikonok:** belefér kb. +0,5 MB letöltés (csak az első gépeléskor töltődik be)?
7. **Krug/Chemtech:** beengedjük a két vitatott értéket?

## Munkaszabályok a cloud chatnek
- Minden pont külön commit(ok), és minden lépés után `npx vitest run` és `npm run build`.
- Ha a régi napok kérdései megváltoznának, a daily snapshot teszt megfogja. A már lejátszott napok nem változhatnak.
- Napi kört a dev szerveren csak régi nappal (`?day=2026-12-14` stb.) szabad végigjátszani, mert a mai és a tegnapi eredmény felmegy a Supabase-be. Utána a `leghajo:daily:<day>` kulcsot törölni kell.
- Új npm-függőség csak a felhasználó jóváhagyásával.
- Titkos kulcs nem kerülhet a kódba. A játék szövegei angolok, a riport magyar.

## Riport
Ág: `ux-batch` (a `main` 2ec48c3-ból). Minden pont előtt lefutott a `npx vitest run` és az `npm run build`, mindkettő zöld volt. A végén 12 tesztfájl és 77 teszt fut, a régi napi kérdéseket őrző snapshot-teszt végig zöld maradt. A böngészős próbák Playwrighttal mentek a dev szerveren (asztali 1280×720 és iPhone 13 nézet). A Supabase-hívásokat mindig mock fogta el, és a cloud környezetből a Supabase amúgy sem érhető el, így semmi nem ment fel.

### A. Buffok saját ikonjai – **nem készült el (elakadt)**
- **Miért:** ehhez a CommunityDragon játékfájljaiban kellene megkeresni a buff-ikonokat, de ebből a cloud környezetből nem érhető el sem a `raw.communitydragon.org`, sem a `ddragon.leagueoflegends.com`, sem a wiki (a proxy 403-mal tiltja). Ikont találgatni vagy ellenőrizetlen útvonalat beírni nem akartam.
- **Nyitva:** a hálózat engedélyezése után (vagy a gépeden, ahol ezek elérhetők) a terv szerint megcsinálható. A `scripts/fetch-monsters.ts` `ICONS`/`RIFT_ICONS` mintájára kell bővíteni, HEAD-ellenőrzéssel.

### B. Ikonok az autocomplete-ben – **nem készült el (elakadt)**
- **Miért:** ugyanaz az ok. A champion-, item- és szörnyikonokat build előtt le kellene tölteni (Data Dragon, CommunityDragon), de ezek a hostok innen nem érhetők el. Futás közbeni külső képbetöltés a CLAUDE.md szerint nem lehet.
- **Nyitva:** az egész pont. Ha a hostok elérhetők, a terv szerinti `scripts/fetch-icons.ts` (egy sprite sheet, lusta betöltéssel) új függőség nélkül megírható.

### C. Archívum – **kész**, commit `4bddb6e`
- **Mi készült:** a menüben „Archive”: az 1. naptól tegnapig minden nap listázva, mellette a napi és az archív eredmény. Az archív kör az adott nap 7 kérdését adja (`dailyGame(day)`). Külön kulcson mentődik (`archive:<day>`), és sehova nem számít: nincs streak, statisztika, history, online küldés, és Share gomb sincs. A vége-képernyőn „Archive #N” és dátum látszik, Menu és Archive gombbal.
- **Kipróbálva:** `src/game/archive.test.ts` (a napok listája nem tartalmazza a mai napot; az archív mentés nem kerül a napi mentések, a history és a stats közé; a localStorage-ban egyetlen `archive:` kulcs lesz). Playwrighttal végigjátszottam egy archív napot, a 3. körnél újratöltéssel. A localStorage-ban utána csak az `archive:2026-12-15` és a `howto` kulcs volt, Supabase-hívás nem történt.
- **Döntöttem:** (Kérdések 2.) a javaslatod szerint az archív kör sehova nem számít. Újratöltésnél az archív kör ott folytatódik, ahol abbamaradt, és nem számít lejárt időnek, mert itt nincs mit védeni (ez a legegyszerűbb, és nem sért szabályt). Már lejátszott napi feladványt is újra lehet játszani archívumként, a napi eredmény ettől nem változik.

### D. Gyakorlás kategóriánként – **kész**, commit `09c8520`
- **Mi készült:** a menüben „Practice”: kategóriaválasztó (mind a 11 kategória), utána végtelen kérdés abból a kategóriából. Ugyanaz a kártya és ugyanaz az eredményjelzés, mint a napiban, plusz egy Finish gomb. A Finish összegzést mutat (válaszok száma, a „nice or better” aránya, sávonkénti darabszám, leghosszabb combo). Nincs süllyedés és rekord, a hajó a csatorna aljáról is folytatja. Semmi nem mentődik, nem kerül a Flight logba és nem megy fel online.
- **Kódváltozás:** a `RoundSource` eddig feltételezte, hogy mindig van választható sablon. Egy kategóriában viszont lehet, hogy csak egy sablon van (Item cost), vagy egy sincs „Nevezd meg” módban (Buffs). Ilyenkor most lazít az ismétlési szabályokon, és ha egy sablon minden alanyát megkérdezte, újrakezdi a listát. Napi körben ez az ág soha nem fut le, a snapshot-teszt igazolja, hogy a régi napok kérdései nem változtak.
- **Kipróbálva:** `src/game/practice.test.ts`: minden kategóriában 80 kör hiba nélkül, mindegyik a választott kategóriából. 80 miss után a hajó 0 m-en van, de a játék megy tovább. Playwrighttal 5 kör a The Rift kategóriában, aztán Finish és a Categories gomb. A localStorage-ba semmi nem került.
- **Döntöttem:** (Kérdések 3.) időkorlát van, a napi idő (15/10 mp), ahogy a terv „Hogyan” része javasolta. A gyakorlás az összes kategóriát kínálja (a Monsters, Buffs és The Rift is, mint az endless), mert a `MONSTERS_FROM` csak a napi kört szűri.

### E. Hajó-kozmetikumok – **kész**, commit `e2498a3`
- **Mi készült:** négy dísz a terv szerinti feloldással: 3 napos streak → zászló (kis árboc a ballon tetején, lengő vörös zászlóval), 7 napos streak → réz ballon, „To the stars” rang → arany díszítés (a sárgaréz részek aranyra váltanak), 10 bullseye → szivárványos gőz. A Flight log új „Your airship” részében kapcsolhatók (a zárolt díszeknél kiírja, mi kell hozzá), a hajón azonnal látszanak, a választás a localStorage-ba kerül (`cosmetics`). A színcsere palettacsere a pixeles sprite-on (`recolorRGBA`), új rajz nélkül.
- **Képernyőkép:** `docs/img/ship-cosmetics.png`. Bal felső: alap hajó. Jobb felső: minden dísz (réz ballon, zászló, arany, szivárványos gőz). Lent két másik ballonszín összehasonlításnak: bíbor és patinazöld (dev módban `?balloon=crimson` / `?balloon=verdigris`).
- **Kipróbálva:** `src/game/cosmetics.test.ts` (a feloldási határok, és hogy csak a választott és feloldott díszt viseli), `recolorRGBA`-teszt. Playwrighttal feloldott állapotból (7 napos streak, 2400 m, 14 bullseye) képernyőképek a menüben és repülés közben, és a Flight logban kipróbáltam a be- és kikapcsolást.
- **Döntöttem:** (Kérdések 4.) a terv szerinti feloldásokat használtam. A streaknél a legjobb streak számít (`bestStreak`), nem a mostani, így egy megszakadt sorozat után sem vész el a dísz. A bullseye-ok csak a napi körökből számítanak, az archívumból és a gyakorlásból nem. A terv 2–3 változatot említett: a dísz-készlet egy változat, a ballonszínből három van a képen. A réz lett a feloldható, mert a terv ezt írta. Ha a másik kettő tetszik, egy sorral cserélhető (`BALLOONS` a `src/render/ship.ts`-ben).

### F. Baráti csoportok – **kód és SQL kész, séma nélkül rejtve**, commit `95f8a21`
- **Mi készült:** a `supabase/groups.sql` két táblát hoz létre (`groups`, `group_members`), RLS-sel. A böngésző kulcsa közvetlenül semmit nem érhet el bennük. A függvények: `create_group`, `join_group`, `leave_group`, `my_groups`, `group_info`, `group_day`. A kód 6 karakteres, összetéveszthető betűk nélkül (nincs 0/O, 1/I/L). A kliens oldalán (`src/online/groups.ts`, `src/ui/groups.ts`): Groups gomb a menüben, „See how your groups flew today →” link a napi vége-képernyőn, csoport létrehozása, csatlakozás kóddal, meghívó link másolása, kilépés, és meghívó-ablak `?group=CODE` linkről. A név a toplistás név, ha még nincs, ott kéri. A csoport csak magasságot és színes négyzeteket mutat, válaszokat nem.
- **Rejtve séma nélkül:** betöltéskor egyszer meghívja a `my_groups` függvényt. Ha ez hibát ad (404 vagy PGRST202, vagyis nincs ilyen függvény), illetve ha nincs hálózat, a Groups gomb és a vége-képernyős link nem jelenik meg, a `?group=` paraméter pedig nem csinál semmit. Teszt őrzi: `src/online/groups.test.ts`.
- **Kipróbálva:**
  - Az SQL-t egy helyi PostgreSQL 16-on futtattam a `schema.sql` után, kétszer egymás után (többször futtatható). Az anon szerepkörrel kipróbáltam: közvetlen táblaolvasás és -írás tiltva; csoport létrehozása; csatlakozás kisbetűs kóddal; dupla csatlakozás nem duplikál; nem létező kódra „no such group”; a `group_day` a tagoknak megmutatja az eredményt (a szerver számolta magasságot), kívülállónak 0 sort ad; a 3 csoportos limit működik; az utolsó kilépő törli a csoportot.
  - A kliens tesztje (`groups.test.ts`) a kódformát, a linket és az SQL-lel való egyezést (függvénynevek, kódminta, limit) nézi.
  - Playwrighttal mockolt szerverrel: séma nélkül nincs Groups gomb; sémával csoport létrehozása és a lista; meghívó linkről csatlakozás (a `?group=` utána eltűnik az URL-ből); iPhone nézetben egy régi napi (`?day=2026-12-14`) végén a csoport-link és a csoportlap.
- **Döntöttem:** (Kérdések 5.) erre nem volt javaslat, ezért a legóvatosabb megoldást választottam: legfeljebb 30 tag egy csoportban, egy játékos legfeljebb 3 csoportban lehet, és naponta legfeljebb 3 új csoportot hozhat létre. A csoport más tagjainak eredményét akkor is látni, ha te még nem repültél aznap, mert csak magasság és négyzet látszik, válasz nem. Az SQL külön fájl (`groups.sql`), hogy a meglévő `schema.sql`-hez ne kelljen nyúlni.
- **Nyitva:** a `groups.sql` lefuttatása a Supabase-ben (lásd a PR leírását), utána egy éles próba két böngészővel.

### Egyéb
- **Krug/Chemtech:** nem nyúltam hozzájuk, ahogy kérted (Kérdések 7.).
- **Sorrend (Kérdések 1.):** A → F volt a terv. Az A és a B hálózat híján először elakadt, ezért a C–F-et vettem előre, és az A-t meg a B-t a hálózat engedélyezése után csináltam meg.
- A CLAUDE.md-be bekerült az Archive, a Practice, a kozmetikumok, a csoportok, a buff-ikonok és az autocomplete-ikonok rövid leírása, a `supabase/README.md`-be a csoportok telepítése.
- **Környezet:** a cloud sessionhöz létrejött egy személyes `topside` környezet, amely eléri a CommunityDragont, a Data Dragont és a wikit (a Supabase-t nem). Az adat-scriptek ott futtathatók, a Node-nak `NODE_USE_ENV_PROXY=1` kell a proxyhoz.
