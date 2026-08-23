/**
 * The match screen.
 *
 * The engine resolves a whole turn at once; this replays the resulting event
 * stream at a readable pace, updating the HP boxes as each event lands. The
 * manager can take every decision by hand or hand the arena over to the
 * assistant mid-match.
 */
import { h, sheet, closeSheet, toast, cx } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist, go } from '../app.js';
import { playerArena, arenaById } from '../../game/state.js';
import { buildSide, applyPlayerMatchResult, commitPlayerFixture } from '../../game/sim.js';
import { MatchSession } from '../../battle/match.js';
import { STATUS_FR } from '../../battle/engine.js';
import { RNG } from '../../core/rng.js';
import { species, sprite, move as getMove } from '../../core/dex.js';
import { TYPE_FR, TYPE_COLOR, effectiveness } from '../../core/types.js';
import { displayName } from '../../core/pokemon.js';
import { ratingClass } from '../format.js';

const SPEEDS = { lent: 900, normal: 480, rapide: 190, instantane: 0 };
const SPEED_FR = { lent: '🐢 Lent', normal: '▶︎ Normal', rapide: '⏩ Rapide', instantane: '⚡️ Instant' };

const M = {
  session: null,
  pending: null,
  opponent: null,
  isHome: true,
  humanSide: 0,
  queue: [],
  log: [],
  timer: null,
  speed: 'normal',
  auto: false,
  phase: 'idle',      // 'idle' | 'playing' | 'choose' | 'replace' | 'done'
  display: [null, null],
};

export function open(appRef, s) {
  const pm = s.pendingMatch;
  const home = arenaById(s, pm.home);
  const away = arenaById(s, pm.away);
  M.pending = pm;
  M.isHome = home.isPlayer;
  M.humanSide = home.isPlayer ? 0 : 1;
  M.opponent = home.isPlayer ? away : home;
  M.auto = !!playerArena(s).tactics.autoPlay;
  M.speed = s.settings.speed || 'normal';
  M.log = [];
  M.queue = [];
  M.phase = 'playing';

  M.session = new MatchSession({
    home: buildSide(s, home, { isPlayer: home.isPlayer }),
    away: buildSide(s, away, { isPlayer: away.isPlayer }),
    rng: new RNG(`${s.seed}-match-${s.season}-${s.day}`),
    humanSide: M.humanSide,
  });

  appRef.mode = 'match';
  enqueue(M.session.start());
  refresh();
  pump();
}

// ---------------------------------------------------------------------------
// Event replay
// ---------------------------------------------------------------------------

function enqueue(events) {
  for (const e of events) M.queue.push(e);
}

function applyEvent(e) {
  if (e.num !== undefined && e.side !== undefined) {
    M.display[e.side] = {
      name: e.name, num: e.num, hp: e.hp, maxhp: e.maxhp,
      level: e.level, status: e.status, sub: e.sub,
    };
  }
  if (e.text) {
    M.log.push({ text: e.text, tone: logTone(e) });
    if (M.log.length > 60) M.log.shift();
  }
}

function logTone(e) {
  if (e.type === 'crit' || e.type === 'effect' && e.tone === 'good') return 'hl';
  if (e.type === 'faint' || e.type === 'end') return 'bad';
  return '';
}

/** Drain the queue at the chosen pace, then hand control back. */
function pump() {
  clearTimeout(M.timer);
  const delay = SPEEDS[M.speed] ?? 480;
  const stepOne = () => {
    if (!M.queue.length) { onQueueEmpty(); return; }
    if (delay === 0) {
      while (M.queue.length) applyEvent(M.queue.shift());
      paint();
      onQueueEmpty();
      return;
    }
    applyEvent(M.queue.shift());
    paint();
    M.timer = setTimeout(stepOne, M.queue.length ? delay : delay / 2);
  };
  stepOne();
}

