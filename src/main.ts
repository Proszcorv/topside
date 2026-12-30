import './style.css';
import { addDays, dayNumber, todayKey } from './game/daily';
import { homeUrl } from './game/name';
import { BANDS, climbFor, nextCombo } from './game/scoring';
import { DAILY_ROUNDS, ENDLESS_START, Game, SINK, sinkRate } from './game/state';
import { clearDaily, cutOffRound, cutOffText, loadArchive, loadEndlessSeen, saveEndlessSeen, loadCosmetics, saveCosmetics, loadDaily, loadHistory, loadStats, markHowTo, recordDaily, recordHistory, saveArchive, saveDaily, savedDays, saveStats, seenHowTo, watchWrites, type Stats } from './game/storage';
import { archiveDays } from './game/archive';
import { ArchivePanel, type ArchiveDay } from './ui/archive';
import { practiceCategories, practiceGame, practiceSummary } from './game/practice';
import { PracticePanel } from './ui/practice';
import { GroupsPanel } from './ui/groups';
import { codeFromSearch, groupInfo, groupsReady, MAX_GROUPS, memberLog, memberLogsReady, myGroups } from './online/groups';
import { accountsReady, cachedAccount, refreshAccount, syncSaves, syncSoon } from './online/account';
import { isSynced, runs } from './game/saveMerge';
import { ProfilePanel } from './ui/profile';
import type { Category } from './puzzles/templates';
import { replayDaily } from './game/replay';
import { dailyGame } from './game/dailyRounds';
import { StatsPanel } from './ui/stats';
import { HowToPanel } from './ui/howto';
import { logFromBands, logStats, type LogStats } from './game/logStats';
import { isDesign, lookFor, type Progress } from './game/cosmetics';
import { sound } from './audio/sound';
import { FlightView } from './ui/flight';
import { fetchRoundStats, type RoundStats } from './online/roundStats';
import { betterThan, compareDaily, compareEndless, online, sendDaily, sendEndless, sendRecent } from './online/api';
import { reloadIfStale } from './online/fresh';
import { LeaderboardPanel } from './ui/leaderboard';
import type { Band } from './game/types';
import { ENDLESS_TIME_LIMIT, TIME_LIMIT, type Answer, type Outcome, type Round } from './puzzles/rounds';
import { mulberry32 } from './render/random';
import { Scene } from './render/scene';
import { RoundCard, onStageDock } from './ui/card';
import { EndScreen } from './ui/end';
import { Menu } from './ui/menu';
import { popup } from './ui/popup';
import { H, MAX_W, MIN_W, SHIP_X, SHIP_Y, W, ZONE } from './render/world';

const wrap = document.getElementById('wrap') as HTMLDivElement;
const canvas = document.getElementById('scene') as HTMLCanvasElement;
/** Phones: the stage grows for a moment after each answer (see FlightView). */
const fx = document.getElementById('fx') as HTMLElement;
const flight = new FlightView(wrap, [canvas, fx], () => SHIP_X * (parseFloat(wrap.style.getPropertyValue('--px')) || 1), SHIP_Y / H);
onStageDock((free) => flight.dock(free));
const hudAlt = document.getElementById('hud-alt') as HTMLElement;
const ui = document.getElementById('ui') as HTMLDivElement;

/** Room kept under the stage for the dev panel. */
const DEV_PANEL_H = import.meta.env.DEV ? 96 : 0;

/**
 * The UI's own pixel unit (CSS px per "--u") when it leaves the stage on a
 * small screen: card text is 4.2 units, so this gives 16 px text (16 px
 * also keeps phones from zooming into the input).
 */
const COMPACT_UNIT = 3.8;
/** Beside the stage on a short landscape screen the UI is a little denser (about 14 px text). */
const SIDE_UNIT = 3.3;
/** Below this stage scale the card on the stage would be too small to read. */
const MIN_OVERLAY_SCALE = 3.1;
/** Width of the UI column beside the stage on a landscape phone. */
const sidePanel = (availW: number) => Math.round(Math.min(400, Math.max(300, availW * 0.45)));

type Layout = 'overlay' | 'stack' | 'side';

/**
 * Fill the window. Large screens: the stage is 180 logical pixels tall and
 * as wide as the window allows (320-480), with the card on the stage. Small
 * screens ("compact"): the UI moves out of the stage with readable sizes,
 * below the stage in portrait ("stack") or beside it in landscape ("side").
 */
/** The tallest height seen at the current width: an open keyboard only makes the page shorter. */
let steady = { w: 0, h: 0 };

