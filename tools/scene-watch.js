// Scene watcher for Omori Dual Space over CDP.
// Usage: node watch.js <logfile>
// Installs an in-page recorder (event commands + per-frame diffs of events, sprites, pictures,
// screen size, spriteset layers) and drains it to stdout + the log file every 250 ms.
const { execSync } = require('child_process');
const fs = require('fs');
const LOG = process.argv[2] || 'watch.log';
const out = (s) => { process.stdout.write(s + '\n'); fs.appendFileSync(LOG, s + '\n'); };

const PAGE_CODE = `(() => {
  if (window.__ew) { window.__ew.buf.push('[reattached]'); return 'already'; }
  const W = window.__ew = { buf: [], prev: {}, seen: {} };
  const t = () => (Graphics.frameCount || 0);
  const log = (s) => { W.buf.push('f' + t() + ' ' + s); if (W.buf.length > 20000) W.buf.splice(0, 5000); };
  const short = (v) => { try { const s = JSON.stringify(v); return s.length > 160 ? s.slice(0, 160) + '…' : s; } catch (e) { return String(v); } };

  // 1. Event commands (map interpreter + event interpreters). Parallel spam is capped per key.
  const origExec = Game_Interpreter.prototype.executeCommand;
  Game_Interpreter.prototype.executeCommand = function () {
    try {
      const cmd = this._list && this._list[this._index];
      if (cmd && cmd.code !== 0) {
        const main = this === $gameMap._interpreter;
        const key = this._eventId + ':' + this._index + ':' + cmd.code + ':' + short(cmd.parameters);
        const n = (W.seen[key] = (W.seen[key] || 0) + 1);
        if (main || n <= 2) {
          const ev = this._eventId && $gameMap.event(this._eventId);
          log((main ? 'CMD ' : 'par ') + 'ev' + this._eventId + (ev ? '(' + ev.event().name + ')' : '') +
              ' #' + this._index + ' code ' + cmd.code + ' ' + short(cmd.parameters));
        }
      }
    } catch (e) { log('cmd-hook error ' + e); }
    return origExec.apply(this, arguments);
  };

  // 2. Per-frame snapshot, logging only what changed.
  const snap = () => {
    const s = {};
    const sc = SceneManager._scene;
    s.scene = sc && sc.constructor.name;
    s.size = Graphics.width + 'x' + Graphics.height + ' box ' + Graphics.boxWidth + 'x' + Graphics.boxHeight;
    if (!window.$gameMap || !$gameMap.mapId()) return s;
    s.map = $gameMap.mapId() + ' disp ' + $gameMap.displayX().toFixed(2) + ',' + $gameMap.displayY().toFixed(2);
    const ss = sc && sc._spriteset;
    const sprites = (ss && ss._characterSprites) || [];
    $gameMap.events().forEach((ev) => {
      if (!ev) return;
      const sp = sprites.find((x) => x._character === ev);
      let spr = 'nosprite';
      if (sp) {
        const par = sp.parent;
        const idx = par ? par.children.indexOf(sp) + '/' + par.children.length : '-';
        const gp = sp.getGlobalPosition ? sp.getGlobalPosition() : { x: sp.x, y: sp.y };
        spr = 'vis ' + sp.visible + ' wv ' + sp.worldVisible + ' op ' + sp.opacity + ' at ' + Math.round(sp.x) + ',' + Math.round(sp.y) +
          ' glob ' + Math.round(gp.x) + ',' + Math.round(gp.y) + ' z ' + sp.z + ' par ' + (par ? par.constructor.name : 'none') + ' idx ' + idx +
          ' bmp ' + (sp.bitmap ? (sp.bitmap.isReady() ? sp.bitmap.width + 'x' + sp.bitmap.height : 'loading') : 'none') +
          ' frame ' + (sp._frame ? [sp._frame.x, sp._frame.y, sp._frame.width, sp._frame.height].join(',') : '-') +
          ' mask ' + !!sp.mask + ' filt ' + (sp.filters ? sp.filters.length : 0);
      }
      s['ev' + ev.eventId()] = '(' + ev.event().name + ') img ' + ev.characterName() + '[' + ev.characterIndex() + '] tile ' + ev.tileId() +
        ' pat ' + ev.pattern() + ' dir ' + ev.direction() + ' pos ' + ev.x + ',' + ev.y + ' real ' + ev._realX.toFixed(2) + ',' + ev._realY.toFixed(2) +
        ' op ' + ev.opacity() + ' transp ' + ev.isTransparent() + ' erased ' + !!ev._erased + ' prio ' + ev._priorityType + ' sz ' + ev.screenZ() +
        ' page ' + (ev._pageIndex) + ' | ' + spr;
    });
    for (let i = 1; i <= 100; i++) {
      const p = $gameScreen._pictures[i];
      if (p && p.name()) s['pic' + i] = p.name() + ' at ' + Math.round(p.x()) + ',' + Math.round(p.y()) + ' sc ' + Math.round(p.scaleX()) + '/' + Math.round(p.scaleY()) + ' op ' + Math.round(p.opacity()) + ' orig ' + p.origin();
    }
    if (ss) {
      const desc = (c) => c ? c.children.map((x) => x.constructor.name + (x.visible ? '' : '(h)')).join(',') : '-';
      s.layersSpriteset = desc(ss);
      s.layersBase = desc(ss._baseSprite);
      if (ss._tilemap) s.tilemapNonChar = ss._tilemap.children.filter((x) => !(x instanceof Sprite_Character)).map((x) => x.constructor.name + (x.visible ? '' : '(h)')).join(',');
      if (ss._tilemap) s.tilemapCount = ss._tilemap.children.length + ' tm ' + ss._tilemap.width + 'x' + ss._tilemap.height;
    }
    if ($gameMessage.isBusy()) s.msg = ($gameMessage._texts || []).join(' / ').slice(0, 120);
    return s;
  };
  W.tick = () => {
    try {
      const s = snap();
      for (const k in s) if (W.prev[k] !== s[k]) log((W.prev[k] === undefined ? '+ ' : '~ ') + k + ': ' + s[k]);
      for (const k in W.prev) if (!(k in s)) log('- ' + k);
      W.prev = s;
    } catch (e) { log('snap error ' + e); }
    requestAnimationFrame(W.tick);
  };
  W.drain = () => W.buf.splice(0, W.buf.length);
  log('installed');
  requestAnimationFrame(W.tick);
  return 'installed';
})()`;

