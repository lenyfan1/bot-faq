import fs from 'fs';
import esbuild from 'esbuild';
const RAW='/tmp/pkraw';

function loadTs(file){
  let src;
  try { src = fs.readFileSync(`${RAW}/${file}`,'utf8'); } catch { return {}; }
  if (src.trim().length < 40) return {};
  const js = esbuild.transformSync(src, { loader:'ts', format:'cjs', target:'esnext' }).code;
  const mod = { exports:{} };
  try { new Function('module','exports','require', js)(mod, mod.exports, ()=>({})); }
  catch(e){ console.error('EXEC FAIL', file, e.message); return {}; }
  const key = Object.keys(mod.exports).find(k=>k!=='__esModule');
  return mod.exports[key] || {};
}

function chain(kind, current){
  const out = JSON.parse(JSON.stringify(current));
  for (const g of [8,7,6,5,4,3,2,1]){
    const mod = loadTs(`mod${g}_${kind}.ts`);
    for (const [id, patch] of Object.entries(mod)){
      if (patch && patch.inherit && out[id]) out[id] = { ...out[id], ...patch };
      else out[id] = { ...(out[id]||{}), ...patch };
      delete out[id].inherit;
    }
  }
  return out;
}

const curDex   = JSON.parse(fs.readFileSync(`${RAW}/cur_pokedex.json`,'utf8'));
const curMoves = JSON.parse(fs.readFileSync(`${RAW}/cur_moves.json`,'utf8'));

const dex1   = chain('pokedex', curDex);
const moves1 = chain('moves',   curMoves);
const tc1    = loadTs('mod1_typechart.ts');
const ls2    = loadTs('mod2_learnsets.ts');

// ---------------------------------------------------------------- SPECIES
const species = [];
for (const [id, s] of Object.entries(dex1)){
  if (!s.num || s.num < 1 || s.num > 151 || s.forme) continue;
  species.push({
    id, num:s.num, name:s.name, types:s.types,
    base:{ hp:s.baseStats.hp, atk:s.baseStats.atk, def:s.baseStats.def, spc:s.baseStats.spa, spe:s.baseStats.spe },
    heightm:s.heightm, weightkg:s.weightkg, color:s.color,
    prevo:s.prevo||null, evos:s.evos||null, evoType:s.evoType||null,
    evoLevel:s.evoLevel||null, evoItem:s.evoItem||null,
    genderRatio:s.genderRatio||null, gender:s.gender||null,
  });
}
species.sort((a,b)=>a.num-b.num);

// ------------------------------------------------------------------ MOVES
const PHYS = new Set(['Normal','Fighting','Flying','Ground','Rock','Bug','Ghost','Poison']);
const moves = [];
for (const [id, m] of Object.entries(moves1)){
  if (!m.num || m.num < 1 || m.num > 165) continue;
  moves.push({
    id, num:m.num, name:m.name, type:m.type,
    category: m.category==='Status' ? 'Status' : (PHYS.has(m.type)?'Physical':'Special'),
    power:m.basePower??0,
    accuracy: m.accuracy===true ? true : m.accuracy,
    pp:m.pp, priority:m.priority??0, critRatio:m.critRatio??1, target:m.target,
    flags:Object.keys(m.flags||{}),
    multihit:m.multihit??null, ohko:m.ohko??null, drain:m.drain??null, recoil:m.recoil??null,
    boosts:m.boosts??null, status:m.status??null, volatileStatus:m.volatileStatus??null,
    sideCondition:m.sideCondition??null, heal:m.heal??null,
    self: m.self ? { boosts:m.self.boosts??null, volatileStatus:m.self.volatileStatus??null } : null,
    secondary: m.secondary ? { chance:m.secondary.chance, status:m.secondary.status??null,
      boosts:m.secondary.boosts??null, volatileStatus:m.secondary.volatileStatus??null,
      self: m.secondary.self?{boosts:m.secondary.self.boosts??null}:null } : null,
    shortDesc: m.shortDesc||'',
  });
}
moves.sort((a,b)=>a.num-b.num);