function fit(): void {
  flight.unapply();
  const availW = window.innerWidth;
  // some phone browsers shrink the page while the keyboard is open: that must not
  // flip the layout (portrait would turn into "side"), so a shorter page at the same
  // width keeps the tallest height seen (on touch screens; a desktop window may really shrink)
  const touch = matchMedia('(pointer: coarse)').matches;
  if (!touch || availW !== steady.w || window.innerHeight > steady.h) steady = { w: availW, h: window.innerHeight };
  const availH = steady.h - DEV_PANEL_H;
  let scale = availH / H;
  let w = availW / scale;
  if (w < MIN_W) {
    scale = availW / MIN_W;
    w = MIN_W;
  }
  let layout: Layout = 'overlay';
  if (scale < MIN_OVERLAY_SCALE) {
    if (availW >= availH * 1.25) {
      layout = 'side';
      // the dev panel is hidden here, so the stage may use the full height
      const stageW = availW - sidePanel(availW);
      scale = Math.min(window.innerHeight / H, stageW / MIN_W);
      w = stageW / scale;
    } else {
      layout = 'stack';
      // the stage takes the full width, and at most about 45% of the height
      w = Math.max(MIN_W, Math.min(MAX_W, (availW / (availH * 0.45)) * H));
      scale = availW / w;
    }
  }
  scene.resize(Math.min(MAX_W, Math.floor(w)), layout === 'overlay' ? 0.375 : 0.5, scale * (window.devicePixelRatio || 1));
  wrap.style.width = `${Math.round(W * scale)}px`;
  wrap.style.height = `${Math.round(H * scale)}px`;
  wrap.style.setProperty('--px', `${scale}px`);
  wrap.style.setProperty('--ship-x', String(SHIP_X));

  document.body.dataset.layout = layout;
  ui.style.setProperty('--u', `${layout === 'overlay' ? scale : layout === 'side' ? SIDE_UNIT : COMPACT_UNIT}px`);
  if (layout === 'overlay') {
    ui.style.width = '';
    if (ui.parentElement !== wrap) wrap.appendChild(ui);
  } else {
    ui.style.width = layout === 'side' ? `${sidePanel(availW)}px` : '';
    if (ui.parentElement !== document.body) wrap.after(ui);
  }
  flight.refit();
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fmt = new Intl.NumberFormat('en-US');
let shownAlt = -1;

const scene = new Scene(canvas, {
  reducedMotion,
  onAltitude: (m) => {
    sound.setAltitude(m);
    const r = Math.max(0, Math.round(m));
    if (r !== shownAlt) {
      shownAlt = r;
      hudAlt.textContent = `${fmt.format(r)} m`;
    }
  },
});
scene.start();
fit();
window.addEventListener('resize', fit);

// ---------------------------------------------------------------- sound

// browsers allow audio only after a gesture: start it on the first one
const unlockAudio = () => sound.unlock();
window.addEventListener('pointerdown', unlockAudio, { capture: true });
window.addEventListener('keydown', unlockAudio, { capture: true });
document.addEventListener('click', (e) => {
  if ((e.target as Element).closest?.('.btn, .log-day')) sound.click();
});
const toggles: [HTMLButtonElement, 'music' | 'sfx'][] = [
  [document.getElementById('toggle-music') as HTMLButtonElement, 'music'],
  [document.getElementById('toggle-sfx') as HTMLButtonElement, 'sfx'],
];
const showToggles = () => {
  for (const [b, k] of toggles) {
    const on = sound.settings[k];
    b.setAttribute('aria-pressed', String(on));
    b.title = `${k === 'music' ? 'Music' : 'Sound effects'}: ${on ? 'on' : 'off'}`;
  }
};
for (const [b, k] of toggles) b.addEventListener('click', () => sound.toggle(k));
sound.onChange(showToggles);
showToggles();

// ---------------------------------------------------------------- the game

const hudRound = document.getElementById('hud-round') as HTMLElement;
const hudSquares = document.getElementById('hud-squares') as HTMLElement;
/**
 * The rounds so far as small squares (phones show them in the top bar, in
 * place of the round label): one per round, colored once answered.
 */
function showSquares(bands: readonly Band[], total: number): void {
  if (!Number.isFinite(total)) return void hudSquares.replaceChildren();
  hudSquares.replaceChildren(
    ...Array.from({ length: total }, (_, i) => {
      const sq = document.createElement('i');
      sq.className = i < bands.length ? `band-${bands[i]}` : i === bands.length ? 'now' : '';
      return sq;
    }),
  );
}
const hudLabel = document.getElementById('hud-label') as HTMLElement;
const card = new RoundCard(ui);
const end = new EndScreen(ui);
const flightLog = new StatsPanel(ui);
const howTo = new HowToPanel(ui);
const board = new LeaderboardPanel(ui);
const archive = new ArchivePanel(ui);
const practice = new PracticePanel(ui);
const groupsPanel = new GroupsPanel(ui);
const profile = new ProfilePanel(ui);
/** Profiles (and save sync) are on once the server says they are installed (see supabase/accounts.sql). */
let accountsOn = false;
/** With profiles on, a player without one is asked to make one for this. */
const needsProfile = () => accountsOn && !cachedAccount();
/** Friend groups show once the server says they are installed (see supabase/groups.sql). */
let groupsOn = false;
/** Whether a group member's name opens their flight log (supabase/group-logs.sql). */
let memberLogsOn = false;
const fmtNum = new Intl.NumberFormat('en-US');
const params = new URLSearchParams(location.search);
/** Dev only: ?day=YYYY-MM-DD plays another day's puzzle. */
const devDay = import.meta.env.DEV ? params.get('day') : null;
const today = devDay ?? todayKey();

// In dev, every code save reloads the page, so only punish with ?strict.
const punishReload = !import.meta.env.DEV || params.has('strict');

/** Load the page again if its day or its build is out of date (true: a reload is coming). */
const freshen = (stillIdle: () => boolean): Promise<boolean> =>
  reloadIfStale(() => {
    const save = loadDaily(today);
    return { pageDay: today, nowDay: devDay ?? todayKey(), started: save.answers.length > 0 || save.started >= 0 };
  }, stillIdle);

/**
 * Play rounds until the game is done. `onAnswered` runs after each answer
 * (before the result shows), `onDone` when the last result is dismissed.
 */
function playRounds(game: Game, hooks: { onShow?: () => void; onAnswered?: (a: Answer) => void; onDone: () => void }): void {
  const play = () => {
    const round = game.current;
    const label = game.endless ? `Round ${game.index + 1}` : `${game.index + 1}/${game.total}`;
    hudRound.textContent = label;
    showSquares(game.bands, game.total);
    hooks.onShow?.();
    card.ask(round, label, TIME_LIMIT[round.kind], (a) => {
      const out = game.answer(a);
      showSquares(game.bands, game.total);
      hooks.onAnswered?.(a);
      scene.setTarget(game.altitude);
      scene.feedback(out.band, out.combo);
      sound.band(out.band, out.combo);
      popup(wrap, out.band, out.climb, out.combo, a === null);
      card.result(round, out, game.done ? 'Results →' : 'Next round →', () => {
        if (game.done) {
          flight.reset();
          card.hide();
          hooks.onDone();
        } else {
          game.next();
          play();
        }
      });
      flight.show(card.root);
    });
    // the same closeness as the result before it (the first question: the plain stage)
    flight.keep();
  };
  play();
}

function startDaily(): void {
  end.hide();
  hudLabel.textContent = `#${dayNumber(today)}`;
  const game = dailyGame(today);
  let save = loadDaily(today);

  // Replay what was already answered today. A round that was shown but not
  // answered (the page was reloaded mid-round) counts as out of time.
  try {
    for (const a of save.answers) {
      game.answer(a);
      if (!game.done) game.next();
    }
    const lost = punishReload && !game.done ? cutOffRound(save) : null;
    if (lost !== null) {
      game.answer(null);
      save.answers.push(null);
      saveDaily(save);
      if (!game.done) {
        game.next();
        card.setHint(cutOffText(lost));
      }
    }
  } catch {
    // unreadable save (e.g. the data changed): start the day over
    save = { day: today, answers: [], started: -1 };
    saveDaily(save);
    return startDaily();
  }

  scene.jumpTo(game.altitude);
  showSquares(game.bands, game.total);
  // The day counts from its last answer on, not from the Results button: the page may be
  // reloaded or closed in between. Recording a day twice changes nothing.
  const record = (): Stats => {
    const before = loadStats();
    const stats = recordDaily(before, today, game.altitude);
    if (stats !== before) saveStats(stats);
    recordHistory(today, { altitude: game.altitude, bands: [...game.bands] });
    return stats;
  };
  const finish = () => {
    const stats = record();
    applyLook();
    hudRound.textContent = 'end';
    let compareText = '';
    let compareBetter: number | undefined;
    let roundStats: RoundStats | null = null;
    const showEnd = () => {
      end.daily({
        day: dayNumber(today),
        altitude: game.altitude,
        bands: game.bands,
        log: replayDaily(today, save.answers).log,
        stats,
        streak: liveStreak(stats),
        onEndless: () => backToDock(() => depart(true, startEndless)),
        onMenu: () => backToDock(openMenu),
        onLog: () => {
          end.hide();
          openLog(showEnd);
        },
        onGroups: groupsOn
          ? () => {
              end.hide();
              openGroups(showEnd);
            }
          : undefined,
        onProfile: needsProfile()
          ? () => {
              end.hide();
              openProfile(showEnd);
            }
          : undefined,
      });
      end.setCompare(compareText, compareBetter);
      if (roundStats) end.setRoundStats(dayNumber(today), roundStats);
    };
    showEnd();
    if (online) {
      const altitude = game.altitude;
      void sendDaily(today, game.bands)
        .then(() => compareDaily(today, altitude))
        .then((c) => {
          if (!c || c.players < 1) return;
          compareBetter = c.players > 1 ? betterThan(c) : undefined;
          compareText =
            c.players === 1
              ? 'You are the first flyer today!'
              : `Better than ${compareBetter}% of ${fmtNum.format(c.players)} flyers today (average ${fmtNum.format(c.average)} m)`;
          end.setCompare(compareText, compareBetter);
        })
        .then(() => fetchRoundStats(today))
        .then((s) => {
          roundStats = s;
          if (s) end.setRoundStats(dayNumber(today), s);
        });
    }
  };
  if (game.done) return finish();

  playRounds(game, {
    onShow: () => {
      save.started = game.index;
      saveDaily(save);
    },
    onAnswered: (a) => {
      save.answers.push(a);
      saveDaily(save);
      if (game.done) record();
    },
    onDone: finish,
  });
}

/**
 * A past day's puzzle from the archive: the same seven rounds as on the
 * day, saved apart from the dailies. It counts nowhere (no streak, stats,
 * history or online result) and has no share, so it cannot pass for the
 * real daily. A reload simply goes on where it was.
 */
function startArchive(day: string): void {
  end.hide();
  hudLabel.textContent = `archive #${dayNumber(day)}`;
  const game = dailyGame(day);
  let save = loadArchive(day);
  try {
    for (const a of save.answers) {
      game.answer(a);
      if (!game.done) game.next();
    }
  } catch {
    save = { day, answers: [] };
    saveArchive(save);
    return startArchive(day);
  }
  scene.jumpTo(game.altitude);
  showSquares(game.bands, game.total);
  const finish = () => {
    hudRound.textContent = 'end';
    end.archive({
      day: dayNumber(day),
      date: archiveDate.format(new Date(`${day}T12:00:00Z`)),
      altitude: game.altitude,
      bands: game.bands,
      log: replayDaily(day, save.answers).log,
      onArchive: () => backToDock(openArchive),
      onMenu: () => backToDock(openMenu),
    });
    // how everyone did on the day itself (reading only: the archive sends nothing)
    void fetchRoundStats(day).then((s) => s && end.setRoundStats(dayNumber(day), s));
  };
  if (game.done) return finish();
  playRounds(game, {
    onAnswered: (a) => {
      save.answers.push(a);
      saveArchive(save);
    },
    onDone: finish,
  });
}
const archiveDate = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/**
 * Practice: questions from one category until the player stops, with the
 * daily's clock and card. The ship climbs and falls as usual but never
 * sinks for good. Nothing is saved, logged or sent.
 */
function startPractice(category: Category): void {
  end.hide();
  hudLabel.textContent = 'practice';
  const game = practiceGame(category, mulberry32(Math.floor(Math.random() * 2 ** 31)));
  scene.setTarget(game.altitude, 0.7);
  let bestCombo = 0;
  const stop = () => {
    flight.reset();
    card.hide();
    hudRound.textContent = 'end';
    end.practice({
      category,
      summary: practiceSummary(game.bands),
      bestCombo,
      onAgain: () => backToDock(() => depart(false, () => startPractice(category))),
      onOther: () => backToDock(openPractice),
      onMenu: () => backToDock(openMenu),
    });
  };
  const play = () => {
    const round = game.current;
    const label = `Practice ${game.index + 1}`;
    hudRound.textContent = String(game.index + 1);
    card.ask(round, label, TIME_LIMIT[round.kind], (a) => {
      const out = game.answer(a);
      bestCombo = Math.max(bestCombo, out.combo);
      scene.setTarget(game.altitude);
      scene.feedback(out.band, out.combo);
      sound.band(out.band, out.combo);
      popup(wrap, out.band, out.climb, out.combo, a === null);
      card.result(round, out, 'Next →', () => {
        game.next();
        play();
      }, { label: 'Finish', onClick: stop });
      flight.show(card.root);
    });
    flight.keep();
  };
  play();
}

/** The category picker for practice, at the dock. */
function openPractice(): void {
  wrap.classList.add('at-dock');
  practice.show({
    categories: practiceCategories(),
    onPick: (category) => {
      practice.hide();
      depart(false, () => startPractice(category));
    },
    onBack: () => {
      practice.hide();
      openMenu();
    },
  });
}

/**
 * Endless: the ship takes off gently to its start height. From the first
 * answer on it keeps sinking (faster with every answer), questions follow
 * each other with no Next button, and it ends when the ship hits the bottom
 * and sinks into the sludge. The score is how long you lasted.
 */
/** The right answer in a few words, for the endless popup. */
function rightAnswer(round: Round, out: Outcome): string {
  const v = round.template.format(out.best.value);
  if (round.kind === 'guess') return `${round.subject.name}: ${v}`;
  return `${out.best.names[0]}${out.best.count > 1 ? ` +${out.best.count - 1}` : ''}: ${v}`;
}

function startEndless(): void {
  end.hide();
  hudLabel.textContent = 'endless';
  // dev only: ?endlessAlt=1900 starts the run high up (to watch the fall)
  const devStart = import.meta.env.DEV ? Number(params.get('endlessAlt')) : NaN;
  const start = devStart > 0 ? devStart : ENDLESS_START;
  // the least asked categories and question types come first, across runs
  const seen = loadEndlessSeen();
  const game = new Game(mulberry32(Math.floor(Math.random() * 2 ** 31)), { total: Infinity, startAltitude: start, seen });
  scene.setTarget(start, 0.7);
  let t0 = 0;
  let last = 0;
  let raf = 0;
  let over = false;

  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const rate = sinkRate(game.bands.length);
    sound.setIntensity((rate - SINK.start) / 120);
    if (game.drain(rate * dt)) return lose(now);
    scene.setTarget(game.altitude, 3);
    raf = requestAnimationFrame(tick);
  };

  const lose = (now: number) => {
    if (over) return;
    over = true;
    cancelAnimationFrame(raf);
    card.hide();
    hudRound.textContent = 'end';
    scene.sinkAway();
    sound.sink();
    sound.setIntensity(0);
    const seconds = t0 ? (now - t0) / 1000 : 0;
    const stats = loadStats();
    const newBest = seconds > stats.endlessBestTime;
    saveStats({ ...stats, endlessBest: Math.round(Math.max(stats.endlessBest, game.peak)), endlessBestTime: Math.max(stats.endlessBestTime, seconds) });
    // send the run while the ship sinks; the comparison shows when it is back
    const compared =
      online && game.bands.length > 0
        ? sendEndless({ seconds, answers: game.bands.length, peak: game.peak }).then(() => compareEndless(seconds))
        : Promise.resolve(null);
    setTimeout(() => {
      const showEnd = (): void => {
        end.endless({
          seconds,
          answers: game.bands.length,
          peak: game.peak,
          bestSeconds: Math.max(stats.endlessBestTime, seconds),
          newBest,
          onAgain: () => backToDock(() => depart(true, startEndless)),
          onMenu: () => backToDock(openMenu),
          onProfile: needsProfile()
            ? () => {
                end.hide();
                openProfile(showEnd, 'Make a profile to get your flights on the leaderboard.');
              }
            : undefined,
          onBoard: online
            ? () => {
                end.hide();
                openBoard(showEnd);
              }
            : undefined,
        });
        void compared.then((c) => {
          if (c && c.players > 0) end.setCompare(`#${fmtNum.format(c.rank)} of ${fmtNum.format(c.players)} flyers · better than ${betterThan(c)}%`);
        });
      };
      showEnd();
    }, reducedMotion ? 800 : 3200);
  };

  const ask = () => {
    const round = game.current;
    const label = `Round ${game.index + 1}`;
    hudRound.textContent = label;
    card.ask(round, label, ENDLESS_TIME_LIMIT[round.kind], (a) => {
      if (over) return;
      const out = game.answer(a);
      saveEndlessSeen(seen);
      scene.setTarget(game.altitude, 3);
      scene.feedback(out.band, out.combo);
      sound.band(out.band, out.combo);
      popup(wrap, out.band, out.climb, out.combo, a === null, rightAnswer(round, out));
      if (!t0) {
        t0 = last = performance.now();
        raf = requestAnimationFrame(tick);
      }
      if (game.done) return lose(performance.now());
      // the first answers point the player to the ship, where the right answer shows
      card.setRecap(round, out, game.index < 2 ? '↑ The right answer shows by the ship' : undefined);
      game.next();
      ask();
    });
  };
  ask();
}

