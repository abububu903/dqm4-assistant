(function () {
  'use strict';
  const M = window.MONSTERS || [];
  const L = window.LOOKUPS || {};
  const D = {}; // 单怪物分片按需填充：D[slug] = 详情
  let EDGES = window.TREE || [];

  const $ = s => document.querySelector(s);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const mapById = arr => Object.fromEntries((arr || []).map(x => [String(x.id), x]));
  const look = {
    monsters: mapById(L.monsters), families: mapById(L.families), ranks: mapById(L.ranks),
    traits: mapById(L.traits), skills: mapById(L.skills), talents: mapById(L.talents),
    items: mapById(L.items), locations: mapById(L.locations), timeOfDay: mapById(L.timeOfDay),
    environments: mapById(L.environments)
  };
  const monsterById = Object.fromEntries(M.map(m => [m.id, m]));
  const monsterBySlug = Object.fromEntries(M.map(m => [m.i, m]));
  const byResult = new Map();
  function buildByResult() {
    byResult.clear();
    for (const e of EDGES) { if (!byResult.has(e.r)) byResult.set(e.r, []); byResult.get(e.r).push(e); }
  }
  const statMax = { hp: 2000, mp: 900, att: 1200, def: 1200, agi: 1200, wis: 1200 };
  const statLabel = { hp: 'HP', mp: 'MP', att: '攻击', def: '防御', agi: '速度', wis: '智力' };
  const resZh = { Fire:'火', Water:'水', Wind:'风', Earth:'地', Explosions:'爆炸', Ice:'冰结', Electricity:'电击',
    Light:'光', Dark:'暗', Debilitation:'弱化', Bedazzlement:'幻惑', Antimagic:'封印', 'MP Absorption':'MP吸收',
    Confusion:'混乱', Sleep:'沉睡', Paralysis:'麻痹', Stun:'休息', Poison:'毒', 'Instant Death':'即死' };
  const resLabel = v => v >= 100 ? '无效' : v >= 75 ? '极强' : v >= 50 ? '大幅减轻' : v >= 25 ? '减轻' : v === 0 ? '普通' : v >= -25 ? '弱点' : '大弱点';
  const resClass = v => v < 0 ? 'neg' : v > 0 ? 'pos' : '';
  const stars = n => n ? '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n)) : '—';
  const tdZh = { 1: '白天', 2: '夜晚' };
  const envZh = { 1: '普通', 2: '降雨', 3: '隐藏（草丛）' };
  function dropList(d) {
    if (!d.it || typeof d.it !== 'string') return [];
    return d.it.split(',').map(x => x.split('|')).filter(a => a[0] && a[0] !== 'undefined').map(a => ({
      id: a[0],
      name: (look.items[a[0]] || {}).n || ('道具#' + a[0]),
      desc: (look.items[a[0]] || {}).d || '',
      rarity: a[1] === 'Rare' ? '稀有' : a[1] === 'Normal' ? '通常' : (a[1] || ''),
      rate: a[2] ? Number(a[2]).toFixed(1) + '%' : ''
    }));
  }

  // 详情数据按单怪物分片（data/details/{slug}.js，平均 4KB），点开谁才加载谁
  const detailCache = new Map(); // slug -> Promise
  let detailLoadToken = 0; // 防止快速切换怪物时旧的延迟加载框覆盖新内容
  const locIndex = new Map(), itemIndex = new Map();
  let indexPromise = null, treePromise = null;
  function loadScript(src) {
    return new Promise(resolve => {
      const s = document.createElement('script');
      s.src = src; s.onload = () => resolve(true); s.onerror = () => resolve(false);
      document.head.appendChild(s);
    });
  }
  function loadDetail(slug) {
    if (!slug) return Promise.resolve();
    if (detailCache.has(slug)) return detailCache.get(slug);
    const p = loadScript(`data/details/${slug}.js`).then(ok => {
      if (ok && window.DETAIL) D[slug] = window.DETAIL;
    });
    detailCache.set(slug, p);
    return p;
  }
  function loadIndex() {
    if (indexPromise) return indexPromise;
    indexPromise = loadScript('data/detail-index.js').then(() => {
      const idx = window.DETAIL_INDEX || {};
      for (const [k, v] of Object.entries(idx.loc || {})) locIndex.set(Number(k), v);      // 地点 id 是数字
      for (const [k, v] of Object.entries(idx.item || {})) itemIndex.set(k, v);            // 道具 id 来自字符串解析，保持字符串
    });
    return indexPromise;
  }
  function loadTreeData() {
    if (treePromise) return treePromise;
    treePromise = loadScript('data/tree.js').then(() => {
      EDGES = window.TREE || [];
      buildByResult();
    });
    return treePromise;
  }

  function nameOfId(id) {
    const x = look.monsters[String(id)];
    if (!x) return id == null ? '？' : '#' + id;
    if (x.num != null) return x.n || ('#' + x.num);
    const fam = look.families[String(x.fid)];
    const rank = look.ranks[String(x.rid)];
    if (fam && rank && rank.n !== 'Any') return `${fam.n}系 ${rank.n}级（任意）`;
    if (fam && rank) return `${fam.n}系（任意）`;
    return x.n || ('#' + id);
  }
  function slugOfId(id) { const x = look.monsters[String(id)]; return x && x.i ? x.i : null; }
  // WebP 体积比 PNG 小约 65%，支持时用 WebP，不支持时回退 PNG
  const WEBP_OK = (() => {
    const c = document.createElement('canvas');
    return !!(c.toDataURL && c.toDataURL('image/webp').indexOf('data:image/webp') === 0);
  })();
  const IMG_EXT = WEBP_OK ? 'webp' : 'png';
  function spriteOfId(id) {
    const s = slugOfId(id);
    return s ? `sprites/${s}-thumb.${IMG_EXT}` : '';
  }
  function isReal(id) { const x = look.monsters[String(id)]; return !!(x && x.num != null); }
  function parentIds(e, slot) {
    const direct = slot === 1 ? e.p1 : e.p2;
    if (direct != null) return [direct];
    return [slot === 1 ? e.p1g1 : e.p2g1, slot === 1 ? e.p1g2 : e.p2g2].filter(x => x != null);
  }
  function parentText(e, slot) { return parentIds(e, slot).map(nameOfId).join(' / ') || '？'; }
  function familyName(fid) { const f = look.families[String(fid)]; return f ? f.n : (fid || ''); }
  function rankName(rid) { const r = look.ranks[String(rid)]; return r ? r.n : (rid || ''); }
  const FAM_COLORS = { 1:'#4aa3e0', 2:'#e2661a', 3:'#4dbb5a', 4:'#d64545', 5:'#8d93a3', 6:'#8e5fc7', 7:'#556070', 8:'#b58a2b' };
  function famColor(fid) { return FAM_COLORS[String(fid)] || '#657AAB'; }

  let selected = null;
  const state = { q: '', family: '', rarity: '', sort: 'rarity', order: 'asc' };

  function filtered() {
    const q = state.q.trim().toLowerCase();
    const list = M.filter(m => {
      if (state.family && String(m.fid) !== state.family) return false;
      if (state.rarity && String(m.raid) !== state.rarity) return false;
      if (!q) return true;
      const hay = [m.n, m.i, String(m.num).padStart(3, '0'), String(m.num), familyName(m.fid), rankName(m.raid)].join(' ').toLowerCase();
      return hay.includes(q);
    });
    const dir = state.order === 'desc' ? -1 : 1; // 正序=低阶→高阶，倒序=高阶→低阶
    const cmp = {
      rarity: (a, b) => dir * (Number(a.raid || 0) - Number(b.raid || 0)) || dir * (a.num - b.num),
      num: (a, b) => dir * (a.num - b.num),
      name: (a, b) => dir * String(a.n).localeCompare(String(b.n), 'zh-CN') || dir * (a.num - b.num)
    }[state.sort];
    return list.sort(cmp);
  }

  // 卡片 DOM 一次创建后复用：筛选/排序/搜索只切换显示与顺序，不销毁 <img>，避免图片重新解码闪烁
  const cardCache = new Map();
  const groupCache = new Map();
  let gridBuilt = false;

  function buildCard(m) {
    const card = el('div', 'card');
    const fam = familyName(m.fid);
    card.innerHTML = `<span class="no">${String(m.num).padStart(3, '0')}</span>
      <span class="fam-badge" style="--fbadge:${famColor(m.fid)}" title="${esc(fam)}系">${esc(fam.charAt(0))}</span>
      <img class="mon-img" src="sprites/${esc(m.i)}-thumb.${IMG_EXT}" alt="" decoding="async">
      <div class="cn" title="${esc(m.n)}">${esc(m.n)}</div>`;
    card.onclick = () => openDetail(m.id);
    return card;
  }

  function renderGrid() {
    const list = filtered();
    const grid = $('#monsterGrid');
    $('#resultCount').textContent = `共 ${list.length} 只怪物`;
    $('#listHint').textContent = state.sort === 'rarity'
      ? `稀有度分组 · ${state.order === 'desc' ? '倒序' : '正序'}`
      : '全部阶级';
    $('#emptyState').hidden = list.length > 0;

    // 首次：一次性创建全部卡片并缓存
    if (!gridBuilt) {
      const frag = document.createDocumentFragment();
      for (const m of M) {
        const card = buildCard(m);
        cardCache.set(m.id, card);
        frag.appendChild(card);
      }
      grid.appendChild(frag);
      gridBuilt = true;
    }

    // 全部先隐藏，再按需显示并重排（appendChild 移动已有节点，不重建）
    for (const card of cardCache.values()) card.hidden = true;
    for (const head of groupCache.values()) head.hidden = true;
    const frag = document.createDocumentFragment();
    const counts = {};
    if (state.sort === 'rarity') list.forEach(m => { const k = String(m.raid); counts[k] = (counts[k] || 0) + 1; });
    let lastRank = null;
    for (const m of list) {
      if (state.sort === 'rarity' && String(m.raid) !== lastRank) {
        lastRank = String(m.raid);
        let head = groupCache.get(lastRank);
        if (!head) {
          head = el('div', 'group-title');
          groupCache.set(lastRank, head);
        }
        head.innerHTML = `<span>${esc(m.rn)} 阶级</span><span class="cnt">${counts[lastRank]} 只</span>`;
        head.hidden = false;
        frag.appendChild(head);
      }
      const card = cardCache.get(m.id);
      card.hidden = false;
      card.classList.toggle('active', selected === m.id);
      frag.appendChild(card);
    }
    grid.appendChild(frag);
  }

  async function openDetail(id) {
    selected = id;
    $('#detailPanel').hidden = false;
    $('#detailPanel').scrollTop = 0;
    renderGrid();
    const m = monsterById[id];

    // 主体数据（头像/名字/编号/系别/阶级/能力值）都在内存 m 里，立即渲染，不让用户盯着空框等网络
    renderDetail(true);
    if (m && !detailCache.has(m.i)) {
      const token = (detailLoadToken = (detailLoadToken || 0) + 1);
      await loadDetail(m.i);
      // 分片到位后补齐地点/掉落/特性/技能/耐性等附加字段；期间切走则跳过，避免覆盖新内容
      if (token === detailLoadToken && selected === id) renderDetail(false);
    }
    loadIndex().catch(() => {}); // 关联弹窗用的反向索引，后台加载
  }

  function parsePipe(s) {
    return String(s || '').split(',').map(x => x.split('|')).filter(a => a[0] && a[0] !== 'undefined');
  }

  function renderDetail(animate = true) {
    if (!selected || !monsterById[selected]) return;
    const panel = $('#detailContent');
    const m = monsterById[selected], d = D[m.i] || {};
    // 二次补齐时复用已有头像节点，避免重建 <img> 造成视觉重载
    const prevImg = animate ? null : panel.querySelector('.hero-portrait img');
    const hero = el('div', 'detail-hero');
    const talentNames = (d.ta || '').split(',').filter(Boolean)
      .map(x => (look.talents[x.split('|')[0]] || {}).n).filter(Boolean);
    hero.innerHTML = `<div class="hero-portrait">
        <img src="sprites/${esc(m.i)}-thumb.${IMG_EXT}" alt="">
      </div>
      <div class="hero-info"><h2>${esc(m.n)}</h2>
      <div class="meta"><span class="tag no">No.${String(m.num).padStart(3,'0')}</span>
      <span class="tag">${esc(familyName(m.fid))}系</span><span class="tag rank">${esc(m.rn)} 阶级</span>
      <span class="tag">体型 ${esc((d.tr||'').includes('|L|') ? 'S / L' : 'S')}</span>
      <span class="tag talent-tag" id="talentTag">天生特技：${esc(talentNames.join(' / ') || '—')}</span></div>
      <p class="desc">${esc(m.tv || '暂无图鉴描述')}</p>
      <div id="heroRelations"></div></div>`;
    // 头像 src 未变时直接复用旧节点，浏览器不会重新解码/闪烁
    const newImg = hero.querySelector('.hero-portrait img');
    if (prevImg && newImg && prevImg.getAttribute('src') === newImg.getAttribute('src')) {
      newImg.replaceWith(prevImg);
    }
    panel.innerHTML = '';
    panel.appendChild(hero);
    $('#heroRelations').appendChild(relationTags(d));
    bindTalentTip(d, talentNames.join(' / '));

    const body = el('div', 'detail-sections');
    body.appendChild(overview(m, d));
    body.appendChild(skillsSection(m, d));
    body.appendChild(resSection(d));
    body.appendChild(synthSection(m, d));
    // 淡入：先只渲染 hero，下一帧再挂载 sections 触发进入动画，避免内容瞬间跳现
    if (animate) { hero.classList.add('fade-in'); body.classList.add('fade-in'); }
    panel.appendChild(body);
  }

  function radarSvg(m) {
    const W = 280, H = 240, cx = 140, cy = 122, R = 82;
    const axes = [['hp','mhp'],['mp','mmp'],['att','matt'],['def','mdef'],['agi','magi'],['wis','mwis']];
    const svg = svgEl('svg', { class: 'radar-svg', viewBox: `0 0 ${W} ${H}` });
    const pt = (i, r) => { const a = -Math.PI / 2 + i * Math.PI / 3; return [cx + Math.cos(a) * R * r, cy + Math.sin(a) * R * r]; };
    const poly = (rs, cls) => svgEl('polygon', { class: cls, points: rs.map((r, i) => pt(i, r).map(v => v.toFixed(1)).join(',')).join(' ') });
    for (const r of [0.25, 0.5, 0.75, 1]) svg.appendChild(poly(axes.map(() => r), 'radar-ring'));
    axes.forEach((_, i) => { const [x, y] = pt(i, 1); svg.appendChild(svgEl('line', { class: 'radar-axis', x1: cx, y1: cy, x2: x, y2: y })); });
    const vals = axes.map(([k, v]) => Math.max(0, Math.min(1, (m[v] || 0) / statMax[k])));
    svg.appendChild(poly(vals, 'radar-shape'));
    vals.forEach((r, i) => { const [x, y] = pt(i, r); svg.appendChild(svgEl('circle', { class: 'radar-dot', cx: x, cy: y, r: 3 })); });
    axes.forEach(([k], i) => {
      const [x, y] = pt(i, 1.2), a = -Math.PI / 2 + i * Math.PI / 3;
      const t = svgEl('text', { class: 'radar-label', x, y, 'text-anchor': Math.cos(a) > 0.2 ? 'start' : Math.cos(a) < -0.2 ? 'end' : 'middle', 'dominant-baseline': 'middle' });
      t.textContent = statLabel[k];
      svg.appendChild(t);
    });
    return svg;
  }

  function bindTalentTip(d, talentLabel) {
    const tag = $('#talentTag');
    if (!tag) return;
    let tip = $('#talentTip');
    if (!tip) {
      tip = el('div', 'talent-tip');
      tip.id = 'talentTip';
      tip.hidden = true;
      document.body.appendChild(tip);
    }
    const nodes = (d.ti || []).slice().sort((a, b) => (a.pt || 0) - (b.pt || 0));
    let html = `<div class="tt-head">天生特技 · ${esc(talentLabel || '—')}</div>`;
    html += `<div class="tt-hint">随天赋等级（SP）解锁的技能与特性</div>`;
    if (!nodes.length) {
      html += `<div class="tt-empty">暂无技能树数据</div>`;
    } else {
      html += `<div class="tt-list">`;
      for (const x of nodes) {
        const isTrait = x.p === 'Traits';
        html += `<div class="tt-row"><span class="tt-sp">${x.pt} SP</span>` +
          `<span class="tt-name ${isTrait ? 'trait' : ''}">${esc(x.n || '')}</span>` +
          `<span class="tt-desc">${esc(x.d || '')}</span></div>`;
      }
      html += `</div>`;
    }
    tip.innerHTML = html;
    const show = () => {
      const r = tag.getBoundingClientRect();
      tip.hidden = false;
      const w = tip.offsetWidth, h = tip.offsetHeight;
      let left = Math.min(r.left, window.innerWidth - w - 12);
      if (left < 12) left = 12;
      let top = r.bottom + 8;
      if (top + h > window.innerHeight - 12) top = Math.max(12, (window.innerHeight - h) / 2);
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    };
    const hide = () => { tip.hidden = true; };
    tag.onmouseenter = show;
    tag.onmouseleave = hide;
    tip.onmouseenter = show;
    tip.onmouseleave = hide;
    // 手机触屏无 hover：点击标签切换显示，点外部关闭
    tag.onclick = (e) => {
      e.stopPropagation();
      if (tip.hidden) show(); else hide();
    };
    tip.onclick = (e) => e.stopPropagation();
    document.addEventListener('click', hide);
  }

  function overview(m, d) {
    const box = el('div');
    const s = el('div', 'section');
    s.appendChild(el('h3', null, '能力值（上限）'));
    const overviewStats = [['hp','mhp'],['mp','mmp'],['att','matt'],['def','mdef'],['agi','magi'],['wis','mwis']];
    const wrap = el('div', 'radar-wrap');
    wrap.appendChild(radarSvg(m));
    const side = el('div', 'radar-side');
    for (const [starKey, valKey] of overviewStats) {
      const row = el('div', 'stat-row');
      row.innerHTML = `<span>${statLabel[starKey]}</span><span class="bar"><i style="width:${Math.min(100,(m[valKey]||0)/statMax[starKey]*100)}%"></i></span>
        <span class="val"><b>${m[valKey] ?? '—'}</b><span class="stars">${stars(m[starKey])}</span></span>`;
      side.appendChild(row);
    }
    wrap.appendChild(side);
    const total = overviewStats.reduce((a, [, v]) => a + (m[v] || 0), 0);
    wrap.appendChild(el('div', 'note', `六维合计：${total}｜实际数值受性格、加值影响｜★=成长速度`));
    s.appendChild(wrap);
    box.appendChild(s);
    const t = el('div', 'section');
    t.appendChild(el('h3', null, '特性（按体型 / 解锁等级）'));
    const traits = parsePipe(d.tr).map(a => {
      const info = look.traits[a[0]] || {};
      return { size: a[1], lv: a[2], name: info.n || ('特性#' + a[0]), desc: info.d || '' };
    });
    if (traits.length) {
      // 按体型分组（保持首次出现顺序），一个体型下列出各等级特性
      const groups = [], bySize = new Map();
      for (const tr of traits) {
        if (!bySize.has(tr.size)) { const g = { size: tr.size, items: [] }; bySize.set(tr.size, g); groups.push(g); }
        bySize.get(tr.size).items.push(tr);
      }
      const wrap = el('div', 'trait-table');
      for (const g of groups) {
        const grp = el('div', 'tt-group');
        grp.appendChild(el('div', 'tt-size', `${esc(g.size)}体型`));
        const items = el('div', 'tt-items');
        for (const tr of g.items) {
          const row = el('div', 'tt-row');
          row.innerHTML = `<span class="tt-lv">Lv.${esc(tr.lv)}</span><span class="tt-info">${esc(tr.name)}<small>${esc(tr.desc)}</small></span>`;
          items.appendChild(row);
        }
        grp.appendChild(items);
        wrap.appendChild(grp);
      }
      t.appendChild(wrap);
    } else t.appendChild(el('div', 'note', '暂无特性数据'));
    box.appendChild(t);
    return box;
  }

  function skillsSection(m, d) {
    const box = el('div');
    const s = el('div', 'section');
    s.appendChild(el('h3', null, '固有技能树'));
    const ids = parsePipe(d.ta).map(a => a[0]);
    if (ids.length) {
      const chips = el('div', 'chips');
      ids.forEach(id => {
        const t = look.talents[id] || {};
        chips.appendChild(el('span', 'chip', esc(t.n || ('技能#'+id))));
      });
      s.appendChild(chips);
    }
    const ti = d.ti || [];
    if (ti.length) {
      const listEl = el('div', 'list');
      for (const t of ti) {
        const it = el('div', 'item');
        it.innerHTML = `<div class="key">SP ${esc(t.pt)}</div><div class="body">${esc(t.n)}<small>${esc(t.d || '')}</small></div>`;
        listEl.appendChild(it);
      }
      s.appendChild(listEl);
    } else s.appendChild(el('div', 'note', '暂无技能数据'));
    box.appendChild(s);
    return box;
  }

  function resSection(d) {
    const box = el('div');
    const s = el('div', 'section');
    s.appendChild(el('h3', null, '弱点与耐性（S / L 体型）'));
    const grid = el('div', 'res-grid');
    for (const r of (d.r || [])) {
      const row = el('div', 'res');
      row.innerHTML = `<span>${esc(resZh[r.n] || r.n)}</span><b class="${resClass(r.v)}">${r.v > 0 ? '+' : ''}${esc(r.v)}% ${resLabel(r.v)}</b>`;
      grid.appendChild(row);
    }
    s.appendChild(grid);
    s.appendChild(el('div', 'note', '数值为耐性修正：正数=减轻/无效，负数=弱点。'));
    box.appendChild(s);
    return box;
  }

  function relationTags(d) {
    const box = el('div', 'hero-tags');
    const locRow = el('div', 'tag-row');
    locRow.appendChild(el('span', 'tag-row-label', '出没地点'));
    const locs = d.l || [];
    if (!locs.length) locRow.appendChild(el('span', 'tag-none', '—'));
    for (const x of locs) {
      const loc = look.locations[String(x.l)];
      const name = loc ? loc.n : ('地点#' + x.l);
      const cond = [tdZh[x.td], envZh[x.e]].filter(Boolean).join(' / ');
      const chip = el('span', 'tag-chip', esc(name) + (cond ? `<small>${esc(cond)}</small>` : ''));
      chip.onclick = () => openRelation('loc', x.l, name);
      locRow.appendChild(chip);
    }
    box.appendChild(locRow);

    const itemRow = el('div', 'tag-row');
    itemRow.appendChild(el('span', 'tag-row-label', '掉落物品'));
    const drops = dropList(d);
    if (!drops.length) itemRow.appendChild(el('span', 'tag-none', '—'));
    for (const x of drops) {
      const chip = el('span', 'tag-chip', esc(x.name) + `<small>${esc(x.rarity)} ${esc(x.rate)}</small>`);
      chip.onclick = () => openRelation('item', x.id, x.name);
      itemRow.appendChild(chip);
    }
    box.appendChild(itemRow);
    return box;
  }

  async function openRelation(kind, id, name) {
    if (!indexPromise) await loadIndex();
    const seen = new Set(), rows = [];
    for (const r of ((kind === 'loc' ? locIndex : itemIndex).get(id) || [])) {
      if (seen.has(r.id)) continue;
      seen.add(r.id);
      rows.push(r);
    }
    rows.sort((a, b) => (Number(monsterById[b.id].raid) - Number(monsterById[a.id].raid)) || (monsterById[a.id].num - monsterById[b.id].num));
    $('#relTitle').textContent = name;
    $('#relSub').textContent = kind === 'loc' ? `共有 ${rows.length} 只怪物在此出没` : `共有 ${rows.length} 只怪物可掉落`;
    const grid = el('div', 'rel-grid');
    for (const r of rows) {
      const m = monsterById[r.id];
      if (!m) continue;
      const card = el('div', 'rel-monster');
      card.innerHTML = `<img src="sprites/${esc(m.i)}-thumb.${IMG_EXT}" alt=""><b>${esc(m.n)}</b><small>No.${String(m.num).padStart(3, '0')} · ${esc(m.rn)} 阶级${r.rate ? ' · ' + esc(r.rate) : ''}</small>`;
      card.onclick = () => { $('#relModal').hidden = true; openDetail(m.id); };
      grid.appendChild(card);
    }
    const body = $('#relBody');
    body.innerHTML = '';
    body.appendChild(grid);
    $('#relModal').hidden = false;
  }
  $('#relClose').onclick = () => { $('#relModal').hidden = true; };
  $('#relModal').onclick = e => { if (e.target.id === 'relModal') $('#relModal').hidden = true; };

  function synthSection(m, d) {
    const box = el('div');
    const direct = (byResult.get(m.id) || []).slice(0, 60);
    const s = el('div', 'section');
    s.appendChild(el('h3', null, `直接配种路线（${direct.length} 条）`));
    if (direct.length) {
      const listEl = el('div', 'list');
      for (const e of direct) {
        const it = el('div', 'item');
        it.innerHTML = `<div class="key">亲代</div><div class="body">${esc(parentText(e, 1))} × ${esc(parentText(e, 2))}${e.mpt ? '（+' + e.mpt + '以上）' : ''}</div>`;
        listEl.appendChild(it);
      }
      s.appendChild(listEl);
    } else s.appendChild(el('div', 'note', '没有合成路线，只能在野外驯服或从蛋获得。'));
    box.appendChild(s);

    const c = (d.c || []);
    if (c.length) {
      const s2 = el('div', 'section');
      s2.appendChild(el('h3', null, `以它为亲代可配出（${c.length} 条）`));
      const chips = el('div', 'chips');
      c.slice(0, 80).forEach(x => {
        const ch = el('span', 'chip clickable', esc(nameOfId(x.rid)));
        ch.title = `搭配 ${nameOfId(x.p1)} / ${nameOfId(x.p2)}`;
        ch.onclick = () => { $('#detailPanel').scrollTop = 0; openDetail(x.rid); };
        chips.appendChild(ch);
      });
      s2.appendChild(chips);
      box.appendChild(s2);
    }
    return box;
  }

  // 页面导航：首页 → 怪物介绍 → 合成树（独立界面，逐级返回）
  function goHome() {
    $('#treePage').hidden = true;
    $('#detailPanel').hidden = true;
  }
  function closeTree() {
    $('#treePage').hidden = true;
    $('#detailPanel').hidden = false; // 合成树从详情进入，返回时恢复详情
  }
  async function openTree(m) {
    $('#detailPanel').hidden = true; // 切到独立合成树界面，隐藏详情
    $('#treePage').hidden = false;
    $('#treePage').scrollTop = 0;
    if (!treePromise) {
      $('#treeBody').innerHTML = '<div class="heavy-loading">合成树数据加载中…</div>';
      await loadTreeData();
    }
    buildTree();
  }
  $('#treeClose').onclick = closeTree;
  $('#treeDepth').onchange = buildTree;

  const SVGNS = 'http://www.w3.org/2000/svg';
  const NODE_W = 100, NODE_W_WILD = 116, NODE_H = 92, GAP_X = 14, LEVEL_H = 118;
  let flowRoot = null, flowZoom = 1, flowW = 0, flowH = 0, flowTruncated = false;
  const svgEl = (tag, attrs) => {
    const n = document.createElementNS(SVGNS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const shortName = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; };
  const centerText = (cls, text, x, y) => {
    const t = svgEl('text', { class: cls, x, y, 'text-anchor': 'middle' });
    t.textContent = text;
    return t;
  };

  function buildTree() {
    if (!selected) return;
    const maxDepth = Number($('#treeDepth').value);
    let budget = 2200, maxLevel = 0;

    function makeNode(id, depth, ancestors) {
      budget--;
      maxLevel = Math.max(maxLevel, depth);
      const real = isReal(id);
      const boxW = real ? NODE_W : NODE_W_WILD;
      const node = { id, depth, real, children: [], boxW, w: boxW };
      if (depth >= maxDepth || budget <= 0 || ancestors.has(id) || !real) return node;
      const next = new Set(ancestors); next.add(id);
      const seen = new Set();
      for (const e of (byResult.get(id) || []).slice(0, 40)) {
        const p1s = parentIds(e, 1), p2s = parentIds(e, 2);
        const key = [...p1s, '|', ...p2s, '|', e.mpt].join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        for (const pid of [...p1s, ...p2s]) {
          if (budget <= 0) break;
          const child = makeNode(pid, depth + 1, next);
          child.wild = !isReal(pid);
          child.mpt = e.mpt || 0;
          node.children.push(child);
        }
      }
      return node;
    }

    function measure(node) {
      if (!node.children.length) return node.w;
      let total = 0;
      for (const c of node.children) total += measure(c) + GAP_X;
      total -= GAP_X;
      node.w = Math.max(node.w, total);
      return node.w;
    }
    function place(node, left, depth) {
      node.cx = left + node.w / 2;
      node.y = depth * LEVEL_H;
      if (!node.children.length) return;
      const used = node.children.reduce((a, c) => a + c.w, 0) + GAP_X * (node.children.length - 1);
      let cur = left + (node.w - used) / 2;
      for (const c of node.children) { place(c, cur, depth + 1); cur += c.w + GAP_X; }
    }

    flowRoot = makeNode(selected, 0, new Set());
    flowRoot.isRoot = true;
    measure(flowRoot);
    place(flowRoot, 0, 0);
    const allNodes = [];
    (function collect(n) { allNodes.push(n); n.children.forEach(collect); })(flowRoot);
    const minX = Math.min(...allNodes.map(n => n.cx - n.boxW / 2));
    const maxX = Math.max(...allNodes.map(n => n.cx + n.boxW / 2));
    if (minX < 0) allNodes.forEach(n => { n.cx -= minX; });
    flowW = maxX - minX;
    flowH = (maxLevel + 1) * LEVEL_H;
    flowTruncated = budget <= 0;
    flowZoom = 1;
    renderFlow();
    const body = $('#treeBody');
    body.scrollLeft = Math.max(0, flowRoot.cx * flowZoom - body.clientWidth / 2);
  }

  function renderFlow() {
    if (!flowRoot) return;
    const body = $('#treeBody');
    const svg = svgEl('svg', {
      class: 'flow-svg',
      viewBox: `0 0 ${flowW} ${flowH}`,
      width: Math.round(flowW * flowZoom),
      height: Math.round(flowH * flowZoom)
    });
    const defs = svgEl('defs');
    const clip = svgEl('clipPath', { id: 'dqm4-avatar-clip', clipPathUnits: 'objectBoundingBox' });
    clip.appendChild(svgEl('rect', { x: 0, y: 0, width: 1, height: 1, rx: 0.18 }));
    defs.appendChild(clip);
    const marker = svgEl('marker', { id: 'dqm4-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' });
    marker.appendChild(svgEl('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'flow-arrow' }));
    defs.appendChild(marker);
    svg.appendChild(defs);

    const edgeLayer = svgEl('g');
    const nodeLayer = svgEl('g');
    svg.appendChild(edgeLayer);
    svg.appendChild(nodeLayer);

    function drawNode(node) {
      const x = node.cx - node.boxW / 2, y = node.y;
      const g = svgEl('g', { class: 'flow-node' + (node.wild ? ' wild' : '') + (node.isRoot ? ' is-root' : '') });
      g.appendChild(svgEl('rect', { x: 0, y: 0, width: node.boxW, height: NODE_H, rx: 10 }));
      if (node.real) {
        const img = svgEl('image', { href: spriteOfId(node.id), x: (node.boxW - 44) / 2, y: 8, width: 44, height: 44, preserveAspectRatio: 'xMidYMid meet', 'clip-path': 'url(#dqm4-avatar-clip)' });
        g.appendChild(img);
        g.appendChild(centerText('fname', shortName(nameOfId(node.id), 7), node.boxW / 2, 67));
        g.appendChild(centerText('fmeta', `No.${String(look.monsters[String(node.id)].num).padStart(3, '0')}` + (node.isRoot ? ' · 目标' : ''), node.boxW / 2, 83));
        const tip = svgEl('title');
        tip.textContent = nameOfId(node.id);
        g.appendChild(tip);
        g.setAttribute('transform', `translate(${x},${y})`);
      } else {
        const full = nameOfId(node.id);
        const lines = full.length > 8 ? [full.slice(0, 7) + '…', '…' + full.slice(7)] : [full];
        lines.forEach((line, i) => {
          g.appendChild(centerText('fname', line, node.boxW / 2, 52 + (i - (lines.length - 1) / 2) * 15));
        });
        g.setAttribute('transform', `translate(${x},${y})`);
      }
      nodeLayer.appendChild(g);
      for (const c of node.children) {
        const x1 = node.cx, y1 = node.y + NODE_H, x2 = c.cx, y2 = c.y;
        const p = svgEl('path', {
          class: 'flow-edge' + (c.wild ? ' wild' : ''),
          d: `M ${x1} ${y1} C ${x1} ${y1 + 26}, ${x2} ${y2 - 26}, ${x2} ${y2}`,
          'marker-end': 'url(#dqm4-arrow)'
        });
        edgeLayer.appendChild(p);
        if (c.mpt) {
          const cap = svgEl('text', { class: 'flow-caption', x: (x1 + x2) / 2 + 5, y: (y1 + y2) / 2 - 3 });
          cap.textContent = '+' + c.mpt;
          edgeLayer.appendChild(cap);
        }
        drawNode(c);
      }
    }
    drawNode(flowRoot);

    const stage = el('div', 'flow-stage');
    stage.style.width = Math.round(flowW * flowZoom + 60) + 'px';
    stage.appendChild(svg);
    body.innerHTML = '';
    body.appendChild(stage);
    if (flowTruncated) {
      const note = el('div', 'note', '节点过多已截断，请降低展开层数。');
      note.style.padding = '0 30px 30px';
      body.appendChild(note);
    }
    $('#treeZoomLabel').textContent = Math.round(flowZoom * 100) + '%';
  }

  function fitFlow() {
    if (!flowRoot) return;
    const avail = $('#treeBody').clientWidth - 70;
    flowZoom = Math.max(0.35, Math.min(1, avail / flowW));
    renderFlow();
  }
  $('#treeZoomIn').onclick = () => { flowZoom = Math.min(2, flowZoom + 0.15); renderFlow(); };
  $('#treeZoomOut').onclick = () => { flowZoom = Math.max(0.35, flowZoom - 0.15); renderFlow(); };
  $('#treeFit').onclick = fitFlow;

  // 树画布拖拽平移 (drag to pan)
  (function enableTreePan() {
    const body = $('#treeBody');
    let dragging = false, startX = 0, startY = 0, startSL = 0, startST = 0;
    body.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      dragging = true;
      startX = e.clientX; startY = e.clientY;
      startSL = body.scrollLeft; startST = body.scrollTop;
      body.classList.add('dragging');
      try { body.setPointerCapture(e.pointerId); } catch (_) {}
    });
    body.addEventListener('pointermove', e => {
      if (!dragging) return;
      body.scrollLeft = startSL - (e.clientX - startX);
      body.scrollTop = startST - (e.clientY - startY);
    });
    const stop = () => { dragging = false; body.classList.remove('dragging'); };
    body.addEventListener('pointerup', stop);
    body.addEventListener('pointercancel', stop);
    body.addEventListener('lostpointercapture', stop);
  })();

  const STARTERS = {
    bianca: {
      name: '碧安卡', initial: '碧', color: 'bianca',
      families: ['龙系', '魔兽系', '僵尸系'],
      triggers: ['完全恢复伙伴的HP', '提升所有伙伴的攻击力', '使所有敌人陷入迷惑状态', '降低所有敌人的防御力'],
      questions: ['你经常听音乐吗？', '你喜欢慵懒的休息日，还是充实的出游？', '你喜欢偶尔恶作剧吗？'],
      pairs: [
        { a: ['是', '任意', '是'], slug: 'wax-murderer' },
        { a: ['是', '任意', '否'], slug: 'woebergine' },
        { a: ['否', '任意', '是'], slug: 'imp' },
        { a: ['否', '任意', '否'], slug: 'vegandragora' }
      ]
    },
    flora: {
      name: '芙萝拉', initial: '芙', color: 'flora',
      families: ['史莱姆系', '自然系', '物质系'],
      triggers: ['少量恢复伙伴的MP', '使阵亡的伙伴复活', '治疗伙伴的负面状态', '提升所有伙伴的防御力'],
      questions: ['你会提前完成作业吗？', '你喜欢美味的一餐，还是绝美的风景？', '你是最新时尚潮流的拥趸吗？'],
      pairs: [
        { a: ['任意', '是', '是'], slug: 'fromage-fray' },
        { a: ['任意', '否', '是'], slug: 'sham-hatwitch' },
        { a: ['是', '任意', '否'], slug: 'buddy-slime' },
        { a: ['否', '任意', '否'], slug: 'small-fry' }
      ]
    }
  };

  function openStarter() {
    $('#starterModal').hidden = false;
    renderStarter();
  }

  function renderStarter() {
    const body = $('#starterBody');
    body.innerHTML = '';

    for (const key of ['bianca', 'flora']) {
      const h = STARTERS[key];
      const card = el('div', 'st-card ' + h.color);

      const head = el('div', 'st-card-head');
      head.innerHTML = `<img class="st-portrait" src="heroes/${key}-avatar.jpg" alt="${esc(h.name)}">
        <div class="st-card-info"><h3>${esc(h.name)}</h3>
          <div class="st-hero-fields">
            <span class="st-field"><em>容易成为伙伴的系别</em>${h.families.map(esc).join('、')}</span>
            <span class="st-field"><em>战斗中偶尔触发</em>${h.triggers.map(esc).join(' / ')}</span>
          </div>
        </div>`;
      card.appendChild(head);

      const table = el('table', 'st-table');
      const colHead = el('tr', 'st-col-head');
      colHead.innerHTML = `<th title="${esc(h.questions[0])}">第 1 问</th><th title="${esc(h.questions[1])}">第 2 问</th><th title="${esc(h.questions[2])}">第 3 问</th><th>初始伙伴</th>`;
      table.appendChild(colHead);

      for (const p of h.pairs) {
        const m = monsterBySlug[p.slug];
        const row = el('tr');
        p.a.forEach(a => row.appendChild(el('td', 'st-ans' + (a === '任意' ? ' any' : ''), a)));
        const cell = el('td', 'st-monster-cell');
        if (m) {
          const btn = el('button', 'st-monster');
          btn.innerHTML = `<img src="sprites/${esc(m.i)}-thumb.${IMG_EXT}" alt="">
            <span><b>${esc(m.n)}</b><small>No.${String(m.num).padStart(3,'0')} · ${esc(m.rn)} 阶级 · ${esc(familyName(m.fid))}系</small></span>`;
          btn.onclick = () => { $('#starterModal').hidden = true; openDetail(m.id); };
          cell.appendChild(btn);
        } else {
          cell.appendChild(el('span', 'tag-none', '—'));
        }
        row.appendChild(cell);
        table.appendChild(row);
      }
      card.appendChild(table);
      body.appendChild(card);
    }
  }

  function initFilters() {
    const fam = $('#filterFamily'), rar = $('#filterRarity');
    const fams = [...new Set(M.map(m => String(m.fid)))].sort((a,b) => Number(a)-Number(b));
    const rars = [...new Set(M.map(m => String(m.raid)))].sort((a,b) => Number(b)-Number(a));
    fams.forEach(id => fam.appendChild(new Option(familyName(id), id)));
    rars.forEach(id => rar.appendChild(new Option(rankName(id) + ' 阶级', id)));
    $('#search').addEventListener('input', e => { state.q = e.target.value; renderGrid(); });
    fam.onchange = e => { state.family = e.target.value; renderGrid(); };
    rar.onchange = e => {
      const v = e.target.value;
      if (v === 'asc' || v === 'desc') { state.order = v; state.rarity = ''; }
      else state.rarity = v;
      renderGrid();
    };
    $('#sortBy').onchange = e => { state.sort = e.target.value; renderGrid(); };
    $('#filterReset').onclick = () => {
      state.q = ''; state.family = ''; state.rarity = ''; state.sort = 'rarity'; state.order = 'asc';
      $('#search').value = ''; fam.value = ''; rar.value = 'asc'; $('#sortBy').value = 'rarity';
      renderGrid();
    };
    $('#detailBack').onclick = () => { $('#detailPanel').hidden = true; };
    $('#treeBtn').onclick = () => openTree();
    // 三处 logo 点击返回首页（关闭详情与合成树界面）
    $('#homeLogo').onclick = goHome;
    $('#detailLogo').onclick = goHome;
    $('#treeLogo').onclick = goHome;
    $('#starterBtn').onclick = openStarter;
    $('#starterClose').onclick = () => { $('#starterModal').hidden = true; };
    $('#starterModal').onclick = e => { if (e.target.id === 'starterModal') $('#starterModal').hidden = true; };
    document.addEventListener('keydown', e => {
      if (e.key !== 'Escape') return;
      if (!$('#starterModal').hidden) $('#starterModal').hidden = true;
      else if (!$('#relModal').hidden) $('#relModal').hidden = true;
      else if (!$('#treePage').hidden) closeTree();
      else if (!$('#detailPanel').hidden) $('#detailPanel').hidden = true;
    });
  }

  initFilters();
  renderGrid();
  renderDetail();
  clearTimeout(window.__loadingTimer);          // 数据已就绪，取消待触发的加载动画
  $('#globalLoading').hidden = true;            // 无论动画是否已显示，立即隐藏
  window.addEventListener('error', e => console.error('DQM4 tool error:', e.error || e.message));
})();
