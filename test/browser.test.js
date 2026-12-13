import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchChrome } from '../qa/chrome.js';
import { detailLayout, feedLayout, FALLBACK_DETAIL, FALLBACK_FEED } from '../layout.js';
import { INGREDIENTS } from '../kitchen.js';

const shotsDir = '/tmp/lsf-shots';
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  ttf: 'font/ttf',
};

const NAME_TO_ID = Object.fromEntries(INGREDIENTS.map((i) => [i.name, i.id]));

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
  const db = detailLayout(FALLBACK_DETAIL);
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
    for (const mustHave of ['第1关·教学', '加汤水', '加米粉', '垃圾桶', '酸笋', '木耳', '螺蛳肉', '猪脚', '鸭掌', '辣椒油', '买新砂锅', '禁加', '不要加·禁']) {
      assert.ok(labels.includes(mustHave), `教学关画面缺少关键元素: ${mustHave}`);
    }
    assert.ok(labels.some((l) => /^此单要 [123] 勺$/.test(l)), '教学关辣椒油按钮缺少「此单要 X 勺」目标提示');

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shotsDir + '/' + (dpr === 2 ? 'tutorial-level1.png' : 'detail-dpr1.png'), Buffer.from(shot.data, 'base64'));

    // DPR=2 下真实触控演示：加汤水 -> 加米粉 -> 点击教学关忌口禁用键，验证拦截不报废
    if (dpr === 2) {
      await tapRect(db.actions.water);
      await tapRect(db.actions.noodles);
      await new Promise((r) => setTimeout(r, 150));
      const avoidId = findAvoidedIdFromLabels(labels);
      assert.ok(avoidId, '未能识别首单忌口项');
      const avoidRect = db.ingredients.find((r) => r.id === avoidId);
      await resetLabels();
      await tapRect(avoidRect);
      await new Promise((r) => setTimeout(r, 150));
      const afterTapLabels = await getLabels();
      assert.ok(afterTapLabels.some((l) => l.includes('按钮已禁用未加料')), '教学关点击忌口键未弹出禁用提示');
      assert.ok(!afterTapLabels.includes('做错了·丢垃圾桶'), '教学关点击忌口键不应判废该锅');
      const blockedShot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(shotsDir + '/tutorial-blocked.png', Buffer.from(blockedShot.data, 'base64'));
    }
  }

  // 3. ?scene=detail&level=3 正式关（无任何提示）视觉对比 + 误加忌口判错丢桶 + 连续3错经营失败与重闯复位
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
  assert.ok(!formalLabels.some((l) => /^此单要 [123] 勺$/.test(l)), '正式关不得提示目标辣度勺数');

  const formalShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/formal-level3.png', Buffer.from(formalShot.data, 'base64'));

  // 真实触控：在正式关连续 3 次误加当前订单忌口项 -> 判做错 -> 丢垃圾桶 -> 触发经营失败结算页
  for (let round = 0; round < 3; round++) {
    await resetLabels();
    await new Promise((r) => setTimeout(r, 120));
    const curLabels = await getLabels();
    const avoidId = findAvoidedIdFromLabels(curLabels);
    assert.ok(avoidId, '第 ' + (round + 1) + ' 轮未能读取订单忌口');
    const avoidRect = db.ingredients.find((r) => r.id === avoidId);

    await tapRect(db.actions.water);
    await tapRect(db.actions.noodles);
    await resetLabels();
    await tapRect(avoidRect);
    await new Promise((r) => setTimeout(r, 120));
    const spoilLabels = await getLabels();
    assert.ok(spoilLabels.includes('做错了·丢垃圾桶'), '正式关点击忌口键后必须立即判做错');
    await tapRect(db.actions.trash);
    await new Promise((r) => setTimeout(r, 120));
  }

  await waitFor(() => evaluate('window.__labels && window.__labels.has("重闯本关")'));
  await new Promise((r) => setTimeout(r, 180));
  const failLabels = await getLabels();
  assert.ok(failLabels.some((l) => l.includes('经营失败')), '失败结算页应展示经营失败标题');
  assert.ok(failLabels.includes('重闯本关'), '失败结算页必须出现重闯本关按钮');

  const failShot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(shotsDir + '/failed-settlement.png', Buffer.from(failShot.data, 'base64'));

  // 点击「重闯本关」验证复位回第 3 关开局
  await resetLabels();
  await tapRect(db.settlement.retryLevelBtn);
  await waitFor(() => evaluate('window.__labels && window.__labels.has("第3关·正式") && window.__labels.has("加汤水")'));
  const retryLabels = await getLabels();
  assert.ok(retryLabels.some((l) => l.includes('已重闯第3关')), '点击重闯本关后应回到第3关并提示复位');
});