// ---------------------------------------------------------------- the dock

const menu = new Menu(ui);

/** The streak counts while today or yesterday was flown. */
const liveStreak = (stats: Stats): number => (stats.lastDay === today || stats.lastDay === addDays(today, -1) ? stats.streak : 0);

/** Fill the history from dailies saved before it existed (or lost from it). */
function backfillHistory(): void {
  const history = loadHistory();
  for (const day of savedDays()) {
    if (history[day] || day > today) continue;
    const save = loadDaily(day);
    if (save.answers.length < DAILY_ROUNDS) continue;
    try {
      const { game } = replayDaily(day, save.answers);
      if (game.done) recordHistory(day, { altitude: game.altitude, bands: [...game.bands] });
    } catch {
      // the data changed since: that day cannot be rebuilt
    }
  }
}
backfillHistory();

/** Highlights of all finished dailies (archive and practice never count). */
const dailyLog = () =>
  logStats(
    loadHistory(),
    savedDays()
      .filter((d) => d <= today)
      .map((d) => loadDaily(d))
      .filter((s) => s.answers.length >= DAILY_ROUNDS),
  );

/** What the cosmetics unlock by. */
const progress = (stats: Stats, log: LogStats): Progress => ({ bestStreak: stats.bestStreak, bestAltitude: stats.bestAltitude, bullseyes: log.bullseyes });

