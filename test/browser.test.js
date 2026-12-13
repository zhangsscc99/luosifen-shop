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
const reviewV4Dir = new URL('../docs/art-review-v4/', import.meta.url).pathname;
const reviewV5Dir = new URL('../docs/art-review-v5/', import.meta.url).pathname;
const reviewV6Dir = new URL('../docs/art-review-v6/', import.meta.url).pathname;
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
  window.__textDraws = [];
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxW) {
    const str = String(text);
    window.__labels.add(str);
    if (window.__textDraws.length < 4000) {
      const m = this.getTransform();
      const fontMatch = String(this.font).match(/(\d+(?:\.\d+)?)px/);
      const rawSize = fontMatch ? parseFloat(fontMatch[1]) : 0;
      const cssSize = rawSize * Math.abs(m.a) / (window.devicePixelRatio || 1);
      window.__textDraws.push({ text: str, rawSize, cssSize, fillStyle: String(this.fillStyle) });
    }
    return orig.call(this, text, x, y, maxW);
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
    const m = label.match(/不要[：:]?([^\s✕、/]+)/);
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
  const enterCookable = async (layoutObj) => {
    await waitFor(() => evaluate('Boolean(window.__lsfState)'));
    const st0 = await evaluate('window.__lsfState()');
    if (st0.stage === 'intro') {
      await waitFor(() => evaluate('window.__labels && window.__labels.has("跳过")'));
      await tapRect(layoutObj.intro.skipBtn);
    }
    await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
    await resetLabels();
    await new Promise((r) => setTimeout(r, 180));
  };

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

  // 2. ?scene=detail 直达第 1 关教学关（DPR 1 与 DPR 2 双验收，BRIEF-v4 第 1 单为基础粉 + 不计时 + 聚光大字气泡）
  const dbL1 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(1) });
  for (const dpr of [1, 2]) {
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: dpr, mobile: true });
    await send('Page.navigate', { url: origin + '/?scene=detail' });
    await enterCookable(dbL1);
    await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("酸笋")'));
    await new Promise((r) => setTimeout(r, 200));

    const stats = await evaluate('(' + measureCanvas + ')()');
    t.diagnostic(`Detail 教学关 DPR=${dpr}: ${stats.width}x${stats.height}, 非底色占比 ${(stats.nonBgRatio * 100).toFixed(1)}%, 色桶 ${stats.uniqueColors}`);
    assert.ok(stats.nonBgRatio >= 0.25, `Detail DPR=${dpr} 非空像素占比不足: ${stats.nonBgRatio}`);
    assert.ok(stats.uniqueColors >= 20, `Detail DPR=${dpr} 视觉色彩过于单一: ${stats.uniqueColors}`);

    const labels = await getLabels();
    for (const mustHave of ['第1关·教学', '不计时', '三样都要', '要：酸笋、腐竹、花生', '加汤水', '加米粉', '垃圾桶', '酸笋', '腐竹', '花生', '买第2口锅', '点这里加汤水']) {
      assert.ok(labels.includes(mustHave), `教学关第1单画面缺少关键元素: ${mustHave}`);
    }
    assert.ok(!labels.includes('辣椒油'), '第1关不得出现辣椒油');
    assert.ok(!labels.includes('¥20') && !labels.includes('¥25'), '第1关不得摆放锁定碟');

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shotsDir + '/' + (dpr === 2 ? 'tutorial-level1.png' : 'detail-dpr1.png'), Buffer.from(shot.data, 'base64'));
    if (dpr === 2) {
      writeFileSync(reviewDir + '01-level1-tutorial.png', Buffer.from(shot.data, 'base64'));
    }
  }

  // 2b. 第 2 关教学关：保留红叉忌口警示与辣度目标提示，验证点击忌口禁用键被安全拦截不报废
  const dbL2 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(2) });
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=2&unlock=muer,cong,chili&seed=1' });
  await enterCookable(dbL2);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第2关·教学") && window.__labels.has("辣椒油")'));
  await new Promise((r) => setTimeout(r, 180));
  const l2Labels = await getLabels();
  for (const mustHave of ['第2关·教学', '禁加', '不要加·禁']) {
    assert.ok(l2Labels.includes(mustHave), `教学关第2关缺少忌口警示元素: ${mustHave}`);
  }
  assert.ok(l2Labels.some((l) => /^此单要 [12] 勺$/.test(l)), '教学关第2关辣椒油按钮应提示 1-2 勺目标提示');

  await tapRect(dbL2.actions.water);
  await tapRect(dbL2.actions.noodles);
  await new Promise((r) => setTimeout(r, 150));
  const avoidIdL2 = findAvoidedIdFromLabels(l2Labels);
  assert.ok(avoidIdL2, '未能识别第2关首单忌口项');
  const avoidRectL2 = dbL2.ingredients.find((r) => r.id === avoidIdL2);
  assert.ok(avoidRectL2, '未找到第2关忌口配料碟: ' + avoidIdL2);
  await resetLabels();
  await tapRect(avoidRectL2);
  await new Promise((r) => setTimeout(r, 150));
  const afterTapLabels = await getLabels();
  assert.ok(afterTapLabels.some((l) => l.includes('按钮已禁用未加料')), '教学关点击忌口键未弹出禁用提示');
  assert.ok(!afterTapLabels.includes('做错了·丢垃圾桶'), '教学关点击忌口键不应判废该锅');
  const blockedShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/tutorial-blocked.png', Buffer.from(blockedShot.data, 'base64'));
  writeFileSync(reviewDir + '02-level1-tutorial-step.png', Buffer.from(blockedShot.data, 'base64'));

  // 3. ?scene=detail&level=3 正式关（无任何提示）视觉对比 + 误加忌口判错丢桶 + 连续3错经营失败与重闯复位
  const dbL3 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(3) });
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=3&unlock=muer,cong,chili&seed=1' });
  await enterCookable(dbL3);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第3关·正式")'));
  await new Promise((r) => setTimeout(r, 180));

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
    const curState = await evaluate('window.__lsfState()');
    const curLabels = await getLabels();
    const avoidId = curState.customers[0]?.order?.avoid?.[0] || findAvoidedIdFromLabels(curLabels);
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
  assert.ok(retryLabels.some((l) => l.includes('已重闯第3关') || l.includes('走过来了') || l.includes('举手点单')), '点击重闯本关后应回到第3关并复位');
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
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
  k.skipIntro();
  advance(16);
  // BRIEF-v4 将第 3 关来客间隔放宽至 25s，补齐 3 位在场顾客以完整渲染全景多锅多客构图
  while (k.state.customers.length < 3) {
    if (!k.spawnCustomer()) break;
  }
  advance(3);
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
  const d = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(1) });
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
  await delay(300);
  const stats = await run(measureCanvas);
  t.diagnostic('390 画布非底色 ' + stats.nonBgRatio);
  assert.ok(stats.nonBgRatio >= 0.95);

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

  await tap(d.pause);
  assert.ok(await evaluate('window.__labels.has("已暂停 · 点右上角继续营业")'));
  assert.equal(await run(frameDelta), 0);
  await tap(d.pause);

  // 自动派锅直煮第 1 单（三样都要：加汤 -> 加粉 -> 酸笋/腐竹/花生 -> 开火 -> 沸腾 -> 出餐碗交付）
  await tap(d.actions.water);
  await tap(d.actions.noodles);
  await tap(d.ingredients.find((r) => r.id === 'suansun'));
  await tap(d.ingredients.find((r) => r.id === 'fuzhu'));
  await tap(d.ingredients.find((r) => r.id === 'huasheng'));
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

  // 竖屏 390px 下正式关静止帧差 + 6 口砂锅横向翻页验证（右翻到 4-6 号锅）
  const d6 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(3) });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=3&pots=6' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d6.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
  await waitFor(() => evaluate('window.__labels?.has("第3关·正式") && window.__labels?.has("3 号锅")'));
  await delay(250);
  await run(frameDelta);
  // 预热 readback 后等两帧 rAF，确保 Chromium 切换软光栅后的首帧已落盘再测静止帧差
  await evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))');
  const still = await run(frameDelta);
  t.diagnostic('正式关静止 200 ms ' + still);
  assert.ok(still < 0.001, '正式关静止帧差过大: ' + still);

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

  const d = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(2) });
  const muerRect = d.ingredients.find((r) => r.id === 'muer');
  const chiliRect = d.ingredients.find((r) => r.id === 'chili');
  assert.ok(muerRect && chiliRect);

  // 1. 第 2 关开局（0 金币）：3 样基础可用 + 3 样锁定（木耳 ¥20 / 葱花 ¥22 / 辣椒油 ¥25）
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=2' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("¥20")'));
  await delay(220);
  const l2Labels = await evaluate('[...window.__labels]');
  for (const priceTag of ['¥20', '¥25']) {
    assert.ok(l2Labels.includes(priceTag), '第2关锁定碟缺少解锁价格标签: ' + priceTag);
  }
  assert.ok(!l2Labels.includes('可解锁'), '0 金币时不应有可解锁高亮');
  await savePng(shotsDir, 'unlock-01-level1-rack');

  // 2. 点击买不起的锁定碟（木耳 ¥20）：拦截提示金币不足 + 价格，不加料
  await evaluate('window.__labels.clear()');
  await tap(muerRect);
  await delay(120);
  const blockedLabels = await evaluate('[...window.__labels]');
  assert.ok(blockedLabels.some((l) => l.includes('金币不足') && l.includes('¥20')), '点击买不起的锁定碟应提示金币不足与价格');
  await savePng(shotsDir, 'unlock-02-unaffordable-tap');

  // 3. 金币 ¥22（?scene=detail&level=2&coins=22）：买得起木耳（¥20 金锁「可解锁」）与买不起辣椒油（¥25 灰锁）同屏对照
  await send('Page.navigate', { url: origin + '/?scene=detail&level=2&coins=22' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("可解锁") && window.__labels.has("¥25")'));
  await delay(220);
  const affordLabels = await evaluate('[...window.__labels]');
  assert.ok(affordLabels.includes('可解锁'), '金币 ≥ ¥20 时木耳应显示可解锁高亮态');
  assert.ok(affordLabels.includes('22'), 'HUD 应显示当前金币 22');
  await savePng(shotsDir, 'unlock-03-affordable-gold');
  await savePng(reviewDir, '05-lock-affordable-unaffordable');

  // 4. 点击木耳（¥20）完成解锁：扣钱 22 -> 2，木耳碟立即可点（无 ¥20 标签），余钱 ¥2 不足辣椒油（可解锁消失）
  await evaluate('window.__labels.clear()');
  await tap(muerRect);
  await waitFor(() => evaluate('window.__labels && [...window.__labels].some((l) => l.includes("已解锁「木耳」"))'));
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("¥25")'));
  const afterUnlockLabels = await evaluate('[...window.__labels]');
  assert.ok(afterUnlockLabels.includes('2'), '解锁木耳 ¥20 后金币应从 22 扣至 2，实际标签: ' + JSON.stringify(afterUnlockLabels));
  assert.ok(!afterUnlockLabels.includes('¥20'), '木耳解锁后不应再显示 ¥20 锁价标签');
  assert.ok(!afterUnlockLabels.includes('可解锁'), '余钱 ¥2 不足以买辣椒油（¥25）');
  assert.ok(afterUnlockLabels.some((l) => l.includes('已解锁「木耳」') && l.includes('本关立即可点')), '应提示解锁成功并本关立即可点');
  await savePng(shotsDir, 'unlock-04-unlocked-active');
  await savePng(reviewDir, '05b-unlocked-active');
});