function onQueueEmpty() {
  const b = M.session.battle;
  if (b.ended) { M.phase = 'done'; paint(); finish(); return; }
  if (M.session.needsReplacement()) {
    // On autopilot the assistant also decides who comes in, otherwise the
    // match would stall on a tap the manager never asked to give.
    if (M.auto) {
      const act = M.session.aiAction(M.humanSide);
      const index = act.type === 'switch'
        ? act.index
        : b.sides[M.humanSide].team.findIndex((m) => !m.fainted);
      enqueue(M.session.chooseReplacement(index));
      M.phase = 'playing';
      pump();
      return;
    }
    M.phase = 'replace';
    paint();
    return;
  }
  if (M.auto) { M.phase = 'playing'; setTimeout(runTurn, SPEEDS[M.speed] ? 220 : 0); return; }
  M.phase = 'choose';
  paint();
}

function runTurn(humanAction = null) {
  const b = M.session.battle;
  if (b.ended) return;
  const opts = b.options(M.humanSide);
  const act = humanAction || (opts.forced
    ? { type: 'move', index: Math.max(0, b.active(M.humanSide).moves.findIndex((m) => m.id === opts.forced.id)) }
    : M.session.aiAction(M.humanSide));
  M.phase = 'playing';
  enqueue(M.session.step(act));
  pump();
}

// ---------------------------------------------------------------------------
// Painting
// ---------------------------------------------------------------------------

export function render(root) {
  root.innerHTML = `<div class="battle" id="battle-root">${shell()}</div>`;
  paint();
}

function shell() {
  const s = app.state;
  const foeSide = 1 - M.humanSide;
  return `
    <div class="battle-head row between">
      <div class="grow truncate">
        <div style="font-weight:700;font-size:14px" class="truncate">${h(M.opponent.name)}</div>
        <div class="tiny dim">${M.pending.competition === 'cup' ? `Coupe · ${h(M.pending.roundName)}` : `Journée ${M.pending.round}`} · ${M.isHome ? 'domicile' : 'extérieur'}</div>
      </div>
      <div style="margin-right:8px;text-align:right">
        <div class="row" style="gap:5px;justify-content:flex-end">
          <span class="tiny dim">ADV</span><span class="balls foe" id="balls-foe"></span>
        </div>
        <div class="row" style="gap:5px;justify-content:flex-end;margin-top:4px">
          <span class="tiny dim">MOI</span><span class="balls" id="balls-me"></span>
        </div>
      </div>
      <button class="btn sm ${M.auto ? 'primary' : ''}" data-act="mt:auto">${M.auto ? '🤖 Auto' : '🎮 Manuel'}</button>
      <button class="btn sm" data-act="mt:speed">${h(SPEED_FR[M.speed])}</button>
    </div>
    <div class="field" id="field"></div>
    <div class="battle-log" id="blog"></div>
    <div class="battle-actions" id="bactions"></div>`;
}

function paint() {
  const root = document.getElementById('battle-root');
  if (!root) return;
  const field = document.getElementById('field');
  const blog = document.getElementById('blog');
  const bact = document.getElementById('bactions');
  if (!field) return;

  const foeSide = 1 - M.humanSide;
  field.innerHTML = `
    ${slotMarkup(M.display[foeSide], 'foe', 'front')}
    ${slotMarkup(M.display[M.humanSide], 'mine', 'back')}`;

  blog.innerHTML = M.log.slice(-30).map((l) => `<p class="${l.tone}">${h(l.text)}</p>`).join('');
  blog.scrollTop = blog.scrollHeight;

  bact.innerHTML = actionsMarkup();

  // Keep the header in sync: remaining Pokémon on both sides, and the toggles.
  const b2 = M.session.battle;
  const dots = (side) => b2.sides[side].team
    .map((m) => `<i class="${m.fainted ? 'out' : ''}"></i>`).join('');
  const me = document.getElementById('balls-me');
  const foe = document.getElementById('balls-foe');
  if (me) me.innerHTML = dots(M.humanSide);
  if (foe) foe.innerHTML = dots(1 - M.humanSide);
  const head = root.querySelector('.battle-head');
  if (head) {
    const autoBtn = head.querySelector('[data-act="mt:auto"]');
    autoBtn.className = `btn sm ${M.auto ? 'primary' : ''}`;
    autoBtn.textContent = M.auto ? '🤖 Auto' : '🎮 Manuel';
    head.querySelector('[data-act="mt:speed"]').textContent = SPEED_FR[M.speed];
  }
}