/** Dress the ship in the decorations chosen and earned. */
function applyLook(p: Progress = progress(loadStats(), dailyLog())): void {
  const look = lookFor(loadCosmetics(), p);
  const devBalloon = import.meta.env.DEV ? params.get('balloon') : null;
  // dev: ?design=chemtech tries a design without unlocking it
  const devDesign = import.meta.env.DEV ? params.get('design') : null;
  scene.setLook({ flag: false, balloon: devBalloon, design: isDesign(devDesign) ? devDesign : look.design, smoke: false });
}
applyLook();

function openLog(back: () => void): void {
  const stats = loadStats();
  const log = dailyLog();
  const p = progress(stats, log);
  flightLog.show({
    today,
    stats,
    history: loadHistory(),
    streak: liveStreak(stats),
    log,
    ship: {
      progress: p,
      chosen: loadCosmetics(),
      onToggle: (id, value) => {
        saveCosmetics({ ...loadCosmetics(), [id]: value });
        applyLook(p);
      },
    },
    onBack: () => {
      flightLog.hide();
      back();
    },
  });
}

/** The friend groups with today's results; `back` returns to where it was opened. */
function openGroups(back: () => void): void {
  if (needsProfile()) {
    // once a profile is made, on to the groups
    return openProfile(() => (cachedAccount() ? openGroups(back) : back()), 'Groups are for profiles: make one (just a name and a password) to make or join a group.');
  }
  groupsPanel.show({
    day: today,
    dayLabel: `today · #${dayNumber(today)}`,
    base: homeUrl(location),
    onMember: memberLogsOn
      ? (code, name) => {
          groupsPanel.hide();
          void openMemberLog(code, name, () => openGroups(back));
        }
      : undefined,
    onBack: () => {
      groupsPanel.hide();
      back();
    },
  });
}

