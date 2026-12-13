/// <reference path="./.dy/dy.d.ts" />
// 《螺蛳粉小店》双场景 Canvas 2D 主入口（遵循抖音小站容器规范 container.md）：
//   - Feed 页（scenes/feed.js）与详情页（scenes/detail.js）独立文件，共用画布与 kitchen 进度
//   - Feed 首屏上报后预加载详情分包；生命周期仅使用 dy.onLifecycleChange
//   - 布局按 dy.getSafeArea() / dy.watchSafeArea() 的安全区快照，缺快照时用保守留边
//   - 同步调用 dy.deferFeedReady() 并在首屏画好、点按可用后调用 ready()
//   - dev-only 浏览器入口：URL 带 ?scene=detail 或 #detail 时直达详情页；无参数时行为与容器一致

import { createCloudProgress } from './cloud-progress.js';
import { createKitchen } from './kitchen.js';
import { FALLBACK_FEED, FALLBACK_DETAIL, MIN_HIT, detailLayout } from './layout.js';
import { getCustomerDrawPose } from './patrons.js';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import { THEME } from './renderer.js';
import { safeBox } from './safe-box.js';
import { singleTap } from './tap.js';
import { createScene as createFeedScene } from './scenes/feed.js';

const ready = dy.deferFeedReady();

const TITLE = '螺蛳粉小店';
const W = 720;
const H = 1560;

// ---------------- 画布与坐标 ----------------
const canvas = document.createElement('canvas');
document.body.appendChild(canvas);
const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };

function applyCanvasSize() {
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  return true;
}

applyCanvasSize();
const ctx = canvas.getContext('2d');
let snapshot = dy.getSafeArea();
let wanted = '';
let activeName = '';
let box = null;
let font = '"PingFang SC", "Hiragino Sans GB", sans-serif';

function toDesign(x, y) {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e) {
  const point = pointerToCanvasUV(e, canvas);
  if (!point) return null;
  return { x: (point.x * canvas.width - view.ox) / view.scale, y: (point.y * canvas.height - view.oy) / view.scale };
}

function designRect(rect) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function layoutBox() {
  if (!snapshot?.safeArea) {
    const scene = wanted || activeName || fallbackScene;
    return scene === 'detail' ? FALLBACK_DETAIL : FALLBACK_FEED;
  }
  return safeBox(designRect(snapshot.safeArea), (snapshot.avoidAreas || []).map(designRect), W, H);
}

// ---------------- 共享状态（Feed 与详情页共用） ----------------
const earlyDevParams = !window.GameGlobal && !window.tt ? new URLSearchParams(window.location.search) : null;
const devSeed = earlyDevParams ? Number(earlyDevParams.get('seed')) : NaN;
let devRng = undefined;
if (Number.isInteger(devSeed)) {
  let s = devSeed >>> 0;
  devRng = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}
const kitchen = createKitchen(devRng ? { rng: devRng } : {});
const cloud = createCloudProgress(
  () => kitchen.snapshot(),
  (data) => {
    kitchen.restore(data);
    scheduleFrame();
  }
);

const store = {
  kitchen,
  addFeedBonus(amount) {
    kitchen.state.coins += amount;
    kitchen.state.shiftStartCoins += amount;
    cloud.changed();
  },
  markIntroSeen() {
    cloud.changed();
  },
  saveProgress() {
    cloud.changed();
  },
};

let lastVibrateAt = 0;

const app = {
  title: TITLE,
  W,
  H,
  canvas,
  store,
  get dpr() {
    return view.dpr || 1;
  },
  get font() {
    return font;
  },
  get box() {
    return box;
  },
  invalidate: scheduleFrame,
  applyDesignTransform(target) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  vibrate() {
    if (typeof dy.vibrateShort !== 'function') return;
    const now = performance.now();
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    dy.vibrateShort({});
  },
};

// ---------------- 场景按需加载和切换 ----------------
function loadDetailModule() {
  return import('./scenes/detail.js');
}

