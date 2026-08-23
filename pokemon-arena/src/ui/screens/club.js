import { h, sheet, closeSheet, toast, bar, confirmSheet } from '../dom.js';
import { action } from '../actions.js';
import { app, refresh, persist } from '../app.js';
import { playerArena, weeklyWageBill, pokemonByUid } from '../../game/state.js';
import { STAFF_ROLES, staffBonus } from '../../game/world.js';
import { FACILITIES, facilityUpgradeCost, facilityUpkeep, STONES, MEDICINE, MACHINES } from '../../data/items.js';
import { money, moneyShort, dayLabel } from '../format.js';
import { displayName, evolutionAvailable, evolve, restorePP, maxPP } from '../../core/pokemon.js';
import { species, sprite, move as getMove } from '../../core/dex.js';
import { TYPE_FR } from '../../core/types.js';

const ui = { tab: 'staff' };

export function header(s) {
  const a = playerArena(s);
  return { title: 'Le club', sub: `Prestige ${Math.round(a.prestige)} · ${a.staff.length} membres du staff` };
}

export function view(s) {
  const tabs = { staff: 'Staff', facilities: 'Installations', finances: 'Finances', shop: 'Boutique' };
  return `
    <div class="seg" style="margin-bottom:10px">
      ${Object.entries(tabs).map(([k, v]) => `<button class="${ui.tab === k ? 'on' : ''}" data-act="cl:tab:${k}">${v}</button>`).join('')}
    </div>
    ${ui.tab === 'staff' ? staffView(s) : ''}
    ${ui.tab === 'facilities' ? facilitiesView(s) : ''}
    ${ui.tab === 'finances' ? financesView(s) : ''}
    ${ui.tab === 'shop' ? shopView(s) : ''}`;
}

function staffView(s) {
  const arena = playerArena(s);
  return `
    <div class="card tight">
      <h2>Encadrement en place</h2>
      ${arena.staff.length ? arena.staff.map((m) => `
        <div class="kv">
          <span class="k"><b style="color:var(--fg)">${h(m.name)}</b><br><span class="tiny">${h(STAFF_ROLES[m.roleId].name)}</span></span>
          <span class="v right">${m.quality}/100<br><span class="tiny dim">${money(m.wage)}/sem.</span>
            <button class="btn sm ghost" style="margin-top:4px" data-act="cl:fire:${m.id}">Licencier</button></span>
        </div>`).join('') : '<div class="tiny dim">Aucun membre. Les entraîneurs accélèrent nettement la progression.</div>'}
    </div>

    <div class="card tight">
      <h2>Effet actuel</h2>
      ${Object.entries(STAFF_ROLES).map(([k, r]) => {
        const b = staffBonus(arena.staff, k);
        return b > 0 ? `<div class="stat-line"><span class="lbl" style="width:auto;font-size:9.5px">${h(r.name.slice(0, 12))}</span>
          <div>${bar(b * 100)}</div><span class="mono right tiny">+${Math.round(b * 100)}%</span></div>` : '';
      }).join('') || '<div class="tiny dim">Aucun bonus.</div>'}
    </div>

    <h3 class="section-title">Candidatures</h3>
    ${s.market.staffCandidates.map((c) => `
      <div class="card tight">
        <div class="row between">
          <div class="grow">
            <div style="font-weight:650">${h(c.name)}</div>
            <div class="tiny dim">${h(STAFF_ROLES[c.roleId].name)} · ${h(STAFF_ROLES[c.roleId].desc)}</div>
            <div style="margin-top:5px">${bar(c.quality)}</div>
          </div>
          <div class="right" style="margin-left:10px">
            <div class="mono" style="font-weight:800">${c.quality}</div>
            <div class="tiny dim">${moneyShort(c.wage)} ₽</div>
            <button class="btn sm primary" style="margin-top:4px" data-act="cl:hire:${c.id}">Recruter</button>
          </div>
        </div>
      </div>`).join('') || '<div class="empty">Aucune candidature cette semaine.</div>'}`;
}