/** A fellow group member's flight log, rebuilt from their daily results. */
async function openMemberLog(code: string, name: string, back: () => void): Promise<void> {
  const m = await memberLog(code, name);
  if (!m) return back();
  const days = Object.keys(m.history).sort();
  const run = runs(days);
  const last = days[days.length - 1] ?? null;
  const stats: Stats = {
    lastDay: last,
    streak: run.last,
    bestStreak: run.longest,
    played: days.length,
    bestAltitude: Math.max(0, ...days.map((d) => m.history[d].altitude)),
    endlessBest: m.endless?.peak ?? 0,
    endlessBestTime: m.endless?.seconds ?? 0,
  };
  flightLog.show({
    today,
    stats,
    history: m.history,
    streak: liveStreak(stats),
    log: logFromBands(m.history),
    who: name,
    onBack: () => {
      flightLog.hide();
      back();
    },
  });
}

/**
 * An invite link (?group=CODE) waits until the menu shows: a first visit opens
 * the rules sheet before it, and the invite must survive that.
 */
let pendingInvite = codeFromSearch(location.search);

/** Offer the pending invite, once groups work and the menu is up. */
async function offerInvite(): Promise<void> {
  const code = pendingInvite;
  if (!code || !groupsOn) return;
  pendingInvite = null;
  const url = new URL(location.href);
  url.searchParams.delete('group');
  history.replaceState(null, '', url);
  const [info, mine] = await Promise.all([groupInfo(code), myGroups()]);
  if (!info || !menu.visible || mine?.some((g) => g.code === code)) return;
  menu.hide();
  if (needsProfile()) {
    // make a profile (or sign in) first, then the invite comes back
    return openProfile(
      () => {
        if (cachedAccount()) pendingInvite = code;
        openMenu();
      },
      `You were invited to "${info.name}". Groups are for profiles: make one (just a name and a password) or sign in, then join.`,
      `?group=${code}`,
    );
  }
  groupsPanel.invite(info, (mine?.length ?? 0) >= MAX_GROUPS, (joined) => {
    groupsPanel.hide();
    if (joined) openGroups(openMenu);
    else openMenu();
  });
}

