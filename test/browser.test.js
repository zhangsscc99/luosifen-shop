import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchChrome } from '../qa/chrome.js';
import { detailLayout, feedLayout, FALLBACK_DETAIL, FALLBACK_FEED } from '../layout.js';
import { INGREDIENTS, createKitchen } from '../kitchen.js';

const shotsDir = '/tmp/lsf-shots';
const reviewDir = new URL('../docs/art-review-v3/', import.meta.url).pathname;
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  ttf: 'font/ttf',
};

const NAME_TO_ID = Object.fromEntries(INGREDIENTS.map((i) => [i.name, i.id]));

function visibleIdsForLevel(level) {
  const k = createKitchen({ initialLevel: level });
  return k.getVisibleIngredients(level);
}

async function serveApp(t) {
  const server = createServer((req, res) => {
    const clean = new URL(req.url, 'http://localhost').pathname.replace(/^\/+/, '') || 'index.html';
    const ext = clean.split('.').pop();
    const type = mime[ext];
    if (type && /^[\w./-]+\.\w+$/.test(clean) && !clean.includes('..')) {
      try {
        const data = readFileSync(new URL('../' + clean, import.meta.url));
        res.writeHead(200, { 'Content-Type': type }).end(data);
        return;
      } catch {
        // fallthrough 404
      }
    }
    res.writeHead(404).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return 'http://127.0.0.1:' + server.address().port;
}

function observeLabels() {
  window.__labels = new Set();
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    window.__labels.add(String(text));
    return orig.call(this, text, ...rest);
  };
}

function measureCanvas() {
  const c = document.querySelector('canvas');
  if (!c || c.width === 0 || c.height === 0) return { ok: false, nonBgRatio: 0, uniqueColors: 0 };
  const ctx = c.getContext('2d');
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  const bgR = data[0], bgG = data[1], bgB = data[2];
  let nonBg = 0;
  const total = width * height;
  const buckets = new Set();
  for (let i = 0; i < data.length; i += 16) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const dist = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
    if (dist > 36) nonBg += 4;
    buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
  }
  return {
    ok: true,
    width,
    height,
    nonBgRatio: nonBg / total,
    uniqueColors: buckets.size,
  };
}

async function waitFor(fn, timeoutMs = 6000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await fn()) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('等待超时');
}

function findAvoidedIdFromLabels(labels) {
  for (const label of labels) {
    const m = label.match(/不要([^\s✕]+)/);
    if (m && NAME_TO_ID[m[1]]) return NAME_TO_ID[m[1]];
  }
  return null;
}

