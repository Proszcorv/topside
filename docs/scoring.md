# Pontozási skálák kérdéstípusonként

Ez a lap azt mutatja, hogy az egyes kérdéseknél milyen eltérés melyik sávot éri. Arra való, hogy később, valódi eredmények alapján át lehessen nézni, hol túl szigorú vagy túl engedékeny a pontozás. **Ez nyilvántartás, a szabályokon nem változtat.** A számok a 2026-12-21-i main állapotából, a sablonokból (`src/puzzles/templates.ts`) és a sávhatárokból (`BAND_LIMITS`, `src/game/scoring.ts`) számolva készültek. Ha valamelyik változik, ezt a lapot is újra kell generálni.

## Hogyan működik

- Minden kérdéstípusnak van egy **skálája** (`scale`, vagy az értékkel együtt növő `scaleFor`).
- A sávot az eltérés és a skála hányadosa (`|válasz − helyes| / skála`) dönti el, körtípusonként más határokkal:

| sáv | „Mennyi?” (`guess`) | „Nevezd meg” (`name`) | emelkedés |
|---|---|---|---|
| Bullseye (`perfect`) | 0 eltérés | 0 eltérés | +600 m |
| So close (`great`) | ≤ 0,35 skála | ≤ 0,1 skála | +360 m |
| Nice (`good`) | ≤ 1,25 skála | ≤ 1 skála | +220 m |
| Not bad (`ok`) | ≤ 3 skála | ≤ 2,5 skála | +120 m |
| Off (`bad`) | ≤ 6 skála | ≤ 5 skála | −40 m |
| Way off (`miss`) | e fölött | e fölött | −110 m |

- A `scaleFor` ott kell, ahol az értékek nagyságrendekben szóródnak (például a szörnyek HP-ja 60-tól 16 300-ig). Itt a skála az **igazi értékkel** arányos, ezért a táblázatban a medián értékre számolt példa látszik.
- A „Nevezd meg” körben az eltérés a választott champion vagy item értéke és a célérték között számít.

## Táblázat

A „Mennyi?” és a „Nevezd meg” oszlop a **So close / Nice / Not bad / Off** felső határát mutatja az adott egységben. Ami ezen túl van, az Way off. A „–” azt jelenti, hogy abból a kérdéstípusból nincs „Nevezd meg” kör. A tartomány a kérdezhető értékek legkisebb és legnagyobb eleme. Az item-statoknál a 0 azokat az itemeket jelenti, amelyek nem adják az adott statot: ezek válaszként érvényesek, célértéknek viszont nem kerülnek ki.