test('BRIEF-v4 视觉与交互总验收（聚光亮度≥1.6×、大字高对比气泡≥0.06W、120ms抖动≥3%且静止区<0.5%、第3单倒计时引入、4张评审截图）', { timeout: 60000 }, async (t) => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  mkdirSync(shotsDir, { recursive: true });
  mkdirSync(reviewV4Dir, { recursive: true });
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
  const saveV4 = async (name) => {
    const img = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(reviewV4Dir + name + '.png', Buffer.from(img.data, 'base64'));
  };

  const cssW = 390;
  const cssH = 844;
  const dpr = 2;
  const scale = cssH / 1560;
  const dx = cssW / 2 - 360 * scale;

  const toCanvasRect = (r) => ({
    x: Math.max(0, Math.round((r.x * scale + dx) * dpr)),
    y: Math.max(0, Math.round(r.y * scale * dpr)),
    w: Math.max(1, Math.round(r.w * scale * dpr)),
    h: Math.max(1, Math.round(r.h * scale * dpr)),
  });

  const tap = async (r) => {
    const x = (r.x + r.w / 2) * scale + dx;
    const y = (r.y + r.h / 2) * scale;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await delay(40);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await delay(140);
  };

  // 采样聚光亮度（目标区 vs 其余全部区域）与 120ms 连续两帧差异（目标区 vs 静止区）
  const measureSpotlightAndWiggle = async (targetDesignRect, stillDesignRect) => {
    const tr = toCanvasRect(targetDesignRect);
    const sr = toCanvasRect(stillDesignRect);
    return evaluate(`(async () => {
      const c = document.querySelector('canvas');
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;
      const tr = ${JSON.stringify(tr)};
      const sr = ${JSON.stringify(sr)};

      const read = () => ctx.getImageData(0, 0, W, H).data;
      // 预热一次读取，避免首帧光栅化切换
      read();
      await new Promise((r) => setTimeout(r, 40));
      const a = read();
      await new Promise((r) => setTimeout(r, 120));
      const b = read();

      let targetLumSum = 0, targetCount = 0;
      let otherLumSum = 0, otherCount = 0;
      let targetDiff = 0, stillDiff = 0, stillCount = 0;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const lum = 0.2126 * a[i] + 0.7152 * a[i + 1] + 0.0722 * a[i + 2];
          const inTarget = x >= tr.x && x < tr.x + tr.w && y >= tr.y && y < tr.y + tr.h;
          const inStill = x >= sr.x && x < sr.x + sr.w && y >= sr.y && y < sr.y + sr.h;
          const delta = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
          if (inTarget) {
            targetLumSum += lum;
            targetCount++;
            if (delta > 24) targetDiff++;
          } else {
            otherLumSum += lum;
            otherCount++;
          }
          if (inStill) {
            stillCount++;
            if (delta > 24) stillDiff++;
          }
        }
      }
      return {
        targetAvgLum: targetLumSum / Math.max(1, targetCount),
        otherAvgLum: otherLumSum / Math.max(1, otherCount),
        lumRatio: (targetLumSum / Math.max(1, targetCount)) / Math.max(1, otherLumSum / Math.max(1, otherCount)),
        targetDiffRatio: targetDiff / Math.max(1, targetCount),
        stillDiffRatio: stillDiff / Math.max(1, stillCount),
      };
    })()`);
  };

  // 采样大字气泡文字的实绘字号（CSS px）与像素对比度
  const measureBubbleDraw = async (expectedText) => {
    return evaluate(`(() => {
      const draws = (window.__textDraws || []).filter((d) => d.text === ${JSON.stringify(expectedText)});
      const last = draws[draws.length - 1] || null;
      return last;
    })()`);
  };

  // 1. 打开 ?scene=detail（第 1 关第 1 单三样都要：仅 1 位顾客、1 锅 3 碟、不计时、聚光指向「加汤水」）
  const d1 = detailLayout(FALLBACK_DETAIL, { ingredientIds: ['suansun', 'fuzhu', 'huasheng'] });
  await send('Emulation.setDeviceMetricsOverride', { width: cssW, height: cssH, deviceScaleFactor: dpr, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d1.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 10000);
  await evaluate('window.__labels.clear(); window.__textDraws.length = 0');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("点这里加汤水") && window.__labels.has("不计时")'));
  await delay(220);

  const l1Labels = await evaluate('[...window.__labels]');
  assert.ok(l1Labels.includes('不计时'), '第 1 单 HUD 应显示灰色不计时状态');
  assert.ok(!l1Labels.some((l) => /^\d+s$/.test(l)), '第 1 单不得显示倒计时秒数');
  assert.ok(!l1Labels.includes('点餐中'), '教学关串行队列=1，不得出现多余占位顾客');
  assert.ok(l1Labels.includes('三样都要'), '第 1 单应正面写明三样都要');

  const waterCheck = await measureSpotlightAndWiggle(d1.actions.water, { x: 420, y: 240, w: 240, h: 180 });
  const waterBubble = await measureBubbleDraw('点这里加汤水');
  t.diagnostic(`步骤1(加汤水) 聚光亮度比=${waterCheck.lumRatio.toFixed(2)}x (目标${waterCheck.targetAvgLum.toFixed(1)} vs 其余${waterCheck.otherAvgLum.toFixed(1)}), 目标120ms差=${(waterCheck.targetDiffRatio * 100).toFixed(1)}%, 静止区差=${(waterCheck.stillDiffRatio * 100).toFixed(2)}%, 气泡CSS字号=${waterBubble?.cssSize?.toFixed(1)}px`);
  assert.ok(waterCheck.lumRatio >= 1.6, `加汤水聚光亮度比不足 1.6x: ${waterCheck.lumRatio.toFixed(2)}`);
  assert.ok(waterCheck.targetDiffRatio >= 0.03, `加汤水目标区 120ms 抖动帧差不足 3%: ${(waterCheck.targetDiffRatio * 100).toFixed(2)}%`);
  assert.ok(waterCheck.stillDiffRatio < 0.005, `静止区 120ms 帧差超过 0.5%: ${(waterCheck.stillDiffRatio * 100).toFixed(2)}%`);
  assert.ok(waterBubble && waterBubble.cssSize >= cssW * 0.06, `气泡字号不足屏宽 6% (${cssW * 0.06}px): ${waterBubble?.cssSize}`);

  // 截图 1：第 1 单基础粉（串行 1 位顾客 + 不计时 + 聚光指引加汤水）
  await saveV4('01-order1-basic-bowl');

  // 推进到第 1 单第 3 步（聚光指向「酸笋」配料碟 + 大字气泡「点「酸笋」加料」），再次测量聚光 + 气泡 + 抖动并拍图 2
  await evaluate('window.__textDraws.length = 0');
  await tap(d1.actions.water);
  await tap(d1.actions.noodles);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("点「酸笋」加料")'));
  await delay(180);

  const suansunRect = d1.ingredients.find((r) => r.id === 'suansun');
  const dishCheck = await measureSpotlightAndWiggle(suansunRect, { x: 480, y: 1340, w: 200, h: 160 });
  const dishBubble = await measureBubbleDraw('点「酸笋」加料');
  t.diagnostic(`步骤3(酸笋碟) 聚光亮度比=${dishCheck.lumRatio.toFixed(2)}x, 目标120ms差=${(dishCheck.targetDiffRatio * 100).toFixed(1)}%, 静止区差=${(dishCheck.stillDiffRatio * 100).toFixed(2)}%, 气泡CSS字号=${dishBubble?.cssSize?.toFixed(1)}px`);
  assert.ok(dishCheck.lumRatio >= 1.6, `酸笋碟聚光亮度比不足 1.6x: ${dishCheck.lumRatio.toFixed(2)}`);
  assert.ok(dishCheck.targetDiffRatio >= 0.03, `酸笋碟目标区 120ms 抖动帧差不足 3%: ${(dishCheck.targetDiffRatio * 100).toFixed(2)}%`);
  assert.ok(dishCheck.stillDiffRatio < 0.005, `静止区 120ms 帧差超过 0.5%: ${(dishCheck.stillDiffRatio * 100).toFixed(2)}%`);
  assert.ok(dishBubble && dishBubble.cssSize >= cssW * 0.06, `酸笋气泡字号不足屏宽 6%: ${dishBubble?.cssSize}`);

  // 截图 2：聚光大字气泡引导（高亮配料碟 + 周围压暗 + 大字高对比气泡）
  await saveV4('02-spotlight-bubble-guide');

  // 2. 完成第 1 单（三样都要） -> 迎来第 2 单（要：酸笋、花生 / 不要：腐竹，仍不计时） -> 完成第 2 单 -> 迎来第 3 单倒计时引入瞬间！
  await tap(suansunRect);
  await tap(d1.ingredients.find((r) => r.id === 'fuzhu'));
  await tap(d1.ingredients.find((r) => r.id === 'huasheng'));
  await tap(d1.actions.cook);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("趁热交付")'), 9000);
  await tap(d1.actions.bowl);

  // 等待第 2 单到场并完成入店报单演出（少一样：不要腐竹，仍不计时）
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers.length === 1 && window.__lsfState().stage === "cookable"'), 9000);
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("不要：腐竹") && window.__labels.has("点这里加汤水")'), 6000);
  const o2Labels = await evaluate('[...window.__labels]');
  assert.ok(o2Labels.includes('不计时'), '第 2 单应仍处于不计时状态');
  assert.ok(!o2Labels.some((l) => /^\d+s$/.test(l)), '第 2 单不得提前显示倒计时');
  assert.ok(o2Labels.includes('要：酸笋、花生'), '第 2 单必须正面列出要：酸笋、花生');

  await tap(d1.actions.water);
  await tap(d1.actions.noodles);
  await tap(d1.ingredients.find((r) => r.id === 'suansun'));
  await tap(d1.ingredients.find((r) => r.id === 'huasheng'));
  await tap(d1.actions.cook);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("趁热交付")'), 9000);
  await tap(d1.actions.bowl);

  // 等待第 3 单到场并完成入店报单演出：倒计时正式激活 + 一次性明确提示 + 要：腐竹、花生 / 不要：酸笋！
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers.length === 1 && window.__lsfState().stage === "cookable"'), 9000);
  await evaluate('window.__labels.clear()');
  await waitFor(
    () => evaluate('window.__labels && [...window.__labels].some((l) => l.includes("从现在开始有倒计时了"))'),
    6000
  );
  await delay(180);
  const o3Labels = await evaluate('[...window.__labels]');
  assert.ok(o3Labels.some((l) => l.includes('从现在开始有倒计时了')), '第 3 单必须弹出一次性倒计时引入提示');
  assert.ok(o3Labels.some((l) => /^\d+s$/.test(l)), '第 3 单 HUD 计时槽必须从不计时切换为激活倒计时');
  assert.ok(!o3Labels.includes('不计时'), '第 3 单激活后不得再显示不计时');
  assert.ok(o3Labels.includes('要：腐竹、花生') && o3Labels.includes('不要：酸笋'), '第 3 单应正反写清要与不要');

  // 截图 3：第 3 单引入倒计时瞬间（HUD 计时激活 + 顶部一次性提示条 + 少一样订单卡）
  await saveV4('03-order3-timer-intro');

  // 3. 正式关（第 3 关）多人排队对照截图：导航至 ?scene=detail&level=3&pots=4&customers=3&unlock=muer,cong,chili&seed=1
  const d3 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(3) });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=3&pots=4&customers=3&unlock=muer,cong,chili&seed=1' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d3.intro.skipBtn);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable" && window.__lsfState().customers.every(c => c.entrance?.stage === "cookable")'), 10000);
  await evaluate('window.__labels.clear()');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第3关·正式") && [...window.__labels].some((l) => /^\\d+s$/.test(l))'));
  await delay(200);
  const l3Labels = await evaluate('[...window.__labels]');
  assert.ok(l3Labels.includes('第3关·正式'));
  assert.ok(l3Labels.some((l) => /^\d+s$/.test(l)), '正式关全程激活倒计时');
  assert.ok(!l3Labels.includes('点这里加汤水'), '正式关不得出现教学引导气泡');

  // 截图 4：正式关多人排队对照
  await saveV4('04-formal-multi-queue');
});