const loaded = { feed: createFeedScene };
let active = null;
let switching = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let last = 0;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((err) => {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render() {
  if (paused) return;
  if (!box) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = THEME.bgTop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    app.applyDesignTransform(ctx);
    ctx.font = '30px ' + font;
    ctx.fillStyle = THEME.ink;
    ctx.textAlign = 'center';
    ctx.fillText('请恢复竖屏全屏显示', W / 2, H / 2);
    return;
  }
  if (active) {
    active.render(ctx);
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = THEME.bgTop;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  app.applyDesignTransform(ctx);
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '28px ' + font;
  ctx.fillText(loadFailed ? '详情加载失败，点此重试' : '正在进入螺蛳粉厨房…', (box.left + box.right) / 2, box.bottom - MIN_HIT / 2);
}

function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  setTimeout(() => {
    void cloud.start();
    prefetchDetailIfFeed();
    loadFont().catch((err) => console.warn('[font] 中文字体加载失败', err));
  }, 0);
}

function switchScene(name) {
  if (name !== wanted) {
    retryTap.cancel();
    active?.cancelPress?.();
    loadFailed = false;
    scheduleFrame();
  }
  wanted = name;
  box = layoutBox();
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    if (active) active.unmount();
    active = loaded[name]();
    activeName = name;
    box = layoutBox();
    active.mount(app);
    render();
    markReady();
    scheduleFrame();
    return;
  }
  switching = Promise.all([
    loadFont().catch((err) => console.warn('[font] 中文字体加载失败', err)),
    loadDetailModule(),
  ])
    .then(async ([, mod]) => {
      if (mod.prepareScene) await mod.prepareScene();
      return mod.createScene;
    })
    .then((createScene) => {
      loaded[name] = createScene;
    })
    .catch((err) => {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        scheduleFrame();
      }
    })
    .then(() => {
      switching = null;
      switchScene(wanted);
    });
}