// -------------------------------------------------------------- LEARNSETS
const learn = {}; let lvlCount=0;
for (const s of species){
  const L = ls2[s.id]?.learnset || {};
  const byLevel = {}, machine=[], tutor=[];
  for (const [mv, tags] of Object.entries(L)){
    const mnum = moves1[mv]?.num;
    if (!mnum || mnum<1 || mnum>165) continue;
    for (const t of tags){
      if (t[0] !== '1') continue;
      const k = t[1];
      if (k==='L'){ const lv=parseInt(t.slice(2),10)||1; (byLevel[lv] ||= []).push(mv); lvlCount++; }
      else if (k==='M') machine.push(mv);
      else if (k==='T'||k==='S') tutor.push(mv);
    }
  }
  learn[s.id] = { level:byLevel, machine:[...new Set(machine)].sort(), tutor:[...new Set(tutor)].sort() };
}

// ------------------------------------------------------------- TYPE CHART
const TYPES=['Normal','Fighting','Flying','Poison','Ground','Rock','Bug','Ghost','Fire','Water','Grass','Electric','Psychic','Ice','Dragon'];
const chart={}; for(const a of TYPES) chart[a]={};
for (const [defId, entry] of Object.entries(tc1)){
  const d = TYPES.find(t=>t.toLowerCase()===defId); if(!d) continue;
  for (const [a, code] of Object.entries(entry.damageTaken)){
    if(!TYPES.includes(a)) continue;
    chart[a][d] = code===1?2 : code===2?0.5 : code===3?0 : 1;
  }
}

// -------------------------------------------------------------- SANITY
const P=(l,v)=>console.log(String(l).padEnd(34), v);
P('species', species.length);
P('moves', moves.length);
P('level-up entries', lvlCount);
P('mons w/o level moves', species.filter(s=>!Object.keys(learn[s.id].level).length).map(s=>s.name).join(',')||'none');
const g=n=>species.find(s=>s.num===n);
P('Mewtwo base', JSON.stringify(g(150).base));
P('Chansey base', JSON.stringify(g(113).base));
P('Magnemite types (gen1)', g(81).types.join('/'));
P('Clefairy types (gen1)', g(35).types.join('/'));
P('Gengar base', JSON.stringify(g(94).base));
const mv=id=>moves.find(m=>m.id===id);
P('Bite (gen1 type/cat)', mv('bite').type+' '+mv('bite').category+' bp'+mv('bite').power);
P('Gust (gen1 type)', mv('gust').type);
P('Karate Chop (gen1 type)', mv('karatechop').type);
P('Sand Attack (gen1 type)', mv('sandattack').type);
P('Blizzard acc/2ndary', mv('blizzard').accuracy+' / '+JSON.stringify(mv('blizzard').secondary));
P('Hyper Beam', JSON.stringify({p:mv('hyperbeam').power,self:mv('hyperbeam').self}));
P('Amnesia boosts', JSON.stringify(mv('amnesia').boosts));
P('Slash critRatio', mv('slash').critRatio);
P('Wrap', JSON.stringify({p:mv('wrap').power,v:mv('wrap').volatileStatus}));
P('typechart W>F,Gh>Ps,Bu>Po,Ic>Fi', [chart.Water.Fire,chart.Ghost.Psychic,chart.Bug.Poison,chart.Ice.Fire].join(' '));
P('venusaur lvl moves', JSON.stringify(learn.venusaur.level));
P('pikachu TMs', learn.pikachu.machine.length);

fs.mkdirSync('out',{recursive:true});
fs.writeFileSync('out/species.json',   JSON.stringify(species));
fs.writeFileSync('out/moves.json',     JSON.stringify(moves));
fs.writeFileSync('out/learnsets.json', JSON.stringify(learn));
fs.writeFileSync('out/typechart.json', JSON.stringify(chart));
console.log('OK written');