function slotMarkup(d, cls, side) {
  if (!d) return '';
  const pctHp = Math.max(0, (d.hp / d.maxhp) * 100);
  const tone = pctHp > 50 ? '' : pctHp > 20 ? 'mid' : 'low';
  const st = d.status ? STATUS_FR[d.status] : null;
  return `<div class="slot ${cls}">
    <div class="hpbox">
      <div class="n"><span class="truncate">${h(d.name)}</span>
        <span class="mono dim">N.${d.level}</span></div>
      <div class="hpbar"><i class="${tone}" style="width:${pctHp}%"></i></div>
      <div class="row between tiny mono dim" style="margin-top:3px">
        <span>${st ? `<span style="color:${st.color};font-weight:800">${st.short}</span>` : ''}${d.sub ? ' <span class="accent">CLONE</span>' : ''}</span>
        <span>${d.hp}/${d.maxhp}</span>
      </div>
    </div>
    <div class="sprite-wrap"><img class="sprite lg" src="${sprite(d.num, side)}" alt=""></div>
  </div>`;
}

function actionsMarkup() {
  const b = M.session.battle;
  if (M.phase === 'done') {
    return `<button class="btn primary block" data-act="mt:finish">Voir le rapport de match</button>`;
  }
  if (M.phase === 'playing') {
    return `<div class="center dim small" style="padding:14px 0">…</div>`;
  }
  if (M.phase === 'replace') {
    return `<div class="tiny dim" style="margin-bottom:6px">Qui entre ?</div>${partyStrip(true)}`;
  }
  const opts = b.options(M.humanSide);
  const me = b.active(M.humanSide);
  const foe = b.active(1 - M.humanSide);
  if (opts.forced) {
    return `<div class="center small dim" style="padding:10px 0">${h(me.name)} est engagé sur ${h(getMove(opts.forced.id).nameFr)}.</div>
      <button class="btn primary block" data-act="mt:forced">Continuer</button>`;
  }
  return `
    ${partyStrip(false)}
    <div class="move-grid">
      ${me.moves.map((slot, i) => {
        const m = getMove(slot.id);
        const eff = m.category === 'Status' ? 1 : effectiveness(m.type, foe.types);
        const effLabel = m.category === 'Status' ? '' : eff === 0 ? 'nul' : eff > 1 ? `×${eff}` : eff < 1 ? `×${eff}` : '';
        const dis = slot.pp <= 0 || slot.disabled > 0;
        return `<button class="move-btn" data-act="mt:move:${i}" ${dis ? 'disabled' : ''}>
          <div class="row between"><span class="mn truncate">${h(m.nameFr)}</span>
            <span class="chip type" style="background:${TYPE_COLOR[m.type]};font-size:9px">${TYPE_FR[m.type]}</span></div>
          <div class="md">${m.power || '—'} · ${m.accuracy === true ? '—' : m.accuracy + '%'} · ${slot.pp}/${slot.maxpp} PP
            ${effLabel ? `<span style="color:${eff > 1 ? 'var(--good)' : 'var(--bad)'}">${effLabel}</span>` : ''}</div>
        </button>`;
      }).join('')}
    </div>`;
}

function partyStrip(forReplacement) {
  const b = M.session.battle;
  const team = b.sides[M.humanSide].team;
  const activeIndex = b.sides[M.humanSide].activeIndex;
  return `<div class="party-strip">
    ${team.map((m, i) => {
      const pct = Math.max(0, (m.hp / m.maxhp) * 100);
      const tone = pct > 50 ? '' : pct > 20 ? 'mid' : 'low';
      const disabled = m.fainted || (!forReplacement && i === activeIndex);
      return `<button class="party-chip ${m.fainted ? 'out' : ''} ${i === activeIndex ? 'active' : ''}"
        data-act="mt:switch:${i}" ${disabled ? 'disabled' : ''}>
        <img class="sprite sm" style="width:100%;height:34px" src="${sprite(m.num)}" alt="">
        <div class="hpbar"><i class="${tone}" style="width:${pct}%"></i></div>
      </button>`;
    }).join('')}
  </div>`;
}

