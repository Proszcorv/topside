# Döntések és állapot

## Hol tartunk
_Frissítve: 2026-12-21_
- Utolsó kész lépés: a 16.24.1-es skin-adatfrissítés (PR #2, 16c7f0f); előtte a telefonos nézet (5291e81) és a fix nap (39e4114).
- Félbemaradt: nincs.
- Kipróbálatlan: nincs (a telefonos nézetet a felhasználó valódi telefonon kipróbálta).
- Következő lépés: a summoner spell kérdések 2026-12-24-én élesednek; utána a valódi eredmények alapján érdemes megnézni a skálájukat.
- Nyitott adatkérdések: Krug HP 1400, Chemtech Drake AD 47, a békák száma; és a docs/scoring.md „1-gyel mellé legyen-e So close” kérdése.
- A felhasználóra vár: semmi.

## Döntések
<!-- legújabb felül -->
- **2026-12-31 – A GitHub Pages már csak átirányít a playtopside.pages.dev-re.** Akinek ott van mentése, annak a `mirror/index.html` elmondja, hogyan viheti át profillal; a játék ott a `play.html`-en még elérhető. A tesztek továbbra is ebben a workflow-ban futnak minden pushnál. Indok: a tükörre nincs szükség, de a régi megosztott linkek oda mutatnak. Később a `play.html` elhagyható.
- **2026-12-30 – A nap az utolsó válasznál számít bele a streakbe, nem a Results gombnál.** Ha közben újratöltik vagy bezárják az oldalt, a streak és a statisztika akkor is megvan. Az újratöltés miatt elveszett kört a menü és a következő kérdés is kiírja; a szabály maga maradt. Indok: a 7. körnél újratöltött nap befejezettnek látszott, de nem számított.
- **2026-12-30 – A legutóbb választott hajódizájn érvényes minden eszközön.** A választás mellé az időpontja is mentődik (`at`), szinkronkor a frissebb nyer. Indok: eddig minden eszköz a saját régi választását tartotta meg, és azt írta vissza a profilba.
- **2026-12-27 – A régi oldal magától újratölt.** A menü megnyitásakor, a laphoz visszatéréskor és a Daily indításakor a játék megnézi, hogy új nap vagy új build van-e (`src/online/fresh.ts`). Új buildnél a már elkezdett napot nem tölti újra, mert a válaszok a régi sorsoláshoz tartoznak; net nélkül is el lehet indulni. Indok: egy játékos más kérdéseket kapott ugyanazon a napon, valószínűleg régi verzióval.
- **2026-12-22 – Friss kérdések a megszokott kategóriák helyett, 2026-12-24-től.** A napi kör az utolsó 7 napban legritkábban kérdezett kategóriákból választ, 30 napon belül nincs ismétlés, és 3 „Nevezd meg” kör van a 4 helyett. 120 napos szimulációban: 0 ismétlés (korábban 7), minden kategória a napok 42–67%-án (korábban 19–100%), a körök 43%-a „Nevezd meg”. Indok: a felhasználó szerint fontosabb, hogy sok új kérdés jöjjön, mint hogy mindig legyen például Release. (`FRESH_FROM`)
- **2026-12-22 – Tizedes válasz a számmezőben.** Pont vagy vessző után pontosan 3 számjegy ezres tagolás, egyébként tizedes („20.4”, „20,4”). Indok: a passzív gold (20,4) eddig megválaszolhatatlan volt. A Barrier 2,5 mp-e így bekerült a kérdések közé.
- **2026-12-22 – Summoner spell kérdések, csak „Mennyi?” körként, 2026-12-24-től.** 46 kérdés a Rift 9 spelljéből: cooldown, szinttel növő értékek (1. és 18. szint), fix hatások, Smite, range. Kimarad a feloldási szint, az Ignite 1,056 mp-es tickje, a Barrier 2,5 mp-e (csak egész szám írható be), a Flash és a Heal range-e (a forrásai eltérnek), és az ARAM-os Clarity és Mark. Indok: 11 spellből a „Nevezd meg” túl könnyű lenne, sok az azonos érték.
- **2026-12-21 – Körönkénti statisztika: nincs szerveroldali alsó határ.** 5 játékos alatt csak a felület rejti a számokat, a szerver kiadja őket. Indok: a felhasználó szerint ez nem számít.
- **2026-12-21 – A felhős telefonos munka élesbe ment.** A main-yxmtbl ág (telefonos nézet, körönkénti statisztika, heti adatfrissítés, pontozási táblázat) beolvasztva. Indok: a tesztek és a build zöldek voltak. (5291e81)
- **2026-12-20 – A nap egy helyben áll.** Bal felül marad, a határ fölött tűnik elő, a felhők előtte úsznak. Indok: így tisztább, mint ha a magassággal mozogna. (39e4114)
- **2026-12-20 – Endlessben minden kör 10 mp.** A nehezítés csak a gyorsuló süllyedés. Indok: a futás végén 4 mp alatt nem lehetett elolvasni a kérdést. (539d508)
- **2026-12-20 – Szétszórt kérdések.** Endlessben mindig a legritkábban kérdezett kategória, kérdéstípus és kérdés jön. 2026-12-21-től a napi kör kerüli az előző 30 nap pontos kérdéseit, és a sok jó válaszos „Nevezd meg” célérték (például a 2009-es megjelenés) ritkább. Indok: Fiora kora ötször jött, és a 2009-re túl sok a jó válasz. (ce2547a, 539d508)
- **2026-12-20 – A 3 hajódizájn a régi kozmetikumok helyett.** 3 napos streak → Chemtech, 7 napos → Hextech, 10 bullseye → Shimmer. Indok: a felhasználó így képzelte. (f9b14e6)
- **2026-12-20 – Menu gomb és a csoporttagok Flight logja.** Válaszok nélkül, csak magasság és négyzetek. Indok: kérés. (afd1b36)
- **2026-12-19 – Profil: név + jelszó, e-mail nélkül.** Opcionális; a toplistán és a csoportokban csak profillal lehet szerepelni, a név hetente egyszer változtatható. Indok: egyszerű és nem idegesítő. (1ccf474)
- **2026-12-21 – Döntések és állapot egy helyen.** A döntések és a „hol tartunk” a docs/DONTESEK.md-be kerülnek, a /session-vege frissíti őket. Indok: eddig nem volt rájuk hely, a CLAUDE.md pedig maradjon rövid. (ce4e418)
