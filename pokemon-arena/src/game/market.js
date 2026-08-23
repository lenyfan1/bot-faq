/**
 * Transfer market and scouting.
 *
 * Two sources of talent: Pokémon listed by rival arenas (they cost a fee) and
 * free agents found in the wild (no fee, but a signing bonus and a wage). What
 * you *see* depends on scouting: an unscouted target hides its DVs, its
 * potential and part of its movepool, so paying for information is a genuine
 * decision.
 */
import { allSpecies, species, effectiveBST } from '../core/dex.js';
import {
  createPokemon, marketValue, suggestedWage, currentAbility, displayName,
  potentialStars,
} from '../core/pokemon.js';
import { recruitableSpecies, pickCompetitiveMoveset, staffBonus, buildSquad } from './world.js';
import { playerArena, arenaById, pushNews, fmtMoney } from './state.js';

const LISTING_LIFETIME = 28;      // days a listing stays open
const TARGET_LISTINGS = 14;

export function refreshMarket(state, rng, full = false) {
  const m = state.market;
  m.listings ||= [];
  m.scoutAssignments ||= [];
  m.outgoing ||= [];

  if (full) m.listings = [];

  // Expire old listings.
  m.listings = m.listings.filter((l) => l.status === 'available' && state.day - l.listedOn < LISTING_LIFETIME);

  const arena = playerArena(state);
  while (m.listings.length < TARGET_LISTINGS) {
    m.listings.push(rng.chance(0.55)
      ? generateFreeAgent(state, rng)
      : generateRivalListing(state, rng));
  }
  m.lastRefreshDay = state.day;

  // Rival arenas bid on whatever the player has put up for sale.
  for (const out of m.outgoing) {
    if (out.status !== 'listed') continue;
    const p = arena.roster.find((x) => x.uid === out.uid);
    if (!p) { out.status = 'withdrawn'; continue; }
    const value = marketValue(p);
    if (rng.chance(0.35 + Math.max(0, (value - out.price) / Math.max(1, value)) * 0.5)) {
      const buyer = rng.pick(state.arenas.filter((a) => !a.isPlayer && a.prestige >= arena.prestige - 25));
      const bid = Math.round(value * (0.7 + rng.float() * 0.55) / 500) * 500;
      out.bids = out.bids || [];
      out.bids.push({ id: `b${rng.int(1000, 9999)}`, arenaId: buyer.id, amount: bid, day: state.day });
      pushNews(state, 'transfer', `Offre pour ${displayName(p)}`,
        `${buyer.name} propose ${fmtMoney(bid)}.`);
    }
  }
}

function listingBase(state, pokemon, rng) {
  return {
    id: `l${pokemon.uid}`,
    uid: pokemon.uid,
    pokemon,
    listedOn: state.day,
    status: 'available',
    scoutDays: 0,
    interest: rng.int(0, 2),           // rival arenas also chasing this target
  };
}

/** A wild Pokémon: no transfer fee, but it wants a signing bonus. */
export function generateFreeAgent(state, rng) {
  const arena = playerArena(state);
  const tier = Math.min(100, arena.prestige + rng.int(-12, 22));
  const pool = recruitableSpecies({ prestige: tier })
    .filter((s) => effectiveBST(s) <= 300 + tier * 4.2);
  const sp = rng.pick(pool.length ? pool : recruitableSpecies({ prestige: tier }));
  const level = Math.max(5, Math.round(10 + tier * 0.32 + rng.int(-6, 8)));
  const p = createPokemon({
    speciesId: sp.id, level, rng,
    dvQuality: 0.3 + rng.float() * 0.55,
    moves: pickCompetitiveMoveset(sp.id, level, rng, 30 + rng.int(0, 40)),
  });
  p.scouting = 0;
  const l = listingBase(state, p, rng);
  l.kind = 'free';
  l.fee = 0;
  l.signingBonus = Math.round(marketValue(p) * 0.22 / 500) * 500;
  l.wageDemand = Math.round(suggestedWage(p) * (0.9 + rng.float() * 0.4) / 50) * 50;
  l.origin = 'Agent libre';
  return l;
}

/** A Pokémon a rival arena is prepared to sell. */
export function generateRivalListing(state, rng) {
  const arena = playerArena(state);
  const rivals = state.arenas.filter((a) => !a.isPlayer && a.roster.length > 6);
  if (!rivals.length) return generateFreeAgent(state, rng);
  const from = rng.pick(rivals);
  const sellable = from.roster.slice().sort((a, b) => currentAbility(a) - currentAbility(b)).slice(0, 4);
  const src = rng.pick(sellable);
  // Listings are copies: the rival keeps the Pokémon until a deal completes.
  const p = JSON.parse(JSON.stringify(src));
  p.scouting = 0;
  const l = listingBase(state, p, rng);
  l.kind = 'transfer';
  l.fromArenaId = from.id;
  l.origin = from.name;
  l.fee = Math.round(marketValue(p) * (0.9 + rng.float() * 0.7) / 500) * 500;
  l.signingBonus = 0;
  l.wageDemand = Math.round(suggestedWage(p) * (1 + rng.float() * 0.3) / 50) * 50;
  return l;
}

