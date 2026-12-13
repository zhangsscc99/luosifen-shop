import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchChrome } from '../qa/chrome.js';
import { detailLayout, feedLayout, FALLBACK_DETAIL, FALLBACK_FEED } from '../layout.js';

const shotsDir = '/tmp/lsf-shots';
const mime = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  ttf: 'font/ttf',
};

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
  for (let i = 0; i < data.length; i += 16) { // 每 4 像素采样一次，快速且准确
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

test('dev-only 浏览器入口（/?scene=detail 与默认 Feed）画布非空像素占比与交互截图验收', { timeout: 60000 }, async (t) => {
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

  const tapDesign = async (x, y) => {
    const cx = x / 2;
    const cy = y / 2;
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] });
    await new Promise((r) => setTimeout(r, 40));
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await new Promise((r) => setTimeout(r, 120));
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
  await tapDesign(fb.actionBtn.x + fb.actionBtn.w / 2, fb.actionBtn.y + fb.actionBtn.h / 2);
  const feedLabels = await evaluate('[...window.__labels]');
  assert.ok(feedLabels.some((l) => l.includes('加柳州米粉')), 'Feed 单击后未推进步骤');

  // 2. ?scene=detail 直达详情页（DPR 1 与 DPR 2 双验收）
  for (const dpr of [1, 2]) {
    await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: dpr, mobile: true });
    await send('Page.navigate', { url: origin + '/?scene=detail' });
    await waitFor(() => evaluate('window.__labels && window.__labels.has("加汤水") && window.__labels.has("辣椒油")'));
    await new Promise((r) => setTimeout(r, 250));

    const stats = await evaluate('(' + measureCanvas + ')()');
    t.diagnostic(`Detail DPR=${dpr}: ${stats.width}x${stats.height}, 非底色占比 ${(stats.nonBgRatio * 100).toFixed(1)}%, 色桶 ${stats.uniqueColors}`);
    assert.ok(stats.nonBgRatio >= 0.25, `Detail DPR=${dpr} 非空像素占比不足: ${stats.nonBgRatio}`);
    assert.ok(stats.uniqueColors >= 20, `Detail DPR=${dpr} 视觉色彩过于单一: ${stats.uniqueColors}`);

    const labels = await evaluate('[...window.__labels]');
    for (const mustHave of ['加汤水', '加米粉', '垃圾桶', '酸笋', '木耳', '螺蛳肉', '猪脚', '鸭掌', '辣椒油', '买新砂锅']) {
      assert.ok(labels.includes(mustHave), `Detail 画面缺少关键元素: ${mustHave}`);
    }

    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(shotsDir + '/' + (dpr === 2 ? 'detail.png' : 'detail-dpr1.png'), Buffer.from(shot.data, 'base64'));

    // DPR=2 下真实触控演示：加汤水 -> 加米粉 -> 截一张经营中图
    if (dpr === 2) {
      const db = detailLayout(FALLBACK_DETAIL);
      await tapDesign(db.actions.water.x + db.actions.water.w / 2, db.actions.water.y + db.actions.water.h / 2);
      await tapDesign(db.actions.noodles.x + db.actions.noodles.w / 2, db.actions.noodles.y + db.actions.noodles.h / 2);
      await new Promise((r) => setTimeout(r, 150));
      const midShot = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(shotsDir + '/detail-cooking.png', Buffer.from(midShot.data, 'base64'));
    }
  }
});