test('BRIEF-v5 先演再玩端到端验收（开场介绍只播一次、跳过按钮合规、walk-in 连续帧差≥3%、分步 reveal 与操作拦截、真聚光压暗≥1.6×、≥5张截图）', { timeout: 60000 }, async (t) => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  mkdirSync(reviewV5Dir, { recursive: true });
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
  const saveV5 = async (name) => {
    const img = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(reviewV5Dir + name + '.png', Buffer.from(img.data, 'base64'));
  };

  const cssW = 390;
  const cssH = 844;
  const dpr = 2;
  const scale = cssH / 1560;
  const dx = cssW / 2 - 360 * scale;

  const toCanvasRect = (r) => ({
    x: Math.max(0, Math.round((r.x * scale + dx) * dpr)),
    y: Math.max(0, Math.round(r.y * scale * dpr)),
    w: Math.max(1, Math.round(r.w * scale * dpr)),
    h: Math.max(1, Math.round(r.h * scale * dpr)),
  });

  const tap = async (r, waitMs = 100) => {
    const x = (r.x + r.w / 2) * scale + dx;
    const y = (r.y + r.h / 2) * scale;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await delay(30);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    if (waitMs > 0) await delay(waitMs);
  };

  const measureWalkFrameDelta = async (intervalMs = 180) => {
    return evaluate(`(async () => {
      const c = document.querySelector('canvas');
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;
      const read = () => ctx.getImageData(0, 0, W, H).data;
      const a = read();
      await new Promise((r) => setTimeout(r, ${intervalMs}));
      const b = read();
      let diff = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 24) diff++;
      }
      return diff * 4 / a.length;
    })()`);
  };

  const measureTrueSpotlight = async (targetDesignRect) => {
    const tr = toCanvasRect(targetDesignRect);
    return evaluate(`(() => {
      const c = document.querySelector('canvas');
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;
      const tr = ${JSON.stringify(tr)};
      const data = ctx.getImageData(0, 0, W, H).data;
      let targetSum = 0, targetN = 0;
      let otherSum = 0, otherN = 0;
      let topSum = 0, topN = 0;
      const topCutY = Math.round(H * 0.13);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const lum = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          const inTarget = x >= tr.x && x < tr.x + tr.w && y >= tr.y && y < tr.y + tr.h;
          if (inTarget) {
            targetSum += lum;
            targetN++;
          } else {
            otherSum += lum;
            otherN++;
            if (y < topCutY) {
              topSum += lum;
              topN++;
            }
          }
        }
      }
      const targetAvg = targetSum / Math.max(1, targetN);
      const otherAvg = otherSum / Math.max(1, otherN);
      const topAvg = topSum / Math.max(1, topN);
      return {
        targetAvg,
        otherAvg,
        topAvg,
        lumRatio: targetAvg / Math.max(1, otherAvg),
      };
    })()`);
  };

  const d1 = detailLayout(FALLBACK_DETAIL, { ingredientIds: ['suansun', 'fuzhu', 'huasheng'] });

  // 1. 首次进入 ?scene=detail：初始阶段必须为 intro，大字气泡 ≥ 屏宽 0.06，跳过按钮 ≥88×88 在安全区内
  await send('Emulation.setDeviceMetricsOverride', { width: cssW, height: cssH, deviceScaleFactor: dpr, mobile: true });
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过") && window.__labels?.has("你是这家螺蛳粉店的主厨！")'));
  await delay(180);

  const introState = await evaluate('window.__lsfState()');
  assert.equal(introState.stage, 'intro', '首次进入详情页初始阶段必须是 intro');
  assert.equal(introState.introPlayCount, 1);
  assert.ok(d1.intro.skipBtn.w >= 88 && d1.intro.skipBtn.h >= 88, '跳过按钮命中区必须 ≥ 88×88');

  const introDraw = await evaluate(`(() => {
    const draws = (window.__textDraws || []).filter((d) => d.text === "你是这家螺蛳粉店的主厨！");
    return draws[draws.length - 1] || null;
  })()`);
  assert.ok(introDraw && introDraw.cssSize >= cssW * 0.06, `开场介绍大字气泡字号不足 0.06W: ${introDraw?.cssSize}`);
  t.diagnostic(`开场介绍主文案 CSS 字号=${introDraw.cssSize.toFixed(1)}px (≥${(cssW * 0.06).toFixed(1)}px)`);

  // 截图 1：开场介绍
  await saveV5('01-intro-opening');

  // 点击「下一步」验证可逐条推进，再点「跳过」进入 customer_walk_in（绝不直接跳 cookable）
  await tap(d1.intro.nextBtn, 120);
  const step2State = await evaluate('window.__lsfState()');
  assert.equal(step2State.stage, 'intro');
  assert.equal(step2State.introStep, 1, '点下一步应推进到第 2 条开场介绍');

  await tap(d1.intro.skipBtn, 40);
  const afterSkip = await evaluate('window.__lsfState()');
  assert.equal(afterSkip.stage, 'customer_walk_in', '点跳过后必须进入 customer_walk_in，绝不直接跳 cookable');
  assert.equal(afterSkip.introSeen, true);

  // 2. walk-in 期间：测连续帧差 ≥ 3%、拍客人走到一半截图、验证点击操作被拦截
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers[0]?.entrance?.walkProgress >= 0.22'), 3000);
  const walkMidState = await evaluate('window.__lsfState()');
  assert.equal(walkMidState.stage, 'customer_walk_in');
  const walkDiff = await measureWalkFrameDelta(180);
  t.diagnostic(`walk-in 180ms 连续帧差=${(walkDiff * 100).toFixed(2)}% (≥3%), 水平总位移=${walkMidState.customers[0].drawPose.displacement.toFixed(1)}px, 时长=${walkMidState.customers[0].entrance.walkDuration}s`);
  assert.ok(walkDiff >= 0.03, `walk-in 期间连续两帧像素差异不足 3%: ${(walkDiff * 100).toFixed(2)}%`);
  assert.ok(walkMidState.customers[0].drawPose.displacement >= 720 * 0.20);
  assert.ok(walkMidState.customers[0].entrance.walkDuration >= 0.6);

  // 截图 2：客人走到一半
  await saveV5('02-customer-walk-in');

  // walk-in 期间点击「加汤水」必须被拦截
  await tap(d1.actions.water, 40);
  const blockedDuringWalk = await evaluate('window.__lsfState()');
  assert.ok(blockedDuringWalk.notice.includes('先听听客人要什么'), 'walk-in 期间操作必须被拦截并提示');

  // 3. order_reveal 期间：抓中间态 + 抓报单气泡 + 验证分步间隔 ≥ 150ms
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "order_reveal" && window.__lsfState().customers[0]?.entrance?.revealStep >= 1'), 4000);
  // 截图 3：订单 reveal 中间态（尚未出完整报单）
  await saveV5('03-order-reveal-mid');

  // reveal 未完成时点击「加汤水」拦截
  await tap(d1.actions.water, 30);
  const blockedDuringReveal = await evaluate('window.__lsfState()');
  assert.ok(blockedDuringReveal.notice.includes('先听听客人要什么') || blockedDuringReveal.stage === 'cookable');

  // 等待报单气泡出现并拍截图 4
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers[0]?.entrance?.calloutVisible === true'), 4000);
  await saveV5('04-order-callout-bubble');

  // 4. 等待进入 cookable：验证 reveal 步数 ≥ 2、间隔 ≥ 150ms、演出不消耗计时、聚光全屏压暗亮度比 ≥ 1.6×
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 5000);
  await delay(200);
  const cookableState = await evaluate('window.__lsfState()');
  const stamps = cookableState.customers[0].entrance.revealTimestamps;
  assert.ok(stamps.length >= 2, `订单 reveal 步数不足 2: ${stamps.length}`);
  for (let i = 1; i < stamps.length; i++) {
    const gap = +(stamps[i] - stamps[i - 1]).toFixed(4);
    assert.ok(gap >= 0.15 - 1e-6, `浏览器实测 reveal 间隔 ${gap}s 不足 150ms`);
  }
  assert.equal(cookableState.timeLeft, 180, '演出期间绝不可消耗倒计时');

  const spotWater = await measureTrueSpotlight(d1.actions.water);
  t.diagnostic(`真聚光(加汤水) 亮度比=${spotWater.lumRatio.toFixed(2)}x (目标${spotWater.targetAvg.toFixed(1)} vs 其余${spotWater.otherAvg.toFixed(1)}, 顶部压暗均亮=${spotWater.topAvg.toFixed(1)})`);
  assert.ok(spotWater.lumRatio >= 1.6, `聚光阶段目标区平均亮度不足其他区×1.6: ${spotWater.lumRatio.toFixed(2)}x`);
  assert.ok(spotWater.topAvg < spotWater.targetAvg * 0.6, `顶部非目标区也应被压暗: top=${spotWater.topAvg.toFixed(1)} vs target=${spotWater.targetAvg.toFixed(1)}`);

  // 截图 5：聚光压暗（加汤水）
  await saveV5('05-spotlight-dim');

  // 推进到第 3 步（酸笋碟）再拍一张聚光压暗对照（验证不再有旧版巨型不透明大黄块）
  await tap(d1.actions.water, 120);
  await tap(d1.actions.noodles, 140);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("点「酸笋」加料")'), 4000);
  await delay(140);
  const suansunRect = d1.ingredients.find((r) => r.id === 'suansun');
  const spotDish = await measureTrueSpotlight(suansunRect);
  t.diagnostic(`真聚光(酸笋碟) 亮度比=${spotDish.lumRatio.toFixed(2)}x (目标${spotDish.targetAvg.toFixed(1)} vs 其余${spotDish.otherAvg.toFixed(1)})`);
  assert.ok(spotDish.lumRatio >= 1.6, `酸笋碟聚光亮度比不足 1.6x: ${spotDish.lumRatio.toFixed(2)}x`);
  await saveV5('06-spotlight-dish-dim');

  // 5. 同实例从详情页切回 Feed 再再次进入详情页：intro 只播一次，不再重播
  await evaluate('window.__labels.clear(); window.__lsfSwitchScene("feed")');
  await waitFor(() => evaluate('window.__labels && window.__labels.has("螺蛳粉小店")'), 4000);
  await evaluate('window.__labels.clear(); window.__lsfSwitchScene("detail")');
  await delay(260);
  const reenterState = await evaluate('window.__lsfState()');
  const reenterLabels = await evaluate('[...window.__labels]');
  assert.equal(reenterState.introPlayCount, 1, '再次进入详情页 introPlayCount 必须保持为 1');
  assert.notEqual(reenterState.stage, 'intro', '再次进入详情页不得重播 intro');
  assert.ok(!reenterLabels.includes('跳过'), '再次进入详情页不得再出现开场跳过按钮');

  // 6. 第 2 关（含红叉忌口项）报单气泡截图对照
  const d2 = detailLayout(FALLBACK_DETAIL, { ingredientIds: visibleIdsForLevel(2) });
  await send('Page.navigate', { url: origin + '/?scene=detail&level=2&unlock=muer,cong,chili&seed=1' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d2.intro.skipBtn, 40);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers[0]?.entrance?.calloutVisible === true'), 5000);
  await saveV5('07-reveal-avoid-redcross');
});