| kategória | kérdéstípus | egység | tartomány | skála | „Mennyi?” határai | „Nevezd meg” határai |
|---|---|---|---|---|---|---|
| Item cost | Item cost (`item-gold`) | gold | 50–3500 | 200 | ±70 / ±250 / ±600 / ±1200 | ±20 / ±200 / ±500 / ±1000 |
| Item stats | Armor (`item-armor`) | Armor | 0–100 | 5 | ±1,8 / ±6,3 / ±15 / ±30 | ±0,5 / ±5 / ±12,5 / ±25 |
| Item stats | Magic Resist (`item-mr`) | Magic Resist | 0–100 | 5 | ±1,8 / ±6,3 / ±15 / ±30 | ±0,5 / ±5 / ±12,5 / ±25 |
| Item stats | Attack Damage (`item-ad`) | Attack Damage | 0–90 | 5 | ±1,8 / ±6,3 / ±15 / ±30 | ±0,5 / ±5 / ±12,5 / ±25 |
| Item stats | Ability Power (`item-ap`) | Ability Power | 0–130 | 10 | ±3,5 / ±12,5 / ±30 / ±60 | ±1 / ±10 / ±25 / ±50 |
| Item stats | Health (`item-hp`) | Health | 0–1000 | 50 | ±17,5 / ±62,5 / ±150 / ±300 | ±5 / ±50 / ±125 / ±250 |
| Champion stats | Attack range (`champ-range`) | – | 125–650 | 50 | ±17,5 / ±62,5 / ±150 / ±300 | ±5 / ±50 / ±125 / ±250 |
| Champion stats | Move speed (`champ-ms`) | – | 315–355 | 10 | ±3,5 / ±12,5 / ±30 / ±60 | – |
| Champion stats | Base HP (`champ-hp`) | HP | 410–696 | 40 | ±14 / ±50 / ±120 / ±240 | ±4 / ±40 / ±100 / ±200 |
| Release | Release year (`champ-year`) | – | 2009–2026 | 2 | ±0,7 / ±2,5 / ±6 / ±12 | ±0,2 / ±2 / ±5 / ±10 |
| Skins | Skins (`champ-skins`) | skins | 1–23 | 4 | ±1,4 / ±5 / ±12 / ±24 | ±0,4 / ±4 / ±10 / ±20 |
| Skins | Skin release (`skin-year`) | – | 2009–2026 | 1.5 | ±0,5 / ±1,9 / ±4,5 / ±9 | – |
| Skins | Skin price (`skin-cost`) | RP | 390–3250 | 150 | ±52,5 / ±188 / ±450 / ±900 | – |
| Skins | Skin line (`skin-line`) | skins | 5–39 | 3 | ±1 / ±3,8 / ±9 / ±18 | – |
| Regions | Region (`region-size`) | champions | 7–23 | 2 | ±0,7 / ±2,5 / ±6 / ±12 | – |
| Height | Height (`lore-height`) | cm | 20–274 | 6 | ±2,1 / ±7,5 / ±18 / ±36 | – |
| Height | Giant height (`lore-giant`) | m | 3–104 | max(0,6, v * 0,12) (a mediánnál, 5: 0,6) | ±0,2 / ±0,8 / ±1,8 / ±3,6 | – |
| Age | Age (`lore-age`) | years | 7–7998 | max(3, v * 0,1) (a mediánnál, 34: 3,4) | ±1,2 / ±4,3 / ±10,2 / ±20,4 | – |
| Monsters | Monster gold (`monster-gold`) | gold | 8–250 | max(3, v * 0,1) (a mediánnál, 75: 7,5) | ±2,6 / ±9,4 / ±22,5 / ±45 | ±0,8 / ±7,5 / ±18,8 / ±37,5 |
| Monsters | Monster XP (`monster-xp`) | XP | 10–650 | max(3, v * 0,1) (a mediánnál, 95: 9,5) | ±3,3 / ±11,9 / ±28,5 / ±57 | ±1 / ±9,5 / ±23,8 / ±47,5 |
| Monsters | Monster HP (`monster-hp`) | HP | 60–16300 | max(40, v * 0,08) (a mediánnál, 2300: 184) | ±64,4 / ±230 / ±552 / ±1104 | ±18,4 / ±184 / ±460 / ±920 |
| Monsters | Monster damage (`monster-ad`) | AD | 7–175 | max(2, v * 0,1) (a mediánnál, 57: 5,7) | ±2 / ±7,1 / ±17,1 / ±34,2 | ±0,6 / ±5,7 / ±14,3 / ±28,5 |
| Monsters | Monster speed (`monster-ms`) | – | 250–525 | 15 (a mediánnál, 330: 15) | ±5,3 / ±18,8 / ±45 / ±90 | ±1,5 / ±15 / ±37,5 / ±75 |
| Buffs | Buff % (`buff-percent`) | % | 2–60 | max(1, v * 0,25) (a mediánnál, 6: 1,5) | ±0,5 / ±1,9 / ±4,5 / ±9 | – |
| Buffs | Buff timer (`buff-seconds`) | seconds | 3–180 | max(1, v * 0,12) (a mediánnál, 120: 14,4) | ±5 / ±18 / ±43,2 / ±86,4 | – |
| Buffs | Buff value (`buff-amount`) | – | 4–220 | max(1, v * 0,15) (a mediánnál, 15: 2,3) | ±0,8 / ±2,8 / ±6,8 / ±13,5 | – |
| The Rift | Structure health (`rift-health`) | HP | 3500–9000 | max(100, v * 0,08) (a mediánnál, 5000: 400) | ±140 / ±500 / ±1200 / ±2400 | – |
| The Rift | Rift gold (`rift-gold`) | gold | 20,4–420 | max(2, v * 0,12) (a mediánnál, 120: 14,4) | ±5 / ±18 / ±43,2 / ±86,4 | – |
| The Rift | Rift rules (`rift-rules`) | – | 10–900 | max(1, v * 0,12) (a mediánnál, 180: 21,6) | ±7,6 / ±27 / ±64,8 / ±130 | – |

## Megfigyelések (átnézendő, nem eldöntött)

- **Magasság (`lore-height`):** a So close ±2 cm-ig tart, így Jayce-re (188 cm) a 185 csak Nice. Megbeszéltük, hogy **így marad** (2026-12-21): a 150 cm Way off, tehát a durva tévedéseket jól kezeli, és csak a nagyon közeli tippek között szigorú.
- **Elérhetetlen So close egész számos adatnál:** ahol az érték egész szám, és a So close határa 1 alatt van, ott ez a sáv nem jöhet ki. Ilyenkor csak Bullseye vagy Nice lehet a vége.
  - „Mennyi?” körök: megjelenési év (±0,7), skin megjelenési éve (±0,5) és a régiók mérete (±0,7).
  - „Nevezd meg” körök: a legtöbb kérdéstípus. Például a megjelenési évnél ±0,2, az armornál ±0,5, a skinek számánál ±0,4.
  - Lehet, hogy ez így jó (a pontos találat úgyis Bullseye), de érdemes eldönteni, hogy a „1-gyel mellé” So close legyen-e.
- **Óriások (`lore-giant`):** az 5 m körüli óriásoknál a skála a 0,6 m-es minimumon áll (So close ±0,2 m), de az érték egész méterre van kerekítve. Így itt is csak a pontos találat ér többet a Nice-nál.
- A későbbi hangoláshoz a Supabase `daily_results` négyzetsoraiból kategóriánként ki lehet számolni a sávok tényleges arányát. Ahol a So close vagy a Nice nagyon ritka, ott valószínűleg túl szigorú a skála.

## Ha változtatunk

A skála átírása a már lejátszott napok visszajátszott sávjait is megváltoztatná (history, statisztika, régi magasságok). Ezért egy dátumtól kell érvénybe lépnie, ahogy a `since`, a `VARIETY_FROM` és a `SPREAD_FROM` működik, és teszttel kell őrizni, hogy a korábbi napok eredménye ne változzon.