function relayout(sizeChanged) {
  const nextBox = layoutBox();
  const sameBox = nextBox === box || (nextBox && box &&
    nextBox.left === box.left && nextBox.top === box.top &&
    nextBox.right === box.right && nextBox.bottom === box.bottom);
  if (!sizeChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout(sizeChanged);
  render();
  markReady();
  scheduleFrame();
}

function resize() {
  const sizeChanged = applyCanvasSize();
  snapshot = typeof dy.refreshSafeArea === 'function' ? dy.refreshSafeArea() : dy.getSafeArea();
  relayout(sizeChanged);
}

// ---------------- 输入：只交给当前场景 ----------------
const retryTap = singleTap();
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((type) => {
  canvas.addEventListener(type, (e) => {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (loadFailed && wanted === 'detail' && box) {
      const retry = point.x >= box.left && point.x <= box.right &&
        point.y >= box.bottom - MIN_HIT && point.y <= box.bottom;
      if (!retryTap.handle(type, point, e, retry ? 'retry' : null)) return;
      loadFailed = false;
      switchScene(wanted);
      scheduleFrame();
    } else if (active && activeName === wanted) {
      active.onPointer(type, point, e);
      if (type !== 'pointermove') scheduleFrame();
    }
  });
});

window.addEventListener('resize', resize);
if (typeof dy.watchSafeArea === 'function') {
  dy.watchSafeArea((next) => {
    snapshot = next;
    relayout(applyCanvasSize());
  });
} else {
  dy.onSafeAreaChange((next) => {
    snapshot = next;
    relayout(applyCanvasSize());
  });
}

function scheduleFrame() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

let fontLoadPromise = null;
function loadFont() {
  if (fontLoadPromise) return fontLoadPromise;
  fontLoadPromise = (async () => {
    const path = 'fonts/NotoSansSC-Subset.ttf';
    let family = dy.loadFont?.(path);
    if (!family && typeof FontFace === 'function' && document.fonts) {
      const face = await new FontFace('GameFont', 'url(' + path + ')').load();
      document.fonts.add(face);
      family = face.family;
    }
    if (family) {
      font = JSON.stringify(family) + ', "PingFang SC", "Hiragino Sans GB", sans-serif';
      scheduleFrame();
    }
  })();
  return fontLoadPromise;
}

// ---------------- 启动 ----------------
const devParams = !window.GameGlobal && !window.tt ? new URLSearchParams(window.location.search) : null;
const browserDetail = Boolean(
  devParams && (window.location.hash === '#detail' || devParams.get('scene') === 'detail')
);
const devUnlock = devParams ? devParams.get('unlock') : null;
if (browserDetail && devUnlock) {
  const ids = devUnlock === 'all'
    ? ['muer', 'cong', 'chili', 'qingcai', 'ludan', 'xiangcai', 'suandoujiao', 'luosirou', 'yazhang', 'zhujiao']
    : devUnlock.split(',').map((s) => s.trim()).filter(Boolean);
  for (const id of ids) {
    if (!kitchen.state.unlockedIngredients.includes(id)) {
      kitchen.state.unlockedIngredients.push(id);
    }
  }
  kitchen.state.shiftStartUnlockedIngredients = [...kitchen.state.unlockedIngredients];
}
const devLevel = devParams ? Number(devParams.get('level')) : NaN;
if (browserDetail && Number.isInteger(devLevel) && devLevel >= 1) {
  kitchen.startLevel(devLevel);
}
const devCoins = devParams ? Number(devParams.get('coins')) : NaN;
if (browserDetail && Number.isInteger(devCoins) && devCoins > 0) {
  kitchen.state.coins = devCoins;
  kitchen.state.shiftStartCoins = devCoins;
}
const devPots = devParams ? Number(devParams.get('pots')) : NaN;
if (browserDetail && Number.isInteger(devPots) && devPots >= 1 && devPots <= 6) {
  kitchen.state.potsUnlocked = devPots;
  kitchen.state.shiftStartPotsUnlocked = devPots;
  for (let i = 0; i < kitchen.state.pots.length; i++) kitchen.state.pots[i].unlocked = i < devPots;
}
const devOrder = devParams ? Number(devParams.get('order')) : NaN;
if (browserDetail && Number.isInteger(devOrder) && devOrder >= 2 && kitchen.state.level === 1) {
  kitchen.state.servedCount = devOrder - 1;
  kitchen.state.customers = [];
  kitchen.spawnCustomer();
}
const devShop = devParams ? devParams.get('shop') : null;
if (browserDetail && devShop === '1') {
  kitchen.state.introSeen = true;
  kitchen.state.stage = 'cookable';
  const targetEarned = kitchen.state.coins > 0 ? kitchen.state.coins : 160;
  kitchen.state.shiftStartCoins = 0;
  kitchen.state.levelRevenue = targetEarned;
  kitchen.state.servedCount = 5;
  kitchen.state.coins = targetEarned;
  kitchen.finishLevel('tutorial_complete');
}
const devCustomers = devParams ? Number(devParams.get('customers')) : NaN;
if (browserDetail && Number.isInteger(devCustomers) && devCustomers > 1) {
  while (kitchen.state.customers.length < Math.min(devCustomers, kitchen.state.queueCap || 3)) {
    if (!kitchen.spawnCustomer()) break;
  }
}
if (devParams) {
  window.__lsfSwitchScene = (sceneName) => {
    switchScene(sceneName);
  };
  window.__lsfState = () => {
    const st = kitchen.state;
    const lay = box ? detailLayout(box, { ingredientIds: kitchen.getVisibleIngredients() }) : null;
    return {
      phase: st.phase,
      stage: st.stage,
      introSeen: st.introSeen,
      introStep: st.introStep,
      introPlayCount: st.introPlayCount,
      level: st.level,
      coins: st.coins,
      potsUnlocked: st.potsUnlocked,
      pots: kitchen.getUnlockedPots().map((p) => ({ id: p.id, stage: p.stage })),
      unlockedIngredients: kitchen.getUnlockedIngredients(),
      visibleIngredients: kitchen.getVisibleIngredients(),
      servedCount: st.servedCount,
      timeLeft: st.timeLeft,
      timerVisible: st.timerVisible,
      notice: st.notice,
      settlement: st.settlement ? { ...st.settlement } : null,
      stageHistory: [...st.stageHistory],
      customers: st.customers.map((c, idx) => ({
        id: c.id,
        name: c.name,
        patience: c.patience,
        maxPatience: c.maxPatience,
        order: c.order ? {
          required: [...(c.order.required || [])],
          avoid: [...(c.order.avoid || [])],
          spice: c.order.spice,
          extras: [...(c.order.extras || [])],
        } : null,
        entrance: c.entrance ? {
          stage: c.entrance.stage,
          walkDuration: c.entrance.walkDuration,
          walkElapsed: c.entrance.walkElapsed,
          walkProgress: c.entrance.walkProgress,
          revealStep: c.entrance.revealStep,
          revealTotal: c.entrance.revealSteps.length,
          revealTimestamps: [...c.entrance.revealTimestamps],
          calloutVisible: c.entrance.calloutVisible,
          calloutText: c.entrance.calloutText,
        } : null,
        drawPose: lay && lay.customers[idx] ? getCustomerDrawPose(c, lay.customers[idx], W) : null,
      })),
    };
  };
}
const fallbackScene = browserDetail ? 'detail' : 'feed';
box = layoutBox();

if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
dy.onLifecycleChange((state) => {
  paused = !state.visible;
  if (paused) {
    retryTap.cancel();
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    return;
  }
  if (state.type === 'show' || state.type === 'scene') resize();
  if (state.type === 'show') void cloud.start();
  switchScene(state.scene ?? fallbackScene);
  if (readyCalled && state.type === 'show') setTimeout(prefetchDetailIfFeed, 0);
  scheduleFrame();
});