test('dev-only 浏览器入口（Feed / 教学关 / 正式关 / 失败重闯）视觉对比与触控验收', { timeout: 60000 }, async (t) => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  await send('Page.enable');
  mkdirSync(shotsDir, { recursive: true });
  mkdirSync(reviewDir, { recursive: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeLabels + ')()' });

  const evaluate = async (expr) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };

  const resetLabels = () => evaluate('window.__labels.clear()');
  const getLabels = () => evaluate('[...window.__labels]');

  const tapDesign = async (x, y) => {
    const cx = x / 2;
    const cy = y / 2;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await new Promise((r) => setTimeout(r, 40));
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise((r) => setTimeout(r, 140));
  };

  const tapRect = (r) => tapDesign(r.x + r.w / 2, r.y + r.h / 2);

  // 1. 默认入口 / 进入 Feed 场景
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/' });
  await waitFor(() => evaluate('window.__labels && window.__labels.has("螺蛳粉小店")'));
  await new Promise((r) => setTimeout(r, 200));

  const feedStats = await evaluate('(' + measureCanvas + ')()');
  t.diagnostic(`Feed 画布: ${feedStats.width}x${feedStats.height}, 非底色占比 ${(feedStats.nonBgRatio * 100).toFixed(1)}%, 色桶 ${feedStats.uniqueColors}`);
  assert.ok(feedStats.nonBgRatio >= 0.12, 'Feed 画布非空像素占比不足: ' + feedStats.nonBgRatio);

  const feedShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/feed.png', Buffer.from(feedShot.data, 'base64'));

  // 单击 Feed 按钮推进试煮步骤
  const fb = feedLayout(FALLBACK_FEED);
  await tapRect(fb.actionBtn);
  const feedLabels = await getLabels();
  assert.ok(feedLabels.some((l) => l.includes('加柳州米粉')), 'Feed 单击后未推进步骤');

  // 2. ?scene=detail 直达第 1 关教学关（DPR 1 与 DPR 2 双验收）
  const dbL1 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(1) });
  for (const dpr of [1, 2]) {
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: dpr, mobile: true });
    await send('Page.navigate', { url: origin + '/?scene=detail' });
    await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("辣椒油")'));
    await new Promise((r) => setTimeout(r, 250));

    const stats = await evaluate('(' + measureCanvas + ')()');
    t.diagnostic(`Detail 教学关 DPR=${dpr}: ${stats.width}x${stats.height}, 非底色占比 ${(stats.nonBgRatio * 100).toFixed(1)}%, 色桶 ${stats.uniqueColors}`);
    assert.ok(stats.nonBgRatio >= 0.25, `Detail DPR=${dpr} 非空像素占比不足: ${stats.nonBgRatio}`);
    assert.ok(stats.uniqueColors >= 20, `Detail DPR=${dpr} 视觉色彩过于单一: ${stats.uniqueColors}`);

    const labels = await getLabels();
    for (const mustHave of ['第1关·教学', '加汤水', '加米粉', '垃圾桶', '酸笋', '木耳', '腐竹', '葱花', '辣椒油', '花生', '青菜', '买新砂锅', '禁加', '不要加·禁', '¥20', '¥25', '点这里']) {
      assert.ok(labels.includes(mustHave), `教学关画面缺少关键元素: ${mustHave}`);
    }
    assert.ok(labels.some((l) => /^此单要 [12] 勺$/.test(l)), '第1关辣椒油按钮应提示 1-2 勺目标提示');

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shotsDir + '/' + (dpr === 2 ? 'tutorial-level1.png' : 'detail-dpr1.png'), Buffer.from(shot.data, 'base64'));
    if (dpr === 2) {
      writeFileSync(reviewDir + '01-level1-tutorial.png', Buffer.from(shot.data, 'base64'));
    }

    // DPR=2 下真实触控演示（不先点锅，直接走点料自动派锅）：加汤水 -> 加米粉 -> 点击教学关忌口禁用键，验证拦截不报废
    if (dpr === 2) {
      await tapRect(dbL1.actions.water);
      await tapRect(dbL1.actions.noodles);
      await new Promise((r) => setTimeout(r, 150));
      const avoidId = findAvoidedIdFromLabels(labels);
      assert.ok(avoidId, '未能识别首单忌口项');
      const avoidRect = dbL1.ingredients.find((r) => r.id === avoidId);
      assert.ok(avoidRect, '未找到第1关忌口配料碟: ' + avoidId);
      await resetLabels();
      await tapRect(avoidRect);
      await new Promise((r) => setTimeout(r, 150));
      const afterTapLabels = await getLabels();
      assert.ok(afterTapLabels.some((l) => l.includes('按钮已禁用未加料')), '教学关点击忌口键未弹出禁用提示');
      assert.ok(!afterTapLabels.includes('做错了·丢垃圾桶'), '教学关点击忌口键不应判废该锅');
      const blockedShot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(shotsDir + '/tutorial-blocked.png', Buffer.from(blockedShot.data, 'base64'));
      writeFileSync(reviewDir + '02-level1-tutorial-step.png', Buffer.from(blockedShot.data, 'base64'));
    }
  }

  // 3. ?scene=detail&level=3 正式关（无任何提示）视觉对比 + 误加忌口判错丢桶 + 连续3错经营失败与重闯复位
  const dbL3 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(3) });
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=3' });
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第3关·正式")'));
  await new Promise((r) => setTimeout(r, 250));

  const formalLabels = await getLabels();
  assert.ok(formalLabels.includes('第3关·正式'), '正式关 HUD 应显示第3关·正式');
  assert.ok(formalLabels.includes('已加0勺'), '正式关辣椒油仅展示已加勺数');
  assert.ok(!formalLabels.includes('禁加'), '正式关不得出现忌口禁加角标');
  assert.ok(!formalLabels.includes('不要加·禁'), '正式关不得出现忌口禁用底字');
  assert.ok(!formalLabels.includes('待加'), '正式关不得出现待加高亮角标');
  assert.ok(!formalLabels.includes('点这里'), '正式关不得出现教学引导标签');
  assert.ok(!formalLabels.some((l) => /^此单要 [123] 勺$/.test(l)), '正式关不得提示目标辣度勺数');

  const formalShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/formal-level3.png', Buffer.from(formalShot.data, 'base64'));
  writeFileSync(reviewDir + '03-level3-formal.png', Buffer.from(formalShot.data, 'base64'));

  // 真实触控：在正式关连续 3 次误加当前订单忌口项 -> 判做错 -> 丢垃圾桶 -> 触发经营失败结算页
  for (let round = 0; round < 3; round++) {
    await resetLabels();
    await new Promise((r) => setTimeout(r, 120));
    const curLabels = await getLabels();
    const avoidId = findAvoidedIdFromLabels(curLabels);
    assert.ok(avoidId, '第 ' + (round + 1) + ' 轮未能读取订单忌口');
    const avoidRect = dbL3.ingredients.find((r) => r.id === avoidId);
    assert.ok(avoidRect, '第3关未找到忌口碟: ' + avoidId);

    await tapRect(dbL3.actions.water);
    await tapRect(dbL3.actions.noodles);
    await resetLabels();
    await tapRect(avoidRect);
    await new Promise((r) => setTimeout(r, 120));
    const spoilLabels = await getLabels();
    assert.ok(spoilLabels.includes('做错了·丢垃圾桶'), '正式关点击忌口键后必须立即判做错');
    await tapRect(dbL3.actions.trash);
    await new Promise((r) => setTimeout(r, 120));
  }

  await waitFor(() => evaluate('window.__labels && window.__labels.has("重闯本关")'));
  await new Promise((r) => setTimeout(r, 180));
  const failLabels = await getLabels();
  assert.ok(failLabels.some((l) => l.includes('经营失败')), '失败结算页应展示经营失败标题');
  assert.ok(failLabels.includes('重闯本关'), '失败结算页必须出现重闯本关按钮');

  const failShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/failed-settlement.png', Buffer.from(failShot.data, 'base64'));
  writeFileSync(reviewDir + '07-failed-settlement.png', Buffer.from(failShot.data, 'base64'));

  // 点击「重闯本关」验证复位回第 3 关开局
  await resetLabels();
  await tapRect(dbL3.settlement.retryLevelBtn);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第3关·正式") && window.__labels.has("加汤水")'));
  const retryLabels = await getLabels();
  assert.ok(retryLabels.some((l) => l.includes('已重闯第3关')), '点击重闯本关后应回到第3关并提示复位');
});

