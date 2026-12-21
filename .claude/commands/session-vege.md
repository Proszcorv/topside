---
description: Munkamenet lezárása – összefoglaló, döntések, hol tartunk, commit-javaslat
---

Lezárjuk ezt a munkamenetet. A felhasználóval magyarul beszélj. Ebben a sorrendben haladj, és **amíg a felhasználó jóvá nem hagyja, semmit ne írj át**.

## 0. Tájékozódás (csak olvasás)
- `git status`, `git diff --stat`, és a munkamenet alatt készült commitok (`git log --oneline` a munkamenet elejétől).
- A beszélgetésből: mi volt a cél, mi készült el, mi akadt el, milyen döntés született.
- Nézd meg a dokumentáló fájlokat, hogy tudd, mi hova való:
  - `CLAUDE.md`: a játék specifikációja. Csak akkor kerül bele valami, ha egy döntés a specifikációt változtatja, és akkor is **egy-két tömör mondat** a megfelelő szakaszba, összefoglaló vagy napló soha.
  - `docs/DONTESEK.md`: döntések és „hol tartunk” (ha még nincs, lásd a 2. pontot).
  - `docs/scoring.md`: a pontozási skálákról szóló döntések és megfigyelések ide valók (a „Megfigyelések” résznél, dátummal).
  - `docs/plan.md`: egy korábbi, lezárt UX-csomag terve és riportja (2026-12-19). Csak akkor nyúlj hozzá, ha a munkamenet kifejezetten azt a tervet folytatta.
  - `README.md`, `supabase/README.md`: játékosoknak, illetve a Supabase telepítéséhez. Csak akkor, ha a munkamenet ezeket érinti (például új SQL-fájl, amit le kell futtatni).

## 1. Összefoglaló
Legfeljebb 5 pont: mi készült el (commit-hash-sel, ha van), és mi maradt félbe vagy kipróbálatlan. Őszintén: ami nem futott le vagy nincs ellenőrizve, azt így írd.

## 2. Döntések
Döntés az, amit a felhasználó eldöntött vagy jóváhagyott, és egy későbbi munkamenetnek tudnia kell (például „a Practice-ben van időkorlát”, „a magassági skála marad”). Apró implementációs részlet nem az.
- Mindegyikhez: dátum (ÉÉÉÉ-HH-NN), egy mondat a döntésről, egy mondat az indokról, és ha van, a commit.
- **Ha még nincs `docs/DONTESEK.md`:** javasold, hogy létrehozod, az alábbi szerkezettel, és csak a felhasználó igenje után hozd létre. A CLAUDE.md elejére (az első bekezdés után) ilyenkor egyetlen sort javasolj: „Döntések, hol tartunk, következő lépés: `docs/DONTESEK.md`.”, hogy egy új munkamenet megtalálja.
  ```markdown
  # Döntések és állapot

  ## Hol tartunk
  _Frissítve: ÉÉÉÉ-HH-NN_
  - Utolsó kész lépés: …
  - Félbemaradt: …
  - Következő lépés: …
  - A felhasználóra vár: … (például SQL lefuttatása, PR merge)

  ## Döntések
  <!-- legújabb felül -->
  - **ÉÉÉÉ-HH-NN – <rövid cím>.** <Döntés.> Indok: <…>. (<commit>)
  ```
- A döntéseket a „Döntések” rész tetejére írd, a régieket ne írd át. Ha egy új döntés felülír egy régit, a régi sor végére írd: „(felülírva: ÉÉÉÉ-HH-NN)”.
- Ha egy döntés a specifikációt változtatja, a `CLAUDE.md` megfelelő mondatát is javítsd (röviden), vagy a pontozásnál a `docs/scoring.md`-t.
- Ha nem született döntés, írd ki, hogy nem volt, és hagyd ki ezt a lépést.

## 3. Hol tartunk
A `docs/DONTESEK.md` „Hol tartunk” részét **cseréld le** (ez nem napló, mindig csak a mostani állapot), úgy, hogy egy új munkamenet ebből tudjon folytatni: az utolsó kész lépés, ami félbemaradt (fájl, függvény, mi hiányzik még), a következő konkrét lépés, és ami a felhasználóra vár. Legfeljebb 6–8 sor.

## 4. Commit-javaslat
- Ha van commitolatlan változás, előbb futtasd le: `npx vitest run` és `npm run build`. Csak akkor javasolj commitot, ha mindkettő zöld; ha nem, írd meg, mi bukott el, és ne javasolj commitot.
- A javasolt üzenet a repó stílusát kövesse: angol, rövid, „Terület: mi változott” forma (például `Phones: the card sits on the keyboard, the airship stays in view`), szükség esetén pár soros törzzsel, a végén a szokásos `Co-Authored-By` sorral.
- Ha a 2–3. pont dokumentum-változásai is elkészülnek, javasold, hogy ugyanabba a commitba vagy egy külön `Docs: …` commitba menjenek.
- **Ne commitolj és ne pusholj magadtól**, csak ha a felhasználó kéri.

## Kimenet
Egyetlen üzenetben mutasd meg:
1. az összefoglalót (max. 5 pont),
2. a tervezett fájlváltozásokat fájlonként, röviden (a beírandó sorokkal együtt),
3. a teszt/build eredményét és a commit-javaslatot.

Utána kérdezd meg, hogy mehet-e. Csak az igen után írj a fájlokba.