// ---------------------------------------------------------------------------
// Finish
// ---------------------------------------------------------------------------

function finish() {
  const s = app.state;
  const report = M.session.report();
  // The engine's report is oriented [home, away]; the player's own view may
  // be the away side, so build a player-first copy for the aftermath.
  const mine = M.humanSide === 0
    ? report
    : { ...report, sides: [report.sides[1], report.sides[0]], winner: report.winner === null ? null : 1 - report.winner };

  const events = applyPlayerMatchResult(s, {
    report: mine,
    opponent: M.opponent,
    isHome: M.isHome,
    competition: M.pending.competition,
    round: M.pending.round,
  });
  commitPlayerFixture(s, M.pending, report, events);
  persist();
  M.result = { report: mine, events };
}

action('mt', (arg) => {
  const [cmd, value] = arg.split(':');
  const b = M.session?.battle;
  if (cmd === 'auto') {
    M.auto = !M.auto;
    // Store it where the tactics screen reads it, so the choice sticks.
    playerArena(app.state).tactics.autoPlay = M.auto;
    paint();
    if (M.auto && M.phase === 'choose') runTurn();
    return;
  }
  if (cmd === 'speed') {
    const keys = Object.keys(SPEEDS);
    M.speed = keys[(keys.indexOf(M.speed) + 1) % keys.length];
    app.state.settings.speed = M.speed;
    paint();
    return;
  }
  if (cmd === 'move') { if (M.phase === 'choose') runTurn({ type: 'move', index: Number(value) }); return; }
  if (cmd === 'switch') {
    if (M.phase === 'replace') {
      enqueue(M.session.chooseReplacement(Number(value)));
      M.phase = 'playing';
      pump();
    } else if (M.phase === 'choose') {
      runTurn({ type: 'switch', index: Number(value) });
    }
    return;
  }
  if (cmd === 'forced') { if (M.phase === 'choose') runTurn(); return; }
  if (cmd === 'finish') { showReport(); return; }
  if (cmd === 'leave') {
    closeSheet();
    app.mode = 'game';
    app.route = 'home';
    refresh();
  }
});

function showReport() {
  const s = app.state;
  const r = M.result?.report;
  if (!r) { app.mode = 'game'; refresh(); return; }
  const mine = r.sides[0], foe = r.sides[1];
  const won = r.winner === 0, drew = r.winner === null;
  const ranked = mine.team.filter((t) => t.turnsPlayed > 0).sort((a, b) => b.rating - a.rating);

  sheet(`
    <h3 class="${won ? 'good' : drew ? '' : 'bad'}">${won ? 'Victoire' : drew ? 'Match nul' : 'Défaite'} ${mine.remaining}–${foe.remaining}</h3>
    <p class="muted small">contre ${h(M.opponent.name)} · ${r.turns} tours</p>

    <div class="card tight">
      <h2>Notes du match</h2>
      ${ranked.map((t, i) => `<div class="kv">
        <span class="k">${i === 0 ? '⭐ ' : ''}${h(t.name)}<br>
          <span class="tiny dim">${t.kos} K.O. · ${t.damageDealt} dégâts · ${t.turnsPlayed} tours${t.fainted ? ' · mis K.O.' : ''}</span></span>
        <span class="v"><span class="rate ${ratingClass(t.rating)}">${t.rating.toFixed(1)}</span></span>
      </div>`).join('')}
    </div>

    ${M.result.events.length ? `<div class="card tight">
      <h2>Conséquences</h2>
      ${M.result.events.map((e) => `<div class="tiny" style="padding:3px 0">${h(e)}</div>`).join('')}
    </div>` : ''}

    <button class="btn primary block" style="margin-top:10px" data-act="mt:leave">Retour au bureau</button>`);
}