// Record painted major axes including the outline (not the hit rectangle or ears).
function watchRims() {
  const proto = CanvasRenderingContext2D.prototype;
  const ellipse = proto.ellipse, stroke = proto.stroke, begin = proto.beginPath, fillRect = proto.fillRect;
  const last = new WeakMap();
  window.rims = [];
  proto.fillRect = function (x, y, w, h) {
    if (this.canvas === document.querySelector('canvas') && x === 0 && y === 0 && w === this.canvas.width && h === this.canvas.height) {
      window.rims = [];
    }
    return fillRect.call(this, x, y, w, h);
  };
  proto.beginPath = function () {
    last.delete(this);
    return begin.call(this);
  };
  proto.ellipse = function (x, y, rx, ry, ...args) {
    if ((rx === 118 && ry === 68) || (rx === 49 && ry === 36)) last.set(this, { x, y, rx });
    return ellipse.call(this, x, y, rx, ry, ...args);
  };
  proto.stroke = function (...args) {
    const e = last.get(this);
    if (e && this.canvas === document.querySelector('canvas')) {
      const m = this.getTransform();
      const point = m.transformPoint(e);
      const width = Math.abs(m.a) * (2 * e.rx + this.lineWidth);
      if (width > 100) window.rims.push({ x: point.x, y: point.y, width });
    }
    return stroke.apply(this, args);
  };
}

async function frameDelta() {
  const c = document.querySelector('canvas');
  const read = () => c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  const a = read();
  await new Promise(resolve => setTimeout(resolve, 200));
  const b = read();
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) count++;
  }
  return count * 4 / a.length;
}

