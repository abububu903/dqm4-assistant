const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = 'https://dev.metalkid.info';
const OUT = path.join(__dirname, 'data');

async function getText(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}
function evalJs(code) {
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { timeout: 5000 });
  const keys = Object.keys(sandbox.window);
  return sandbox.window[keys[0]];
}
async function getJs(url) { return evalJs(await getText(url)); }

async function pool(items, size, fn) {
  let idx = 0; const out = new Array(items.length);
  async function worker() {
    while (idx < items.length) {
      const i = idx++;
      for (let attempt = 0; attempt < 3; attempt++) {
        try { out[i] = await fn(items[i], i); break; }
        catch (e) { if (attempt === 2) throw e; await new Promise(r => setTimeout(r, 600 * (attempt + 1))); }
      }
    }
  }
  await Promise.all(Array.from({ length: size }, worker));
  return out;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const lookupPaths = {
    monsters: '/api/v1/DQM4/Lookup/Monsters?language=ZH-CN',
    families: '/api/v1/DQM4/Lookup/Families?language=ZH-CN',
    ranks: '/api/v1/DQM4/Lookup/Ranks?language=ZH-CN',
    traits: '/api/v1/DQM4/Lookup/Traits?language=ZH-CN',
    skills: '/api/v1/DQM4/Lookup/Skills?language=ZH-CN',
    talents: '/api/v1/DQM4/Lookup/Talents?language=ZH-CN',
    items: '/api/v1/DQM4/Lookup/Items?language=ZH-CN',
    locations: '/api/v1/DQM4/Lookup/Locations?language=ZH-CN',
    timeOfDay: '/api/v1/DQM4/Lookup/TimeOfDay?language=ZH-CN',
    environments: '/api/v1/DQM4/Lookup/Environments?language=ZH-CN',
    combinations: '/api/v1/DQM4/Lookup/Combinations'
  };
  const lookups = {};
  for (const [k, p] of Object.entries(lookupPaths)) {
    lookups[k] = await getJs(BASE + p);
    console.log('lookup', k, lookups[k].length);
  }
  const all = await getJs(BASE + '/api/v1/DQM4/Monsterpedia/Data?language=ZH-CN');
  const monsters = all.filter(x => x.num != null).map(x => ({
    id: x.id, num: x.num, n: x.n, jn: x.jn, fn: x.fn, fi: x.fi, fid: x.fid,
    rn: x.rn, raid: x.raid, i: x.i, tv: x.tv,
    hp: x.hp, mp: x.mp, att: x.att, def: x.def, agi: x.agi, wis: x.wis,
    mhp: x.mhp, mmp: x.mmp, matt: x.matt, mdef: x.mdef, magi: x.magi, mwis: x.mwis,
    tr: x.tr, ta: x.ta, l: x.l, it: x.it, ti: x.ti
  }));
  console.log('real monsters', monsters.length);

  const details = {}; const edgeSet = new Map();
  await pool(monsters, 8, async (m, i) => {
    const d = await getJs(`${BASE}/api/v1/DQM4/Monsterpedia/Details/Data/${m.i}?language=ZH-CN`);
    details[m.i] = {
      id: d.id, tr: d.tr, ta: d.ta, r: d.r || [], l: d.l || [], it: d.it || [],
      ti: (d.ti || []).map(t => ({ id: t.id, n: t.n, d: t.d, i: t.i, pt: t.pt, p: t.p, dti: t.dti })),
      c: (d.c || []).map(c => ({ rid: c.rid, p1: c.p1, p2: c.p2 }))
    };
    for (const e of (d.s || [])) {
      const key = [e.r, e.p1, e.p2, e.p1g1, e.p1g2, e.p2g1, e.p2g2, e.t,
        e.p1cs, e.p2cs, e.p1g1cs, e.p1g2cs, e.p2g1cs, e.p2g2cs, e.mpt].join('|');
      if (!edgeSet.has(key)) edgeSet.set(key, {
        r: e.r, p1: e.p1, p2: e.p2, p1g1: e.p1g1, p1g2: e.p1g2, p2g1: e.p2g1, p2g2: e.p2g2,
        t: e.t, cs: [e.p1cs, e.p2cs, e.p1g1cs, e.p1g2cs, e.p2g1cs, e.p2g2cs].some(Boolean) ? 1 : 0,
        mpt: e.mpt || 0
      });
    }
    if ((i + 1) % 100 === 0) console.log('details', i + 1, 'edges', edgeSet.size);
  });

  const write = (name, obj) => fs.writeFileSync(path.join(OUT, name), 'window.' + name.replace('.js','').toUpperCase() + '=' + JSON.stringify(obj) + ';\n');
  write('monsters.js', monsters);
  write('lookups.js', lookups);
  write('details.js', details);
  write('tree.js', Array.from(edgeSet.values()));
  const sizes = fs.readdirSync(OUT).map(f => `${f} ${(fs.statSync(path.join(OUT,f)).size/1024/1024).toFixed(2)}MB`);
  console.log(sizes.join('\n'));
  console.log('DONE');
})().catch(e => { console.error(e); process.exit(1); });