function facilitiesView(s) {
  const arena = playerArena(s);
  return `
    <p class="tiny dim" style="margin:0 2px 10px">
      Les installations agissent chaque jour, pas seulement le jour du match : gains d'entraînement,
      vitesse de guérison, portée du scouting, recettes de billetterie.
    </p>
    ${Object.entries(FACILITIES).map(([k, f]) => {
      const lvl = arena.facilities[k];
      const cost = facilityUpgradeCost(lvl + 1);
      const maxed = lvl >= 5;
      return `<div class="card tight">
        <div class="row between">
          <div class="grow">
            <div style="font-weight:650">${f.icon} ${h(f.name)}</div>
            <div class="tiny dim">${h(f.desc)}</div>
            <div class="row" style="gap:3px;margin-top:6px">
              ${[1, 2, 3, 4, 5].map((i) => `<span style="width:22px;height:6px;border-radius:3px;background:${i <= lvl ? 'var(--accent)' : 'var(--bg-4)'}"></span>`).join('')}
            </div>
            <div class="tiny dim" style="margin-top:4px">Entretien ${money(facilityUpkeep(lvl))}/sem.</div>
          </div>
          <div class="right" style="margin-left:10px">
            ${maxed ? '<span class="chip">MAX</span>'
              : `<button class="btn sm ${s.finances.balance >= cost ? 'primary' : ''}" data-act="cl:upgrade:${k}">${moneyShort(cost)} ₽</button>`}
          </div>
        </div>
      </div>`;
    }).join('')}`;
}

function financesView(s) {
  const arena = playerArena(s);
  const wages = weeklyWageBill(s);
  const upkeep = Object.values(arena.facilities).reduce((sum, l) => sum + facilityUpkeep(l), 0);
  const net = s.finances.sponsorWeekly - wages - upkeep;
  return `
    <div class="card tight">
      <div class="kv"><span class="k">Solde de l'arène</span><span class="v ${s.finances.balance < 0 ? 'bad' : ''}">${money(s.finances.balance)}</span></div>
      <div class="kv"><span class="k">Budget de transfert</span><span class="v">${money(s.finances.transferBudget)}</span></div>
      <div class="kv"><span class="k">Sponsoring</span><span class="v good">+${money(s.finances.sponsorWeekly)}/sem.</span></div>
      <div class="kv"><span class="k">Salaires</span><span class="v bad">−${money(wages)}/sem.</span></div>
      <div class="kv"><span class="k">Entretien</span><span class="v bad">−${money(upkeep)}/sem.</span></div>
      <div class="kv"><span class="k"><b style="color:var(--fg)">Résultat hebdomadaire</b></span>
        <span class="v ${net < 0 ? 'bad' : 'good'}"><b>${net >= 0 ? '+' : ''}${money(net)}</b></span></div>
    </div>
    <div class="btn-row">
      <button class="btn sm" data-act="cl:convert:100000">Transfert → solde (100 k)</button>
      <button class="btn sm" data-act="cl:invest:100000">Solde → transfert (100 k)</button>
    </div>
    <h3 class="section-title">Derniers mouvements</h3>
    <div class="card tight">
      ${s.finances.ledger.length ? s.finances.ledger.slice(0, 18).map((l) => `
        <div class="kv"><span class="k">${h(l.label)}<br><span class="tiny dim">${dayLabel(l.day)}</span></span>
        <span class="v ${l.net < 0 ? 'bad' : 'good'}">${l.net >= 0 ? '+' : ''}${money(l.net)}</span></div>`).join('')
        : '<div class="tiny dim">Aucun mouvement.</div>'}
    </div>`;
}

