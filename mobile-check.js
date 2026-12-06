// 用 CDP 真实模拟手机视口，截图 + 测量。用法: node _cdp.js <view> <out.png>
// views: home | detail | starter | tree | rel
const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9333;
const view = process.argv[2] || 'home';
const out = process.argv[3] || ('_cdp_' + view + '.png');
const W = 390, H = 844;

const actions = {
  home: '',
  detail: `document.querySelector('#monsterGrid .card').click();`,
  starter: `document.getElementById('starterBtn').click();`,
  tree: `document.querySelector('#monsterGrid .card').click();setTimeout(()=>document.getElementById('treeBtn').click(),120);`,
  rel: `document.querySelector('#monsterGrid .card').click();setTimeout(()=>{var c=document.querySelector('#heroRelations .tag-chip');if(c)c.click();},120);`
};

function get(url) { return new Promise((res, rej) => http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(JSON.parse(d))); }).on('error', rej)); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files',
    '--remote-debugging-port=' + PORT, '--user-data-dir=/tmp/dqm4-cdp-profile',
    '--window-size=800,900', 'about:blank'
  ], { stdio: 'ignore' });

  let tabs;
  for (let i = 0; i < 40; i++) {
    try { tabs = await get(`http://127.0.0.1:${PORT}/json`); if (tabs.length) break; } catch (e) {}
    await sleep(150);
  }
  const tab = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  // 真实模拟手机视口: width=390, height=844, deviceScaleFactor=2, mobile=true
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.enable');
  await send('Page.navigate', { url: 'file:///Users/bu/WorkBuddy/2026-12-06-09-10-06/dqm4-assistant/index.html' });
  await sleep(1800);
  if (actions[view]) { await send('Runtime.evaluate', { expression: actions[view] }); await sleep(600); }

  const measure = await send('Runtime.evaluate', {
    expression: `(function(){
      var vw=document.documentElement.clientWidth;
      var out=['vw='+vw+' docSW='+document.documentElement.scrollWidth];
      function rec(sel){var e=document.querySelector(sel);if(!e||e.hidden)return;var r=e.getBoundingClientRect();out.push(sel+' w='+r.width.toFixed(0)+' right='+r.right.toFixed(0)+(r.right>vw+1?' OVERFLOW':''));}
      ['.app','.topbar','.brand','.brand-logo','.filters','.layout','.list-panel','.grid','.stats-panel','.stats-body','.detail-page','.detail-hero','.hero-info','.radar-svg','.modal-card','.st-table','.tree-legend'].forEach(rec);
      return out.join(' | ');
    })()`, returnByValue: true
  });
  console.log('MEASURE[' + view + ']:', measure.result.result.value);

  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('SHOT:', out);

  ws.close(); chrome.kill();
})().catch(e => { console.error('ERR', e); process.exit(1); });