test('BRIEF-v6 端到端视觉与交互验收（1锅3碟无锁定、全加订单、少一样订单、买锅与解锁配菜界面，截图存 docs/art-review-v6/）', { timeout: 60000 }, async (t) => {
  const origin = await serveApp(t);
  const send = await launchChrome(t);
  mkdirSync(reviewV6Dir, { recursive: true });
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
  const saveV6 = async (name) => {
    const img = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(reviewV6Dir + name + '.png', Buffer.from(img.data, 'base64'));
  };

  const cssW = 390;
  const cssH = 844;
  const dpr = 2;
  const scale = cssH / 1560;
  const dx = cssW / 2 - 360 * scale;
  const tap = async (r, waitMs = 130) => {
    const x = (r.x + r.w / 2) * scale + dx;
    const y = (r.y + r.h / 2) * scale;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
    await delay(35);
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    if (waitMs > 0) await delay(waitMs);
  };

  const d1 = detailLayout(FALLBACK_DETAIL, { ingredientIds: ['suansun', 'fuzhu', 'huasheng'] });
  await send('Emulation.setDeviceMetricsOverride', { width: cssW, height: cssH, deviceScaleFactor: dpr, mobile: true });

  // 1. 打开 ?scene=detail（第 1 关第 1 单：全加「三样都要」）
  await send('Page.navigate', { url: origin + '/?scene=detail' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d1.intro.skipBtn, 40);

  // 等待报单气泡完整出现，拍截图 2：全加订单（「三样都要」+「要：酸笋、腐竹、花生」+ 完整报单气泡）
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers[0]?.entrance?.calloutVisible === true'), 6000);
  await delay(120);
  const st1 = await evaluate('window.__lsfState()');
  assert.equal(st1.pots.length, 1, '第 1 关开局 pots.length 必须 === 1');
  assert.equal(st1.visibleIngredients.length, 3, '第 1 关可见配菜必须 === 3');
  assert.deepEqual(st1.visibleIngredients, ['suansun', 'fuzhu', 'huasheng']);
  assert.deepEqual(st1.customers[0].order.required, ['suansun', 'fuzhu', 'huasheng']);
  assert.deepEqual(st1.customers[0].order.avoid, []);
  const allThreeLabels = await evaluate('[...window.__labels]');
  assert.ok(allThreeLabels.includes('三样都要'), '全加订单卡必须写明「三样都要」');
  assert.ok(allThreeLabels.includes('要：酸笋、腐竹、花生'), '全加订单卡必须列出三样配菜');
  await saveV6('02-order-all-three');

  // 进入 cookable 后轻点暂停键（移除聚光压暗）拍摄清晰全亮主厨台：1 口砂锅 + 2 空灶位购买位 + 3 样固定配菜碟无锁定碟
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().stage === "cookable"'), 6000);
  await evaluate('window.__labels.clear()');
  await tap(d1.pause, 160);
  const benchLabels = await evaluate('[...window.__labels]');
  for (const must of ['1 号锅', '买第2口锅', '3 号空位', '酸笋', '腐竹', '花生', '三样都要', '要：酸笋、腐竹、花生']) {
    assert.ok(benchLabels.includes(must), '1锅3碟主厨台缺少关键标识: ' + must);
  }
  assert.ok(!benchLabels.includes('辣椒油') && !benchLabels.includes('木耳'), '第1关不得出现其它配料或辣度');
  await saveV6('01-level1-1pot-3dishes');
  await tap(d1.pause, 120);

  // 2. 真实打开第 1 关第 2 单（少一样订单：要：酸笋、花生 / 不要：腐竹）
  await send('Page.navigate', { url: origin + '/?scene=detail&order=2' });
  await waitFor(() => evaluate('window.__lsfState && window.__labels?.has("跳过")'));
  await tap(d1.intro.skipBtn, 40);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().customers[0]?.entrance?.calloutVisible === true'), 6000);
  await delay(120);
  const st2 = await evaluate('window.__lsfState()');
  assert.deepEqual(st2.customers[0].order.required, ['suansun', 'huasheng']);
  assert.deepEqual(st2.customers[0].order.avoid, ['fuzhu']);
  const missLabels = await evaluate('[...window.__labels]');
  assert.ok(missLabels.includes('要：酸笋、花生'), '少一样订单卡必须正面写明「要：酸笋、花生」');
  assert.ok(missLabels.includes('不要：腐竹'), '少一样订单卡必须反面写明「不要：腐竹」');
  await saveV6('03-order-missing-one');

  // 3. 第 1 关打完结算商店（买锅 + 解锁新配菜界面），验证真实点击买第 2 口锅与解锁木耳
  await send('Page.navigate', { url: origin + '/?scene=detail&shop=1&coins=160' });
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().phase === "settlement" && window.__labels?.has("买第2口锅")'), 6000);
  await delay(180);
  const shopLabels = await evaluate('[...window.__labels]');
  assert.ok(shopLabels.includes('买第2口锅'), '买锅界面必须显示「买第2口锅」');
  assert.ok(shopLabels.includes('花费 ¥45'), '买第2口锅应显示亲民价格 ¥45');
  assert.ok(shopLabels.some((l) => l.includes('解锁新配菜：木耳')), '结算商店应显示首个可解锁配菜木耳');
  await saveV6('04-shop-buy-pot');

  // 点击买第 2 口锅（¥45）+ 点击解锁木耳（¥20）+ 进入第 2 关验证实景生效
  await tap(d1.settlement.buyPotBtn, 160);
  await tap(d1.settlement.unlockIngBtn, 160);
  const afterBuy = await evaluate('window.__lsfState()');
  assert.equal(afterBuy.pots.length, 2, '购买后应拥有 2 口砂锅');
  assert.equal(afterBuy.coins, 160 - 45 - 20, '买锅 ¥45 + 解锁木耳 ¥20 后余额应为 ¥95');
  assert.ok(afterBuy.unlockedIngredients.includes('muer'), '解锁后木耳应进入已解锁列表');
  t.diagnostic(`v6 实测：开局 pots=${st1.pots.length}, L1 固定配菜=${st1.visibleIngredients.join('/')}, 买第2口锅(-¥45)+解锁木耳(-¥20)后 pots=${afterBuy.pots.length}, 余额=¥${afterBuy.coins}`);

  await tap(d1.settlement.nextLevelBtn, 180);
  await waitFor(() => evaluate('window.__lsfState && window.__lsfState().level === 2 && window.__lsfState().stage === "cookable"'), 10000);
  await delay(160);
  await saveV6('05-after-buy-pot2-level2');
});