/**
 * The profile: make one or sign in, or (signed in) the name, the password
 * and signing out. `reason` says why it is asked for; `resume` is a query
 * string to come back to after signing in, which reloads the page.
 */
function openProfile(back: () => void, reason?: string, resume = ''): void {
  profile.show({
    accounts: accountsOn,
    account: cachedAccount(),
    reason,
    onCreated: () => {
      profile.hide();
      back();
    },
    // another player now: start over with the profile's progress
    onSwitched: () => location.replace(location.origin + location.pathname + resume),
    onBack: () => {
      profile.hide();
      back();
    },
  });
}

/** The endless leaderboard; only profiles show on it. */
function openBoard(back: () => void): void {
  board.show({
    accounts: accountsOn,
    account: cachedAccount(),
    onProfile: () => {
      board.hide();
      openProfile(() => openBoard(back), 'Make a profile to get your flights on the leaderboard.');
    },
    onBack: () => {
      board.hide();
      back();
    },
  });
}

/** Redraw what shows a player's progress after a sync brought news. */
function synced(changed: boolean): void {
  if (!changed) return;
  applyLook();
  if (menu.visible) openMenu();
}

/** A daily whose sending failed, or that was flown before signing in, goes up now. */
const sendMissed = () => {
  if (online && !devDay) void sendRecent(loadHistory(), today, addDays(today, -1));
};

