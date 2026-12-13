// Feed 与详情页共享的几何版式计算（设计坐标 720×1560）。
// 强保证：
//   1. 所有可点击命中区 ≥ 88×88、互不重叠、严格落在当前 safeArea（box）内
//   2. 6 口砂锅横向排成同一水平 y 带的一排（绝不 2×3 竖摞），单锅可视直径 ≥ 105 CSS px（≥ 210 设计单位）
//   3. 配料碟固定在砂锅上方台面（绝不放在画面最底部条）
import { INGREDIENTS, INGREDIENT_MAP, MAX_POTS } from './kitchen.js';

export const MIN_HIT = 88;
export const FALLBACK_FEED = { left: 56, top: 196, right: 576, bottom: 1170 };
export const FALLBACK_DETAIL = { left: 12, top: 108, right: 708, bottom: 1524 };

export function feedLayout(box) {
  const x = box.left;
  const y = box.top;
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const cx = x + w / 2;

  const headerH = Math.min(140, h * 0.15);
  const orderW = Math.min(w - 16, 480);
  const orderH = Math.min(156, h * 0.17);
  const orderCard = { x: cx - orderW / 2, y: y + headerH + 14, w: orderW, h: orderH };

  const btnW = Math.max(MIN_HIT * 2, Math.min(w - 24, 420));
  const btnH = Math.max(MIN_HIT + 16, Math.min(114, h * 0.12));
  const actionBtn = { x: cx - btnW / 2, y: box.bottom - btnH - 12, w: btnW, h: btnH };

  const potSpaceTop = orderCard.y + orderCard.h + 14;
  const potSpaceBottom = actionBtn.y - 18;
  const potAreaH = Math.max(180, potSpaceBottom - potSpaceTop);
  const potSize = Math.max(MIN_HIT * 1.6, Math.min(w * 0.62, potAreaH * 0.86, 300));
  const potHit = {
    x: cx - potSize / 2,
    y: potSpaceTop + (potAreaH - potSize) / 2,
    w: potSize,
    h: potSize,
  };

  return {
    box,
    cx,
    headerY: y + headerH * 0.48,
    subHeaderY: y + headerH * 0.86,
    orderCard,
    potHit,
    actionBtn,
  };
}