// 独立全景离屏夹具：验证 6 口砂锅横向一排全景构图 + 锅内配料像素单调递增
async function fullBenchFixture() {
  const { createKitchen, INGREDIENTS: ALL_ING } = await import('/kitchen.js');
  const { detailLayout } = await import('/layout.js');
  const { createScene } = await import('/scenes/detail.js');
  const wideBox = { left: 16, top: 108, right: 1424, bottom: 1524 };
  let seed = 93;
  const k = createKitchen({
    initialLevel: 3,
    unlockedIngredients: ALL_ING.map((i) => i.id),
    rng: () => (seed = seed * 16807 % 2147483647) / 2147483647,
  });
  k.restore({ coins: 116, potsUnlocked: 6, level: 3, unlockedIngredients: ALL_ING.map((i) => i.id) });
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 1560;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const scene = createScene();
  scene.mount({
    canvas,
    box: wideBox,
    font: '"GameFont", "PingFang SC", sans-serif',
    applyDesignTransform() {},
    store: { kitchen: k },
  });
  const advance = seconds => {
    for (let i = 0; i < Math.round(seconds * 20); i++) scene.update(0.05);
  };
  advance(16);
  const layout = detailLayout(wideBox, { ingredientIds: ALL_ING.map((i) => i.id) });
  const rect = layout.pots[0];
  const { drawClaypot } = await import('/cookware.js');
  const roi = () => {
    c.clearRect(0, 0, canvas.width, canvas.height);
    drawClaypot(c, 'sans-serif', rect, k.state.pots[0], { animTime: 0, selected: true });
    return c.getImageData(rect.x, rect.y, rect.w, rect.h).data;
  };
  const counts = [];
  function prepare(id, who, measure) {
    k.selectPot(id);
    const person = k.state.customers[who];
    k.selectCustomer(person.id);
    k.addWater(id);
    k.addNoodles(id);
    const base = measure && roi();
    const o = person.order;
    for (const item of [...o.baseRequired, ...o.extras, ...o.garnishRequired, ...Array(o.spice).fill('chili')]) {
      if (!k.addIngredient(item, id).ok) throw new Error(item);
      if (!measure) continue;
      advance(0.25);
      const pixels = roi();
      let n = 0;
      for (let j = 0; j < pixels.length; j += 4) {
        if (Math.abs(pixels[j] - base[j]) + Math.abs(pixels[j + 1] - base[j + 1]) +
            Math.abs(pixels[j + 2] - base[j + 2]) > 24) n++;
      }
      counts.push([item, n]);
    }
  }
  prepare(0, 0, true);
  k.startCook(0);
  advance(2);
  prepare(3, 1, false);
  k.startCook(3);
  prepare(4, 2, false);
  k.addWater(1);
  k.addNoodles(1);
  k.addWater(2);
  k.selectPot(0);
  k.selectCustomer(k.state.customers[0].id);
  advance(3.25);
  scene.render(c);
  return {
    visiblePotCount: layout.pots.length,
    sameYRow: new Set(layout.pots.map((p) => p.y)).size === 1,
    counts,
    png: canvas.toDataURL('image/png').split(',')[1],
  };
}

