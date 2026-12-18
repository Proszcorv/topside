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
_(A cloud chat ide írja, pontonként: mi készült el, a commit, mit próbált ki és hogyan, mi maradt nyitva, és milyen döntést hozott a felhasználó helyett.)_