void accountsReady().then(async (ok) => {
  if (!ok) return sendMissed();
  accountsOn = true;
  // every progress save goes to the profile a moment later
  watchWrites((key) => {
    if (isSynced(key)) syncSoon();
  });
  await refreshAccount();
  if (menu.visible) openMenu();
  synced(await syncSaves());
  sendMissed();
});

// coming back to the tab (perhaps after flying on the other device): catch up
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (menu.visible) void freshen(() => menu.visible);
  if (accountsOn) void syncSaves().then(synced);
});

/** Turn groups on once the server has them (the menu then gains its Groups button). */
void groupsReady().then((ok) => {
  if (!ok) return;
  groupsOn = true;
  if (menu.visible) openMenu();
  void memberLogsReady().then((on) => (memberLogsOn = on));
});

/** The list of past puzzles, at the dock. */
function openArchive(): void {
  wrap.classList.add('at-dock');
  const days: ArchiveDay[] = archiveDays(today).map((day) => {
    const save = loadArchive(day);
    let altitude: number | undefined;
    if (save.answers.length >= DAILY_ROUNDS) {
      try {
        altitude = replayDaily(day, save.answers).game.altitude;
      } catch {
        // the data changed since: show it as not finished
      }
    }
    return { day, answered: save.answers.length, altitude };
  });
  archive.show({
    days,
    rounds: DAILY_ROUNDS,
    history: loadHistory(),
    onPick: (day) => {
      archive.hide();
      depart(loadArchive(day).answers.length === 0, () => startArchive(day));
    },
    onBack: () => {
      archive.hide();
      openMenu();
    },
  });
}

function openHowTo(): void {
  howTo.show(openMenu);
}

/** The title menu, with the airship moored at the sewer dock. */
function openMenu(): void {
  wrap.classList.add('at-dock');
  const save = loadDaily(today);
  const stats = loadStats();
  // first visit: the rules sheet comes before the menu (not for players who already flew)
  if (!seenHowTo()) {
    markHowTo();
    if (stats.played === 0 && save.answers.length === 0) return openHowTo();
  }
  const daily = save.answers.length >= DAILY_ROUNDS ? 'done' : save.answers.length > 0 || save.started >= 0 ? 'going' : 'new';
  const lost = punishReload && daily === 'going' ? cutOffRound(save) : null;
  menu.show({
    day: dayNumber(today),
    daily,
    notice: lost === null ? undefined : cutOffText(lost),
    streak: liveStreak(stats),
    onLog: () => openLog(openMenu),
    onHelp: openHowTo,
    onArchive: openArchive,
    onGroups: groupsOn ? () => openGroups(openMenu) : undefined,
    onPractice: openPractice,
    onProfile: online ? () => openProfile(openMenu) : undefined,
    profileName: cachedAccount()?.username,
    onBoard: online ? () => openBoard(openMenu) : undefined,
    endlessBest: stats.endlessBest,
    onDaily: () =>
      void freshen(() => true).then((reloading) => {
        if (!reloading) depart(daily === 'new', startDaily);
      }),
    onEndless: () => depart(true, startEndless),
  });
  void offerInvite();
  void freshen(() => menu.visible);
}