test('390px 主厨台实测、静止/沸腾帧差、横排6锅翻页与全景构图、实物交付与暂停', { timeout: 45000 }, async t => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  mkdirSync(shotsDir, { recursive: true });
  mkdirSync(reviewDir, { recursive: true });
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeLabels + ')();(' + watchRims + ')()' });
  const evaluate = async expression => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const run = fn => evaluate('(' + fn + ')()');
  const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
  const savePng = async (dir, name) => {
    const image = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(dir + '/' + name + '.png', Buffer.from(image.data, 'base64'));
  };
  const scale = 844 / 1560, dx = 195 - 360 * scale;
  const touch = async (type, x, y) => send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: x * scale + dx, y: y * scale, id: 1 }],
  });
  async function tap(r) {
    await touch('touchStart', r.x + r.w / 2, r.y + r.h / 2);
    await touch('touchEnd');
    await delay(105);
  }
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__labels?.has("加汤水")'));
  await delay(350);
  const stats = await run(measureCanvas);
  t.diagnostic('390 画布非底色 ' + stats.nonBgRatio);
  assert.ok(stats.nonBgRatio >= 0.95);

  const d = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(1) });
  const rims = await evaluate('window.rims');
  const diameters = [...d.pots, ...d.ingredients].map(r => {
    const expectedY = r.group ? (r.y + r.h * (r.h > 170 ? 0.50 : 0.45)) : (r.y + r.h * 0.45);
    const found = rims.find(m => Math.abs(m.x / 2 - dx - (r.x + r.w / 2) * scale) < 3 &&
      Math.abs(m.y / 2 - expectedY * scale) < 6);
    assert.ok(found, '未测到 ' + r.id);
    assert.ok(found.width / 2 >= (r.group ? 60 : 105), `${r.id} 外沿实测直径不足: ${(found.width / 2).toFixed(1)}px`);
    return [r.id, +(found.width / 2).toFixed(2)];
  });
  t.diagnostic('外沿直径 CSS px ' + JSON.stringify(diameters));

  // Chrome may switch rasterizers on repeated readbacks. Warm up before comparing.
  await run(frameDelta);
  const still = await run(frameDelta);
  t.diagnostic('静止 200 ms ' + still);
  assert.ok(still < 0.001, '静止帧差过大: ' + still);

  const labels = await evaluate('[...window.__labels]');
  const avoid = findAvoidedIdFromLabels(labels);
  const spice = Number(labels.find(v => /^[12]勺辣$/.test(v))[0]);

  await tap(d.pause);
  assert.ok(await evaluate('window.__labels.has("已暂停 · 点右上角继续营业")'));
  assert.equal(await run(frameDelta), 0);
  await tap(d.pause);

  // 自动派锅直煮一单（不先点锅）
  await tap(d.actions.water);
  await tap(d.actions.noodles);
  const items = ['suansun', 'muer', 'fuzhu', 'cong', ...Array(spice).fill('chili')];
  for (const id of items) if (id !== avoid) await tap(d.ingredients.find(r => r.id === id));
  await tap(d.actions.cook);
  await delay(1400);
  await savePng(shotsDir, 'cooking');
  await waitFor(() => evaluate('window.__labels.has("趁热交付")'), 10000);
  await delay(900);
  const boil = await run(frameDelta);
  t.diagnostic('沸腾 200 ms ' + boil);
  assert.ok(boil > 0.005, '沸腾动效帧差不足: ' + boil);
  await savePng(shotsDir, 'boiling');
  await savePng(reviewDir, '06-boiling-moment');

  await tap(d.actions.bowl);
  assert.ok(await evaluate('[...window.__labels].some(v => v.includes("交付给") && v.includes("成功"))'));

  // 竖屏 390px 下 6 口砂锅横向翻页验证（右翻到 4-6 号锅）
  await send('Page.navigate', { url: origin + '/?scene=detail&level=3&pots=6' });
  await waitFor(() => evaluate('window.__labels?.has("第3关·正式") && window.__labels?.has("3 号锅")'));
  await delay(220);
  const d6 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(3) });
  assert.ok(d6.potNext, '竖屏 390px 下应有横向翻页右锅键');
  for (let i = 0; i < 3; i++) await tap(d6.potNext);
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels?.has("4 号锅") && window.__labels?.has("5 号锅") && window.__labels?.has("6 号锅")'));
  await delay(200);
  await savePng(reviewDir, '04b-pots-scroll-4to6');

  // 全景 6 口砂锅同一 y 带横排 + 锅内配料像素单调递增验证
  const full = await run(fullBenchFixture);
  assert.equal(full.visiblePotCount, 6);
  assert.equal(full.sameYRow, true);
  t.diagnostic('锅内相对素粉的变化像素 ' + JSON.stringify(full.counts));
  full.counts.forEach(([, count], i) => assert.ok(count > (full.counts[i - 1]?.[1] || 0)));
  writeFileSync(shotsDir + '/six-pots.png', Buffer.from(full.png, 'base64'));
  writeFileSync(reviewDir + '04-six-pots-panoramic.png', Buffer.from(full.png, 'base64'));
});