// ---------------------------------------------------------------------------
// Scouting
// ---------------------------------------------------------------------------

export function assignScout(state, listingId) {
  const m = state.market;
  const listing = m.listings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, reason: 'Cible introuvable.' };
  if (m.scoutAssignments.some((a) => a.listingId === listingId)) return { ok: false, reason: 'Déjà sous observation.' };
  const arena = playerArena(state);
  const capacity = 1 + arena.facilities.scouting + arena.staff.filter((s) => s.roleId === 'scout').length;
  if (m.scoutAssignments.length >= capacity) {
    return { ok: false, reason: `Cellule saturée (${capacity} missions max). Améliore le scouting ou recrute un recruteur.` };
  }
  m.scoutAssignments.push({ listingId, startedOn: state.day });
  return { ok: true };
}

export function unassignScout(state, listingId) {
  state.market.scoutAssignments = state.market.scoutAssignments.filter((a) => a.listingId !== listingId);
}

/** Daily scouting progress: knowledge rises, then the report lands. */
export function tickScouting(state, rng, events) {
  const arena = playerArena(state);
  const quality = 0.4 + staffBonus(arena.staff, 'scout') * 0.8 + (arena.facilities.scouting - 1) * 0.14;
  for (const a of [...state.market.scoutAssignments]) {
    const listing = state.market.listings.find((l) => l.id === a.listingId);
    if (!listing) { unassignScout(state, a.listingId); continue; }
    listing.scoutDays++;
    const before = listing.pokemon.scouting;
    listing.pokemon.scouting = Math.min(1, before + 0.11 * quality);
    if (before < 1 && listing.pokemon.scouting >= 1) {
      events.push(`🔭 Rapport complet sur ${displayName(listing.pokemon)}.`);
      pushNews(state, 'scouting', `Rapport : ${displayName(listing.pokemon)}`,
        `Potentiel ${Math.round(listing.pokemon.potential)}/100 · valeur estimée ${fmtMoney(marketValue(listing.pokemon))}.`);
      unassignScout(state, a.listingId);
    }
  }
  // Opponent scouting: the analyst gradually reveals the next opponent's squad.
  const analyst = staffBonus(arena.staff, 'analyst');
  if (analyst > 0) {
    for (const rival of state.arenas) {
      if (rival.isPlayer) continue;
      for (const p of rival.roster) {
        if (p.scouting < 1) p.scouting = Math.min(1, p.scouting + 0.004 * (1 + analyst * 3));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Deals
// ---------------------------------------------------------------------------

/**
 * Evaluate an offer. Rival arenas compare the fee with their own valuation and
 * with how much they need the Pokémon; free agents only care about the bonus
 * and the wage.
 */
export function evaluateOffer(state, listingId, { fee, wage, signingBonus }) {
  const listing = state.market.listings.find((l) => l.id === listingId);
  if (!listing) return { accepted: false, reason: 'Cible introuvable.' };
  const p = listing.pokemon;
  const value = marketValue(p);
  const fairWage = suggestedWage(p);

  const wageOk = wage >= listing.wageDemand * 0.95;
  if (!wageOk) {
    return {
      accepted: false, reason: 'Salaire insuffisant.',
      counter: { fee: listing.fee, wage: listing.wageDemand, signingBonus: listing.signingBonus },
    };
  }

  if (listing.kind === 'free') {
    const bonusOk = signingBonus >= listing.signingBonus * 0.9;
    if (!bonusOk) {
      return {
        accepted: false, reason: 'Prime à la signature trop faible.',
        counter: { fee: 0, wage: listing.wageDemand, signingBonus: listing.signingBonus },
      };
    }
    return { accepted: true };
  }

  const threshold = listing.fee * (0.92 + listing.interest * 0.05);
  if (fee < threshold) {
    return {
      accepted: false, reason: 'Offre refusée par l’arène vendeuse.',
      counter: { fee: Math.round(threshold / 500) * 500, wage: listing.wageDemand, signingBonus: 0 },
    };
  }
  return { accepted: true };
}

/** Complete a transfer the player has agreed. */
export function completeTransfer(state, listingId, terms, rng) {
  const arena = playerArena(state);
  const listing = state.market.listings.find((l) => l.id === listingId);
  if (!listing) return { ok: false, reason: 'Cible introuvable.' };
  const cost = (terms.fee || 0) + (terms.signingBonus || 0);
  if (cost > state.finances.transferBudget) {
    return { ok: false, reason: `Budget transfert insuffisant (${fmtMoney(state.finances.transferBudget)}).` };
  }
  if (arena.roster.length >= 22) return { ok: false, reason: 'Effectif complet (22 Pokémon maximum).' };

  state.finances.transferBudget -= cost;
  const p = listing.pokemon;
  p.scouting = 1;
  p.contract = { wage: terms.wage, weeksLeft: terms.weeks || 78, joinedOn: state.day };
  p.morale = Math.min(100, p.morale + 12);
  p.training = { focus: 'balanced', intensity: 'normale' };
  arena.roster.push(p);

  if (listing.kind === 'transfer') {
    const from = arenaById(state, listing.fromArenaId);
    if (from) {
      const idx = from.roster.findIndex((x) => x.uid === listing.uid);
      if (idx >= 0) from.roster.splice(idx, 1);
      // The seller reinvests, so rival squads do not simply shrink.
      if (rng) {
        from.roster.push(...buildSquad({ type: from.type, prestige: from.prestige, size: 1, rng, day: state.day }));
      }
    }
  }
  state.market.listings = state.market.listings.filter((l) => l.id !== listingId);
  unassignScout(state, listingId);
  pushNews(state, 'transfer', `${displayName(p)} rejoint ${arena.name}`,
    `${listing.kind === 'free' ? 'Agent libre' : `Transfert depuis ${listing.origin}`} · ${fmtMoney(cost)} · ${fmtMoney(terms.wage)}/semaine.`);
  return { ok: true, pokemon: p };
}

// ---------------------------------------------------------------------------
// Selling
// ---------------------------------------------------------------------------

export function listForSale(state, uid, price) {
  const arena = playerArena(state);
  const p = arena.roster.find((x) => x.uid === uid);
  if (!p) return { ok: false, reason: 'Pokémon introuvable.' };
  if (arena.roster.length <= 6) return { ok: false, reason: 'Il faut au moins 6 Pokémon dans l’effectif.' };
  state.market.outgoing ||= [];
  if (state.market.outgoing.some((o) => o.uid === uid && o.status === 'listed')) {
    return { ok: false, reason: 'Déjà sur la liste des transferts.' };
  }
  state.market.outgoing.push({ uid, price, status: 'listed', listedOn: state.day, bids: [] });
  return { ok: true };
}

export function withdrawFromSale(state, uid) {
  state.market.outgoing = (state.market.outgoing || []).filter((o) => o.uid !== uid);
}

export function acceptBid(state, uid, bidId) {
  const arena = playerArena(state);
  const out = (state.market.outgoing || []).find((o) => o.uid === uid && o.status === 'listed');
  if (!out) return { ok: false, reason: 'Aucune vente en cours.' };
  const bid = (out.bids || []).find((b) => b.id === bidId);
  if (!bid) return { ok: false, reason: 'Offre expirée.' };
  const idx = arena.roster.findIndex((x) => x.uid === uid);
  if (idx < 0) return { ok: false, reason: 'Pokémon introuvable.' };
  const [p] = arena.roster.splice(idx, 1);
  const buyer = arenaById(state, bid.arenaId);
  if (buyer) buyer.roster.push(p);
  state.finances.transferBudget += bid.amount;
  out.status = 'sold';
  arena.tactics.leadOrder = arena.tactics.leadOrder.filter((u) => u !== uid);
  pushNews(state, 'transfer', `${displayName(p)} vendu à ${buyer?.name || 'un rival'}`, fmtMoney(bid.amount));
  return { ok: true, amount: bid.amount };
}

export function releasePokemon(state, uid) {
  const arena = playerArena(state);
  if (arena.roster.length <= 6) return { ok: false, reason: 'Il faut au moins 6 Pokémon dans l’effectif.' };
  const idx = arena.roster.findIndex((x) => x.uid === uid);
  if (idx < 0) return { ok: false, reason: 'Pokémon introuvable.' };
  const [p] = arena.roster.splice(idx, 1);
  arena.tactics.leadOrder = arena.tactics.leadOrder.filter((u) => u !== uid);
  pushNews(state, 'transfer', `${displayName(p)} libéré de son contrat`, '');
  return { ok: true };
}

/** What the manager is allowed to see about a target right now. */
export function scoutedView(pokemon) {
  const known = pokemon.scouting >= 1;
  return {
    known,
    dvs: known ? pokemon.dvs : null,
    potential: known ? pokemon.potential : null,
    stars: potentialStars(pokemon),
    moves: known ? pokemon.moves : pokemon.moves.slice(0, Math.max(1, Math.round(pokemon.scouting * 4))),
    traits: known ? pokemon.traits : null,
  };
}
