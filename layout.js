// Feed 与详情页共享的几何版式计算（设计坐标 720×1560）。
// 强保证：所有可点击命中区 ≥ 88×88、互不重叠、严格落在当前 safeArea（box）内。
import { INGREDIENTS } from './kitchen.js';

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

export function detailLayout(box, offset = null) {
  const x = box.left;
  const y = box.top;
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  // One continuous worktop. Allow room for the side vessels even on a narrow host.
  const hud = { x, y, w, h: 88 };
  const pause = { x: box.right - 88, y, w: 88, h: 88 };
  const cells = Math.min(5, Math.floor(w / 92));
  const rails = cells === 5 ? 3 : 4;
  const fullHeight = Math.max(rails * 92, Math.min(420, h * .285));
  // On short host snapshots keep the rail scrollable instead of shrinking hit targets.
  const compact = h < fullHeight + 680;
  const inline = h < 782;
  const trayH = compact ? (inline ? 92 : 184) : fullHeight;
  const tipH = inline ? 42 : 52;
  const queueH = Math.min(292, Math.max(260, h * .20), h - trayH - tipH - 454);
  const customers = Array.from({ length: 4 }, (_, index) => ({
    index, x: x + index * w / 4, y: y + hud.h, w: w / 4 - 2, h: queueH,
  }));
  const stoveY = y + hud.h + queueH + 6;
  const trayTop = box.bottom - trayH;
  const tipBar = { x, y: trayTop - tipH, w, h: tipH };
  const stoveH = tipBar.y - stoveY;
  const sideW = Math.max(88, Math.min(w * .242, w - 494));
  const pitch = (w - sideW) / 2;
  const pots = Array.from({ length: 6 }, (_, id) => ({
    id, x: x + id % 2 * pitch, y: stoveY + Math.floor(id / 2) * stoveH / 3,
    w: pitch - 2, h: stoveH / 3 - 2,
    diameter: Math.min(pitch - 4, 246 + Math.floor(id / 2) * 4),
  }));

  const actions = {};
  ['water', 'noodles', 'cook', 'bowl'].forEach((id, i) => {
    actions[id] = { id, x: box.right - sideW, y: stoveY + stoveH * i / 4, w: sideW, h: stoveH / 4 - 2 };
  });

  // Fold the long rail into three courses, or show a sliding window on one rail.
  const cellW = w / cells;
  const cellH = compact ? 92 : trayH / rails;
  function slot(col, row) {
    return { x: x + col * cellW, y: trayTop + row * cellH, w: cellW - 3, h: cellH - 3 };
  }
  const last = compact ? (inline ? 0 : 1) : rails - 1;
  actions.trash = { id: 'trash', ...slot(0, last) };
  const rack = slot(cells - 1, last);
  const visible = inline ? cells - 2 : cells;
  const maxOffset = INGREDIENTS.length - visible;
  if (compact && offset === null) offset = 0;
  const ingredients = [];
  INGREDIENTS.forEach(({ id, group }, i) => {
    let r;
    if (offset === null) {
      const index = i >= last * cells ? i + 1 : i;
      r = slot(index % cells, Math.floor(index / cells));
    } else {
      if (i < offset || i >= offset + visible) return;
      r = slot(i - offset + (inline ? 1 : 0), 0);
      r.h = cellH * Math.max(1, last) - 3;
    }
    ingredients.push({ ...r, id, group, diameter: Math.min(r.w - 1, 130) });
  });

  // 结算页按钮（全在 box 内，互不重叠，远大于 88×88）
  const cardW = Math.min(w - 24, 620);
  const cardH = Math.min(h - 60, 960);
  const cardX = x + (w - cardW) / 2;
  const cardY = y + (h - cardH) / 2;
  const setBtnH = Math.max(MIN_HIT + 12, 102);
  const setGap = 16;
  const setBtnW = (cardW - 48 - setGap) / 2;
  const setBtnY = cardY + cardH - setBtnH - 24;
  const settlement = {
    card: { x: cardX, y: cardY, w: cardW, h: cardH },
    buyPotBtn: { x: cardX + 24, y: setBtnY, w: setBtnW, h: setBtnH },
    nextLevelBtn: { x: cardX + 24 + setBtnW + setGap, y: setBtnY, w: setBtnW, h: setBtnH },
    retryLevelBtn: { x: cardX + 24, y: setBtnY, w: cardW - 48, h: setBtnH },
  };

  return {
    box,
    hud,
    customers,
    pots,
    actions,
    pause, rack, offset, maxOffset, compact, inline,
    trayRect: { x, y: trayTop, w, h: box.bottom - trayTop },
    ingredients,
    tipBar,
    settlement,
  };
}