test('配料逐步解锁视觉与触控验收（第1关配料区、锁定碟买不起/买得起、解锁后立即可用）', { timeout: 45000 }, async (t) => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  mkdirSync(shotsDir, { recursive: true });
  mkdirSync(reviewDir, { recursive: true });
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeLabels + ')()' });

  const evaluate = async (expr) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
    return result.value;
  };
  const delay = (ms) => new Promise((r) => setTimeout(r, ms));
  const savePng = async (dir, name) => {
    const img = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(dir + '/' + name + '.png', Buffer.from(img.data, 'base64'));
  };

  const scale = 844 / 1560;
  const dx = 195 - 360 * scale;
  const tap = async (r) => {
    const x = (r.x + r.w / 2) * scale + dx;
    const y = (r.y + r.h / 2) * scale;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await delay(40);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await delay(160);
  };

  const d = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(1) });
  const huashengRect = d.ingredients.find((r) => r.id === 'huasheng');
  const qingcaiRect = d.ingredients.find((r) => r.id === 'qingcai');
  assert.ok(huashengRect && qingcaiRect);

  // 1. 第 1 关开局（0 金币）：5 样可用 + 2 样锁定（花生 ¥20 / 青菜 ¥25），早期不摆一堆锁
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("¥20")'));
  await delay(280);
  const l1Labels = await evaluate('[...window.__labels]');
  for (const priceTag of ['¥20', '¥25']) {
    assert.ok(l1Labels.includes(priceTag), '第1关锁定碟缺少解锁价格标签: ' + priceTag);
  }
  assert.ok(l1Labels.includes('招牌原味'), '第1关无已解锁加菜时应显示招牌原味订单');
  assert.ok(!l1Labels.includes('可解锁'), '0 金币时不应有可解锁高亮');
  await savePng(shotsDir, 'unlock-01-level1-rack');

  // 2. 点击买不起的锁定碟（花生 ¥20）：拦截提示金币不足 + 价格，不加料
  await evaluate('window.__labels.clear()');
  await tap(huashengRect);
  await delay(120);
  const blockedLabels = await evaluate('[...window.__labels]');
  assert.ok(blockedLabels.some((l) => l.includes('金币不足') && l.includes('¥20')), '点击买不起的锁定碟应提示金币不足与价格');
  await savePng(shotsDir, 'unlock-02-unaffordable-tap');

  // 3. 金币 ¥22（?scene=detail&coins=22）：买得起花生（¥20 金锁「可解锁」）与买不起青菜（¥25 灰锁）同屏对照
  await send('Page.navigate', { url: origin + '/?scene=detail&coins=22' });
  await waitFor(() => evaluate('window.__labels && window.__labels.has("可解锁") && window.__labels.has("¥25")'));
  await delay(280);
  const affordLabels = await evaluate('[...window.__labels]');
  assert.ok(affordLabels.includes('可解锁'), '金币 ≥ ¥20 时花生应显示可解锁高亮态');
  assert.ok(affordLabels.includes('22'), 'HUD 应显示当前金币 22');
  await savePng(shotsDir, 'unlock-03-affordable-gold');
  await savePng(reviewDir, '05-lock-affordable-unaffordable');

  // 4. 点击花生（¥20）完成解锁：扣钱 22 -> 2，花生碟立即可点（无 ¥20 标签），余钱 ¥2 不足青菜（可解锁消失）
  await evaluate('window.__labels.clear()');
  await tap(huashengRect);
  await waitFor(() => evaluate('window.__labels && [...window.__labels].some((l) => l.includes("已解锁「花生」"))'));
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("¥25")'));
  const afterUnlockLabels = await evaluate('[...window.__labels]');
  assert.ok(afterUnlockLabels.includes('2'), '解锁花生 ¥20 后金币应从 22 扣至 2，实际标签: ' + JSON.stringify(afterUnlockLabels));
  assert.ok(!afterUnlockLabels.includes('¥20'), '花生解锁后不应再显示 ¥20 锁价标签');
  assert.ok(!afterUnlockLabels.includes('可解锁'), '余钱 ¥2 不足以买青菜（¥25）');
  assert.ok(afterUnlockLabels.some((l) => l.includes('已解锁「花生」') && l.includes('本关立即可点')), '应提示解锁成功并本关立即可点');
  await savePng(shotsDir, 'unlock-04-unlocked-active');
  await savePng(reviewDir, '05b-unlocked-active');
});