function shopView(s) {
  const arena = playerArena(s);
  const stones = s.inventory.stones || {};
  const meds = s.inventory.medicine || {};
  const machines = s.inventory.machines || {};
  const owned = Object.entries(machines).filter(([, n]) => n > 0);
  return `
    <div class="card tight">
      <h2>Pierres d'évolution</h2>
      <p class="tiny dim">Quatre lignées de la Génération 1 n'évoluent qu'avec une pierre.</p>
      ${Object.entries(STONES).map(([k, st]) => `
        <div class="kv">
          <span class="k">${st.icon} ${h(st.name)} ${stones[k] ? `<span class="chip">×${stones[k]}</span>` : ''}</span>
          <span class="v">
            ${stones[k] ? `<button class="btn sm primary" data-act="cl:usestone:${k}">Utiliser</button>` : ''}
            <button class="btn sm" data-act="cl:buystone:${k}">${moneyShort(st.price)} ₽</button>
          </span>
        </div>`).join('')}
    </div>

    <div class="card tight">
      <h2>Soins</h2>
      ${Object.entries(MEDICINE).map(([k, m]) => `
        <div class="kv">
          <span class="k">${h(m.name)} ${meds[k] ? `<span class="chip">×${meds[k]}</span>` : ''}<br><span class="tiny dim">${h(m.desc)}</span></span>
          <span class="v">
            ${meds[k] ? `<button class="btn sm primary" data-act="cl:usemed:${k}">Utiliser</button>` : ''}
            <button class="btn sm" data-act="cl:buymed:${k}">${moneyShort(m.price)} ₽</button>
          </span>
        </div>`).join('')}
    </div>

    <div class="card tight">
      <h2>Machines possédées</h2>
      ${owned.length ? owned.map(([code, n]) => {
        const mv = MACHINES.find((m) => m.code === code);
        const m = getMove(mv.moveId);
        return `<div class="kv"><span class="k">${code.toUpperCase()} — ${h(m.nameFr)}</span>
          <span class="v tiny dim">${TYPE_FR[m.type]} · ×${n}</span></div>`;
      }).join('') : '<div class="tiny dim">Aucune. Les CT s\'achètent depuis la fiche d\'un Pokémon, onglet Capacités.</div>'}
    </div>`;
}

// ---------------------------------------------------------------------------

action('cl', async (arg) => {
  const s = app.state;
  const arena = playerArena(s);
  const [cmd, value] = arg.split(':');

  if (cmd === 'tab') { ui.tab = value; refresh(); return; }

  if (cmd === 'hire') {
    const c = s.market.staffCandidates.find((x) => x.id === value);
    if (!c) return;
    if (arena.staff.length >= 6) { toast('Six membres du staff maximum'); return; }
    arena.staff.push(c);
    s.market.staffCandidates = s.market.staffCandidates.filter((x) => x.id !== value);
    toast(`${c.name} rejoint le staff`);
  }
  if (cmd === 'fire') {
    const m = arena.staff.find((x) => x.id === value);
    if (!m) return;
    if (!await confirmSheet({ title: `Licencier ${m.name} ?`, body: 'Aucune indemnité en Kanto.', confirm: 'Licencier', danger: true })) return;
    arena.staff = arena.staff.filter((x) => x.id !== value);
    toast('Contrat rompu');
  }
  if (cmd === 'upgrade') {
    const lvl = arena.facilities[value];
    const cost = facilityUpgradeCost(lvl + 1);
    if (lvl >= 5) return;
    if (s.finances.balance < cost) { toast('Solde insuffisant'); return; }
    s.finances.balance -= cost;
    arena.facilities[value] = lvl + 1;
    s.finances.ledger.unshift({ day: s.day, label: `Travaux — ${FACILITIES[value].name}`, net: -cost });
    toast(`${FACILITIES[value].name} niveau ${lvl + 1}`);
  }
  if (cmd === 'convert') {
    const amount = Number(value);
    if (s.finances.transferBudget < amount) { toast('Budget de transfert insuffisant'); return; }
    s.finances.transferBudget -= amount; s.finances.balance += amount;
    toast('Transféré vers le solde courant');
  }
  if (cmd === 'invest') {
    const amount = Number(value);
    if (s.finances.balance < amount) { toast('Solde insuffisant'); return; }
    s.finances.balance -= amount; s.finances.transferBudget += amount;
    toast('Budget de transfert renforcé');
  }
  if (cmd === 'buystone') {
    const st = STONES[value];
    if (s.finances.balance < st.price) { toast('Solde insuffisant'); return; }
    s.finances.balance -= st.price;
    s.inventory.stones[value] = (s.inventory.stones[value] || 0) + 1;
    toast(`${st.name} achetée`);
  }
  if (cmd === 'buymed') {
    const m = MEDICINE[value];
    if (s.finances.balance < m.price) { toast('Solde insuffisant'); return; }
    s.finances.balance -= m.price;
    s.inventory.medicine[value] = (s.inventory.medicine[value] || 0) + 1;
    toast(`${m.name} acheté`);
  }
  if (cmd === 'usestone') { openStoneTargets(s, value); return; }
  if (cmd === 'usemed') { openMedicineTargets(s, value); return; }

  persist();
  refresh();
});