/** Fade out, put the ship back at the sewer dock, fade in, then `then`. */
function backToDock(then: () => void): void {
  flight.reset();
  end.hide();
  card.hide();
  const veil = document.createElement('div');
  veil.className = 'veil';
  wrap.appendChild(veil);
  const ms = reducedMotion ? 150 : 450;
  requestAnimationFrame(() => veil.classList.add('on'));
  setTimeout(() => {
    scene.returnToDock();
    hudRound.textContent = '';
    showSquares([], Infinity);
    veil.classList.remove('on');
    setTimeout(() => veil.remove(), ms);
    then();
  }, ms);
}

/**
 * Leave the dock: the passengers of Zaun and Piltover walk up the gangway
 * (a click or key skips that), the ship casts off, then the game starts.
 */
function depart(board: boolean, start: () => void): void {
  wrap.classList.remove('at-dock');
  if (!board) {
    scene.launch();
    sound.whistle();
    start();
    return;
  }
  const skip = () => scene.dock.finishBoarding();
  wrap.addEventListener('pointerdown', skip);
  window.addEventListener('keydown', skip);
  scene.dock.board(6, Math.random).then(() => {
    wrap.removeEventListener('pointerdown', skip);
    window.removeEventListener('keydown', skip);
    scene.launch();
    sound.whistle();
    setTimeout(start, reducedMotion ? 300 : 1300);
  });
}

if (import.meta.env.DEV) {
  // ?alt=1200 jumps straight to an altitude (handy for screenshots).
  const alt = Number(params.get('alt'));
  mountDevPanel(alt > 0 ? alt : 0);
  // ?nocard shows the scene alone; ?endless / ?daily skip the menu
  if (params.has('nocard')) {
    scene.cruiseNow();
    if (alt > 0) scene.jumpTo(alt);
  } else if (params.has('endless')) {
    scene.cruiseNow();
    startEndless();
  } else if (params.has('daily')) {
    scene.cruiseNow();
    startDaily();
  } else {
    openMenu();
  }
} else {
  openMenu();
}

/** Dev-only controls to fly through the city and try the feedback effects. */
function mountDevPanel(startAlt: number): void {
  const zoneName = (m: number): string =>
    m < ZONE.sewerTop ? 'sewer'
      : m < ZONE.bridge - 20 ? 'Zaun'
        : m < ZONE.bridge + 40 ? 'the dam'
          : m < ZONE.piltoverTop ? 'Piltover'
            : m < ZONE.starsFrom ? 'clouds'
              : 'stars';

  const panel = document.createElement('div');
  panel.className = 'dev';
  panel.innerHTML = `
    <label><span class="tag">DEV</span><input id="dev-alt" type="range" min="0" max="2500" step="10" value="0"><span id="dev-zone">sewer</span></label>
    <div class="row">
      ${BANDS.map((b) => `<button data-band="${b}">${b}</button>`).join('')}
      <button id="dev-ship">Ship: pixel</button>
      <button id="dev-reset">Back down</button>
      <button id="dev-clear">Clear daily</button>
    </div>`;
  document.body.appendChild(panel);

  const slider = panel.querySelector<HTMLInputElement>('#dev-alt')!;
  const zoneLabel = panel.querySelector<HTMLElement>('#dev-zone')!;
  const setAlt = (m: number) => {
    slider.value = String(m);
    zoneLabel.textContent = zoneName(m);
    scene.setTarget(m);
  };

  let devCombo = 0;
  slider.value = String(startAlt);
  zoneLabel.textContent = zoneName(startAlt);
  slider.addEventListener('input', () => setAlt(Number(slider.value)));
  panel.querySelectorAll<HTMLButtonElement>('[data-band]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const band = btn.dataset.band as Band;
      devCombo = nextCombo(devCombo, band);
      const climb = climbFor(band, devCombo);
      setAlt(Math.max(0, Number(slider.value) + climb));
      scene.feedback(band, devCombo);
      sound.band(band, devCombo);
      popup(wrap, band, climb, devCombo, false);
    });
  });

  let original = false;
  const shipBtn = panel.querySelector<HTMLButtonElement>('#dev-ship')!;
  shipBtn.addEventListener('click', () => {
    original = !original;
    scene.setShipStyle(original ? 'original' : 'pixel');
    shipBtn.textContent = `Ship: ${original ? 'original' : 'pixel'}`;
  });
  panel.querySelector('#dev-reset')!.addEventListener('click', () => setAlt(0));
  panel.querySelector('#dev-clear')!.addEventListener('click', () => {
    clearDaily(today);
    location.reload();
  });
}
