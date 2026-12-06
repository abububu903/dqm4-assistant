// 把 details.js（2.5MB 全量详情）拆成单怪物分片 + 轻量反向索引
// 用法：node split_details.js
// 产物：
//   data/details/{slug}.js   每怪物一个文件，设 window.DETAIL = {...}
//   data/detail-index.js      地点/掉落反向索引（关联弹窗用）
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DATA = path.join(__dirname, 'data');
const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(DATA, 'details.js'), 'utf8'), ctx, { timeout: 20000 });
const D = ctx.window.DETAILS;
const names = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(DATA, 'monsters.js'), 'utf8'), names, { timeout: 20000 });
const M = names.window.MONSTERS;

// 1) 单怪物分片
const dir = path.join(DATA, 'details');
if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
let total = 0;
for (const [slug, d] of Object.entries(D)) {
  const js = `window.DETAIL=${JSON.stringify(d)};`;
  fs.writeFileSync(path.join(dir, `${slug}.js`), js);
  total += Buffer.byteLength(js);
}
console.log(`分片：${Object.keys(D).length} 个，总计 ${(total / 1024 / 1024).toFixed(2)} MB`);

// 2) 反向索引：地点→怪物、掉落→怪物（与原 app.js buildDetailIndexes 逻辑一致）
const tdZh = { 1: '白天', 2: '夜晚' };
const envZh = { 1: '普通', 2: '降雨', 3: '隐藏（草丛）' };
function dropList(d) {
  if (!d.it || typeof d.it !== 'string') return [];
  return d.it.split(',').map(x => x.split('|'))
    .filter(a => a[0] && a[0] !== 'undefined')
    .map(a => ({ id: a[0], rarity: a[1] === 'Rare' ? '稀有' : a[1] === 'Normal' ? '通常' : (a[1] || ''), rate: a[2] ? Number(a[2]).toFixed(1) + '%' : '' }));
}
const locIndex = {}, itemIndex = {};
for (const m of M) {
  const d = D[m.i] || {};
  for (const x of (d.l || [])) {
    (locIndex[x.l] || (locIndex[x.l] = [])).push({ id: m.id, cond: [tdZh[x.td], envZh[x.e]].filter(Boolean).join(' / ') });
  }
  for (const drop of dropList(d)) {
    (itemIndex[drop.id] || (itemIndex[drop.id] = [])).push({ id: m.id, rarity: drop.rarity, rate: drop.rate });
  }
}
const idxJs = `window.DETAIL_INDEX={loc:${JSON.stringify(locIndex)},item:${JSON.stringify(itemIndex)}};`;
fs.writeFileSync(path.join(DATA, 'detail-index.js'), idxJs);
console.log(`反向索引：${(Buffer.byteLength(idxJs) / 1024).toFixed(0)} KB，地点 ${Object.keys(locIndex).length} 个，道具 ${Object.keys(itemIndex).length} 个`);