function openStoneTargets(s, stoneId) {
  const arena = playerArena(s);
  const eligible = arena.roster.filter((p) => {
    const evo = evolutionAvailable(p, { hasItem: (item) => item === stoneId });
    return evo && evo.via === 'item';
  });
  sheet(`<h3>${h(STONES[stoneId].name)}</h3>
    ${eligible.length ? eligible.map((p) => {
      const evo = evolutionAvailable(p, { hasItem: (item) => item === stoneId });
      const to = species(evo.to);
      return `<button class="mon" data-act="stone:${stoneId}:${p.uid}" style="width:100%">
        <img class="sprite sm" src="${sprite(species(p.speciesId).num)}" alt="">
        <div class="grow"><div class="name">${h(displayName(p))}</div>
          <div class="meta">→ ${h(to.nameFr)}</div></div>
        <span class="accent">→</span>
      </button>`;
    }).join('') : '<div class="empty">Aucun Pokémon de l’effectif ne réagit à cette pierre.</div>'}
    <button class="btn ghost block" data-act="close-sheet">Fermer</button>`);
}

action('stone', (arg) => {
  const s = app.state;
  const [stoneId, uid] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  const evo = evolutionAvailable(p, { hasItem: (item) => item === stoneId });
  if (!evo) { toast('Impossible'); return; }
  s.inventory.stones[stoneId]--;
  const r = evolve(p, evo.to, s.day);
  persist(); closeSheet(); refresh();
  toast(`${r.from} évolue en ${r.to} !`);
});

function openMedicineTargets(s, medId) {
  const arena = playerArena(s);
  const m = MEDICINE[medId];
  sheet(`<h3>${h(m.name)}</h3>
    <p class="tiny dim">${h(m.desc)}</p>
    ${arena.roster.map((p) => `<button class="mon" data-act="med:${medId}:${p.uid}" style="width:100%">
      <img class="sprite sm" src="${sprite(species(p.speciesId).num)}" alt="">
      <div class="grow"><div class="name">${h(displayName(p))}</div>
        <div class="meta">Forme ${Math.round(p.condition)} · ${p.injury ? `${p.injury.label} (${p.injury.daysLeft}j)` : 'apte'}</div></div>
    </button>`).join('')}
    <button class="btn ghost block" data-act="close-sheet">Fermer</button>`);
}

action('med', (arg) => {
  const s = app.state;
  const [medId, uid] = arg.split(':');
  const m = MEDICINE[medId];
  const p = pokemonByUid(s, Number(uid));
  if (!p || !(s.inventory.medicine[medId] > 0)) { toast('Stock épuisé'); return; }
  if (m.ppUp) { openPPTarget(s, medId, p); return; }
  s.inventory.medicine[medId]--;
  if (m.condition) p.condition = Math.min(100, p.condition + m.condition);
  if (m.fatigue) p.fatigue = Math.max(0, p.fatigue + m.fatigue);
  if (m.cure) p.status = null;
  if (m.injuryDays && p.injury) {
    p.injury.progress = (p.injury.progress || 0) + m.injuryDays;
    p.injury.daysLeft = Math.max(1, Math.ceil(p.injury.daysTotal - p.injury.progress));
    if (p.injury.progress >= p.injury.daysTotal) p.injury = null;
  }
  persist(); closeSheet(); refresh();
  toast(`${m.name} appliqué à ${displayName(p)}`);
});

function openPPTarget(s, medId, p) {
  sheet(`<h3>PP Plus — ${h(displayName(p))}</h3>
    ${p.moves.map((slot, i) => {
      const mv = getMove(slot.id);
      return `<button class="mon" data-act="ppup:${medId}:${p.uid}:${i}" style="width:100%">
        <div class="grow"><div class="name">${h(mv.nameFr)}</div>
          <div class="meta">${slot.pp}/${maxPP(slot.id, slot.ppUp)} PP · ${slot.ppUp}/3 améliorations</div></div>
      </button>`;
    }).join('')}
    <button class="btn ghost block" data-act="close-sheet">Fermer</button>`);
}

action('ppup', (arg) => {
  const s = app.state;
  const [medId, uid, slot] = arg.split(':');
  const p = pokemonByUid(s, Number(uid));
  const sl = p.moves[Number(slot)];
  if (sl.ppUp >= 3) { toast('Déjà au maximum'); return; }
  s.inventory.medicine[medId]--;
  sl.ppUp++;
  restorePP(p);
  persist(); closeSheet(); refresh();
  toast(`${getMove(sl.id).nameFr} : PP augmentés`);
});