export function detailLayout(box, opts = null) {
  const options = typeof opts === 'number'
    ? { ingOffset: opts }
    : (opts && typeof opts === 'object' ? opts : {});

  const x = box.left;
  const y = box.top;
  const w = box.right - box.left;
  const h = box.bottom - box.top;

  const visibleIds = Array.isArray(options.ingredientIds) && options.ingredientIds.length
    ? options.ingredientIds.filter((id) => Boolean(INGREDIENT_MAP[id]))
    : INGREDIENTS.map((i) => i.id);

  // 1. 顶部 HUD 与暂停键
  const hud = { x, y, w, h: 88 };
  const pause = { x: box.right - 88, y, w: 88, h: 88 };

  // 紧凑模式判定（兼容窄/矮宿主安全区快照）
  const narrow = w < 455;
  const compact = h < 1100;
  const actionRows = narrow ? 2 : 1;
  const actionH = narrow ? 180 : (compact ? 116 : Math.min(212, Math.max(150, h * 0.145)));

  // 2. 顾客立绘区（标准竖屏占屏高 ≥ 16.5%，满足 ≥ 15% 硬约束）
  const tipH = compact ? 30 : 52;
  const pagerH = MIN_HIT;
  const minPotH = MIN_HIT + 4;
  const fixedGaps = compact ? 16 : 36;
  const ingCols = compact
    ? Math.max(3, Math.min(5, Math.floor(w / 92)))
    : Math.min(5, Math.max(4, Math.floor(w / 128)));
  const rowsNeeded = Math.max(1, Math.ceil(visibleIds.length / ingCols));
  let ingOffset = typeof options.ingOffset === 'number' ? options.ingOffset : null;
  const useSingleIngRow = compact || ingOffset !== null || rowsNeeded > 3;
  const trayH = compact
    ? 90
    : useSingleIngRow
      ? 148
      : Math.min(352, Math.max(rowsNeeded * 94, h * 0.242));
  const maxQueueH = Math.max(MIN_HIT, h - hud.h - trayH - tipH - pagerH - minPotH - actionH - fixedGaps);
  const queueH = compact
    ? Math.max(MIN_HIT, Math.min(188, h * 0.20, maxQueueH))
    : Math.min(276, Math.max(244, h * 0.19), maxQueueH);
  const customers = Array.from({ length: 4 }, (_, index) => ({
    index,
    x: x + (index * w) / 4,
    y: y + hud.h + 2,
    w: w / 4 - 2,
    h: queueH,
  }));

  const worktopTop = customers[0].y + queueH + (compact ? 3 : 8);

  // 3. 砂锅上方的配料台（严格在锅的上方，绝不在画面最底部条）
  const trayTop = worktopTop;
  const trayRect = { x, y: trayTop, w, h: trayH };

  const visibleSlots = Math.max(2, ingCols - 1);
  const maxIngOffset = Math.max(0, visibleIds.length - visibleSlots);
  let rack = null;
  const ingredients = [];

  if (useSingleIngRow) {
    ingOffset = Math.max(0, Math.min(maxIngOffset, ingOffset ?? 0));
    const slotW = w / ingCols;
    const slotH = Math.max(MIN_HIT, trayH - 2);
    for (let i = 0; i < visibleSlots && ingOffset + i < visibleIds.length; i++) {
      const id = visibleIds[ingOffset + i];
      const info = INGREDIENT_MAP[id];
      const r = {
        x: x + i * slotW,
        y: trayTop,
        w: slotW - 3,
        h: slotH,
      };
      ingredients.push({
        ...r,
        id,
        group: info.group,
        diameter: Math.min(r.w - 4, 122),
      });
    }
    rack = {
      x: x + (ingCols - 1) * slotW,
      y: trayTop,
      w: slotW - 2,
      h: slotH,
    };
  } else {
    const actualRows = Math.min(3, rowsNeeded);
    const rowH = trayH / actualRows;
    const cellW = w / ingCols;
    // 将每行配料居中排布在木质配料台上，前期 6-7 碟时更舒展漂亮
    for (let row = 0; row < actualRows; row++) {
      const startIdx = row * ingCols;
      const rowItems = visibleIds.slice(startIdx, startIdx + ingCols);
      const rowW = rowItems.length * cellW;
      const rowOffsetX = x + (w - rowW) / 2;
      rowItems.forEach((id, col) => {
        const info = INGREDIENT_MAP[id];
        const r = {
          x: rowOffsetX + col * cellW,
          y: trayTop + row * rowH,
          w: cellW - 4,
          h: rowH - 4,
        };
        ingredients.push({
          ...r,
          id,
          group: info.group,
          diameter: Math.min(r.w - 4, r.h * 1.02, 124),
        });
      });
    }
  }

  // 4. 教学步骤 / 操作提示条（嵌入木台面中上部，位于配料台与砂锅排之间）
  const tipBar = { x, y: trayTop + trayH + (compact ? 2 : 6), w, h: tipH };

  // 5. 6 口砂锅横向一排（单行水平带，绝不 2×3 竖摞）
  const pagerY = tipBar.y + tipH + (compact ? 2 : 6);
  const visiblePotCount = w >= 1280
    ? MAX_POTS
    : (w >= 630 ? 3 : 2);
  const maxPotOffset = Math.max(0, MAX_POTS - visiblePotCount);
  const potOffset = Math.max(0, Math.min(maxPotOffset, options.potOffset ?? 0));

  const pagerBtnW = Math.max(MIN_HIT, Math.min(96, w * 0.145));
  const potPrev = maxPotOffset > 0
    ? { x, y: pagerY, w: pagerBtnW, h: pagerH }
    : null;
  const potNext = maxPotOffset > 0
    ? { x: box.right - pagerBtnW, y: pagerY, w: pagerBtnW, h: pagerH }
    : null;
  const potMiniBar = maxPotOffset > 0
    ? { x: x + pagerBtnW + 4, y: pagerY, w: w - pagerBtnW * 2 - 8, h: pagerH }
    : { x, y: pagerY, w, h: pagerH };

  const stoveY = pagerY + pagerH + (compact ? 2 : 6);
  const actionsTop = box.bottom - actionH;
  const stoveH = Math.max(MIN_HIT, actionsTop - stoveY - (compact ? 3 : 8));
  const potPitch = w / visiblePotCount;
  const potW = potPitch - 4;
  // 在 390×844（scale=0.541）下 220 设计单位 ≈ 119 CSS px；在 360×780（scale=0.5）下 = 110 CSS px（均 ≥ 105px）
  const potDiameter = Math.min(potW - 4, compact ? potW - 4 : 222);

  // 全部 6 口砂锅的同一水平 y 带坐标（用于全景渲染、横滑计算与单测断言）
  const allPots = Array.from({ length: MAX_POTS }, (_, id) => ({
    id,
    x: x + (id - potOffset) * potPitch + 2,
    worldX: x + id * potPitch + 2,
    y: stoveY,
    w: potW,
    h: stoveH,
    diameter: potDiameter,
  }));

  // 当前视口内可点击的横向砂锅切片（严格全部落在 safeArea 内）
  const pots = allPots.slice(potOffset, potOffset + visiblePotCount);
  const stoveRect = { x, y: stoveY, w, h: stoveH };

  // 6. 前沿灶台厨具操作栏（汤桶 / 米粉篓 / 炉火 / 出餐碗 / 垃圾桶）
  const actions = {};
  const actionIds = ['water', 'noodles', 'cook', 'bowl', 'trash'];
  if (!narrow) {
    const aw = w / actionIds.length;
    actionIds.forEach((id, i) => {
      actions[id] = {
        id,
        x: x + i * aw + 2,
        y: actionsTop,
        w: aw - 4,
        h: actionH - 2,
      };
    });
  } else {
    const topIds = ['water', 'noodles', 'cook'];
    const botIds = ['bowl', 'trash'];
    const rowH = (actionH - 4) / 2;
    topIds.forEach((id, i) => {
      const aw = w / topIds.length;
      actions[id] = { id, x: x + i * aw + 2, y: actionsTop, w: aw - 4, h: rowH };
    });
    botIds.forEach((id, i) => {
      const aw = w / botIds.length;
      actions[id] = { id, x: x + i * aw + 2, y: actionsTop + rowH + 4, w: aw - 4, h: rowH };
    });
  }

  // 7. 结算页按钮（全在 box 内，互不重叠，远大于 88×88；含「解锁新配菜」+「买新锅」+「下一关」）
  const cardW = Math.min(w - 24, 620);
  const cardH = Math.min(h - 60, 960);
  const cardX = x + (w - cardW) / 2;
  const cardY = y + (h - cardH) / 2;
  const setBtnH = Math.max(MIN_HIT + 8, 96);
  const setGap = 14;
  const setBtnW = (cardW - 48 - setGap) / 2;
  const setBtnY = cardY + cardH - setBtnH - 20;
  const unlockBtnH = Math.max(MIN_HIT + 2, 90);
  const unlockBtnY = setBtnY - unlockBtnH - 12;
  const settlement = {
    card: { x: cardX, y: cardY, w: cardW, h: cardH },
    unlockIngBtn: { x: cardX + 24, y: unlockBtnY, w: cardW - 48, h: unlockBtnH },
    buyPotBtn: { x: cardX + 24, y: setBtnY, w: setBtnW, h: setBtnH },
    nextLevelBtn: { x: cardX + 24 + setBtnW + setGap, y: setBtnY, w: setBtnW, h: setBtnH },
    retryLevelBtn: { x: cardX + 24, y: setBtnY, w: cardW - 48, h: setBtnH },
  };

  // 8. 开场介绍覆层布局（跳过按钮 ≥ 88×88 且严格在 safeArea 内，大字气泡居中，下一步/开始营业按钮在底部）
  const introSkipW = Math.max(MIN_HIT, Math.min(168, Math.floor(w * 0.36)));
  const introSkipH = Math.max(MIN_HIT, 92);
  const introSkipBtn = {
    x: box.right - introSkipW - 8,
    y: y + 8,
    w: introSkipW,
    h: introSkipH,
  };
  const introNextW = Math.max(MIN_HIT * 2, Math.min(w - 36, 440));
  const introNextH = Math.max(MIN_HIT + 12, 102);
  const introNextBtn = {
    x: x + (w - introNextW) / 2,
    y: box.bottom - introNextH - 18,
    w: introNextW,
    h: introNextH,
  };
  const introAvailTop = introSkipBtn.y + introSkipBtn.h + 20;
  const introAvailH = Math.max(220, introNextBtn.y - introAvailTop - 20);
  const introCardW = Math.min(w - 24, 656);
  const introCardH = Math.min(540, introAvailH);
  const introCard = {
    x: x + (w - introCardW) / 2,
    y: introAvailTop + (introAvailH - introCardH) / 2,
    w: introCardW,
    h: introCardH,
  };
  const intro = {
    card: introCard,
    skipBtn: introSkipBtn,
    nextBtn: introNextBtn,
  };

  return {
    box,
    hud,
    pause,
    customers,
    worktopTop,
    trayRect,
    ingredients,
    rack,
    offset: useSingleIngRow ? ingOffset : null,
    maxOffset: maxIngOffset,
    tipBar,
    potPrev,
    potNext,
    potMiniBar,
    potOffset,
    maxPotOffset,
    visiblePotCount,
    stoveRect,
    pots,
    allPots,
    actions,
    actionRows,
    compact,
    narrow,
    settlement,
    intro,
  };
}
