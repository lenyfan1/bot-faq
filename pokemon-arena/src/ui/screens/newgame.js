import { h, toast } from '../dom.js';
import { action } from '../actions.js';
import { startNewGame, continueGame, app, render } from '../app.js';
import { hasSave, loadGame, deleteSave, DIFFICULTIES } from '../../game/state.js';
import { PLAYABLE_TYPES, speciesForType } from '../../game/world.js';
import { TYPE_FR, TYPE_COLOR } from '../../core/types.js';
import { sprite } from '../../core/dex.js';

const draft = {
  managerName: '',
  arenaName: '',
  type: 'Electric',
  difficulty: 'normal',
  step: 'title',
};

export function view() {
  if (draft.step === 'title') return titleView();
  return createView();
}

function titleView() {
  const save = hasSave() ? loadGame() : null;
  return `
  <main style="padding-top:calc(env(safe-area-inset-top,0px) + 8vh)">
    <div class="center" style="margin-bottom:26px">
      <div style="font-size:11px;letter-spacing:.28em;color:var(--fg-3);font-weight:800">SIMULATION DE GESTION</div>
      <h1 style="font-size:33px;margin:8px 0 4px;letter-spacing:-.02em;line-height:1.1">Kanto<br>Arena Manager</h1>
      <p class="muted small" style="max-width:30ch;margin:10px auto 0">
        Dirige une arène. Recrute, entraîne, blesse-toi, négocie.
        Moteur de combat Génération&nbsp;1 — stats, types et sprites d'origine.
      </p>
    </div>

    <div class="row center" style="justify-content:center;gap:2px;margin-bottom:26px">
      ${[6, 9, 25, 65, 94, 143].map((n) => `<img class="sprite sm" src="${sprite(n)}" alt="">`).join('')}
    </div>

    ${save ? `
      <button class="btn primary block" data-act="ng:continue">
        ▶︎ Reprendre — saison ${save.season}, ${h(save.manager.name)}
      </button>
      <div style="height:10px"></div>` : ''}
    <button class="btn ${save ? '' : 'primary'} block" data-act="ng:start">✦ Nouvelle carrière</button>
    ${save ? `<div style="height:10px"></div>
      <button class="btn ghost block danger" data-act="ng:erase">Effacer la sauvegarde</button>` : ''}

    <p class="dim tiny center" style="margin-top:28px;line-height:1.6">
      Ajoute le jeu à ton écran d'accueil (Partager ▸ Sur l'écran d'accueil)<br>
      pour y jouer en plein écran, hors connexion.
    </p>
  </main>`;
}

function createView() {
  const roster = previewRoster(draft.type);
  return `
  <header class="topbar"><button class="icon-btn" data-act="ng:back">‹</button>
    <div class="grow"><h1>Nouvelle carrière</h1><span class="sub">Quatre choix, puis c'est parti</span></div></header>
  <main>
    <label class="field-label">Nom du manager</label>
    <input type="text" id="ng-manager" placeholder="Ton nom" maxlength="22" value="${h(draft.managerName)}">

    <label class="field-label">Nom de l'arène</label>
    <input type="text" id="ng-arena" placeholder="Arène de…" maxlength="28" value="${h(draft.arenaName)}">

    <label class="field-label">Spécialité de l'arène</label>
    <p class="dim tiny" style="margin:-2px 0 8px">
      Elle détermine ton effectif de départ, ton recrutement et tes faiblesses. Choisis-la comme une identité de jeu.
    </p>
    <div class="row wrap" style="gap:6px">
      ${PLAYABLE_TYPES.map((t) => `
        <button class="chip type ${draft.type === t ? 'on' : ''}"
          style="${draft.type === t ? '' : `background:${TYPE_COLOR[t]}`};min-height:32px;padding:0 11px"
          data-act="ng:type:${t}">${TYPE_FR[t]}</button>`).join('')}
    </div>

    <div class="card" style="margin-top:14px">
      <h2>Aperçu de l'effectif ${TYPE_FR[draft.type]}</h2>
      <div class="row wrap" style="gap:4px">
        ${roster.map((s) => `<div class="center" style="width:56px">
          <img class="sprite sm" src="${sprite(s.num)}" alt="">
          <div class="tiny dim truncate">${h(s.nameFr)}</div></div>`).join('')}
      </div>
    </div>

    <label class="field-label">Difficulté</label>
    <div class="seg">
      ${Object.entries(DIFFICULTIES).map(([k, d]) => `
        <button class="${draft.difficulty === k ? 'on' : ''}" data-act="ng:diff:${k}">${d.label}</button>`).join('')}
    </div>
    <p class="dim tiny" style="margin-top:6px">
      ${difficultyBlurb(draft.difficulty)}
    </p>

    <div style="height:18px"></div>
    <button class="btn primary block" data-act="ng:create">Prendre mes fonctions</button>
    <div style="height:22px"></div>
  </main>`;
}

function difficultyBlurb(k) {
  return {
    facile: 'Adversaires plus approximatifs, budget confortable, conseil patient.',
    normal: 'Équilibre de référence : adversaires compétents, budget serré.',
    difficile: 'Adversaires très forts, budget réduit de 35 %, conseil impitoyable.',
  }[k];
}

function previewRoster(type) {
  return speciesForType(type, { prestige: 34, allowRestricted: type === 'Dragon' }).slice(0, 6);
}

// ---------------------------------------------------------------------------

action('ng', (arg) => {
  const [cmd, value] = arg.split(':');
  if (cmd === 'start') { draft.step = 'create'; render(); return; }
  if (cmd === 'back') { draft.step = 'title'; render(); return; }
  if (cmd === 'continue') { continueGame(); return; }
  if (cmd === 'erase') {
    deleteSave(); app.hasSave = false; toast('Sauvegarde effacée'); render(); return;
  }
  if (cmd === 'type') { captureInputs(); draft.type = value; render(); return; }
  if (cmd === 'diff') { captureInputs(); draft.difficulty = value; render(); return; }
  if (cmd === 'create') {
    captureInputs();
    const managerName = draft.managerName.trim() || 'Manager';
    const arenaName = draft.arenaName.trim() || `Arène ${TYPE_FR[draft.type]}`;
    startNewGame({
      managerName, arenaName, type: draft.type,
      difficulty: draft.difficulty,
      seed: `${managerName}-${Date.now()}`,
    });
  }
});

function captureInputs() {
  const m = document.getElementById('ng-manager');
  const a = document.getElementById('ng-arena');
  if (m) draft.managerName = m.value;
  if (a) draft.arenaName = a.value;
}