async function main() {
  const pid = execSync('adb shell pidof com.omorids.companion').toString().trim().split(/\s+/)[0];
  if (!pid) throw new Error('game not running');
  execSync(`adb forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
  const targets = await (await fetch('http://127.0.0.1:9333/json')).json();
  const page = targets.find((x) => x.type === 'page') || targets[0];
  out(`# ${new Date().toISOString()} pid ${pid} target ${page.url}`);
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const call = (expr) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method: 'Runtime.evaluate', params: { expression: expr, returnByValue: true } })); });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (pending.has(d.id)) { pending.get(d.id)(d.result); pending.delete(d.id); } };
  ws.onclose = () => { out('# websocket closed'); process.exit(1); };
  await new Promise((r) => (ws.onopen = r));
  out('# ' + JSON.stringify((await call(PAGE_CODE)).result.value));
  setInterval(async () => {
    const r = await call('window.__ew ? window.__ew.drain() : ["[recorder gone, reinstall]"]');
    const lines = (r && r.result && r.result.value) || [];
    if (lines.length === 1 && lines[0].startsWith('[recorder gone')) { out(lines[0]); await call(PAGE_CODE); return; }
    lines.forEach(out);
  }, 250);
}
main().catch((e) => { out('# error ' + e.message); process.exit(1); });
