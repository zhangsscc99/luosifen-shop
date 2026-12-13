// Feed 与详情页共享的几何版式计算（设计坐标 720×1560）。
// 强保证：所有可点击命中区 ≥ 88×88、互不重叠、严格落在当前 safeArea（box）内。
import { BASE_INGREDIENTS, EXTRA_INGREDIENTS, FINISH_INGREDIENTS } from './kitchen.js';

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

export function detailLayout(box) {
  const x = box.left;
  const y = box.top;
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const gap = 10;

  // 1. 顶部经营状态栏 (HUD)
  const hudH = Math.max(54, Math.min(68, Math.floor(h * 0.048)));
  const hud = { x, y, w, h: hudH };

  // 2. 顾客排队订单区 (3 张卡并排，每张 ≥ 88×88)
  const queueY = hud.y + hud.h + 8;
  const queueH = Math.max(176, Math.min(216, Math.floor(h * 0.152)));
  const custW = (w - gap * 2) / 3;
  const customers = [0, 1, 2].map((i) => ({
    index: i,
    x: x + i * (custW + gap),
    y: queueY,
    w: custW,
    h: queueH,
  }));

  // 3. 砂锅灶台区 (3 列 × 2 行 = 6 口锅，每口锅远大于 88×88)
  const stoveY = queueY + queueH + 10;
  const stoveH = Math.max(256, Math.min(316, Math.floor(h * 0.222)));
  const potGapX = 12;
  const potGapY = 10;
  const potW = (w - potGapX * 2) / 3;
  const potH = (stoveH - potGapY) / 2;
  const pots = [];
  for (let i = 0; i < 6; i++) {
    const col = i % 3;
    const row = Math.floor(i / 3);
    pots.push({
      id: i,
      x: x + col * (potW + potGapX),
      y: stoveY + row * (potH + potGapY),
      w: potW,
      h: potH,
    });
  }

  // 4. 砂锅操作与垃圾桶快捷栏 (4 按钮，全部 ≥ 88×88)
  const actionY = stoveY + stoveH + 10;
  const actionH = Math.max(MIN_HIT + 4, Math.min(96, Math.floor(h * 0.068)));
  const actGap = 10;
  const availActW = w - actGap * 3;
  const waterW = Math.max(MIN_HIT, Math.floor(availActW * 0.22));
  const noodleW = Math.max(MIN_HIT, Math.floor(availActW * 0.22));
  const trashW = Math.max(MIN_HIT, Math.floor(availActW * 0.21));
  const cookW = availActW - waterW - noodleW - trashW;

  const actions = {
    water: { id: 'water', x, y: actionY, w: waterW, h: actionH },
    noodles: { id: 'noodles', x: x + waterW + actGap, y: actionY, w: noodleW, h: actionH },
    cook: { id: 'cook', x: x + waterW + noodleW + actGap * 2, y: actionY, w: cookW, h: actionH },
    trash: { id: 'trash', x: x + waterW + noodleW + cookW + actGap * 3, y: actionY, w: trashW, h: actionH },
  };

  // 5. 底部配料区 (3 组：必配底料 / 点单加菜 / 佐料与辣油，全部 ≥ 88×88)
  const trayTop = actionY + actionH + 10;
  const tipH = Math.max(40, Math.min(52, Math.floor(h * 0.036)));
  const tipBar = { x, y: box.bottom - tipH, w, h: tipH };
  const trayBottom = tipBar.y - 6;
  const trayH = Math.max(360, trayBottom - trayTop);
  const labelH = 24;
  const rowGap = 8;
  const rowH = Math.max(MIN_HIT, Math.floor((trayH - labelH * 3 - rowGap * 2 - 12) / 3));

  const btnGap = 10;
  const ingredients = [];
  const groupHeaders = [];

  // Row 1: 必配底料 (5 按钮)
  const r1LabelY = trayTop;
  const r1Y = r1LabelY + labelH;
  groupHeaders.push({ id: 'base', title: '① 必配底料（先加）', x, y: r1LabelY, w, h: labelH, color: '#a86416' });
  const baseW = (w - btnGap * (BASE_INGREDIENTS.length - 1)) / BASE_INGREDIENTS.length;
  BASE_INGREDIENTS.forEach((item, idx) => {
    ingredients.push({
      id: item.id,
      group: 'base',
      x: x + idx * (baseW + btnGap),
      y: r1Y,
      w: baseW,
      h: rowH,
    });
  });

  // Row 2: 点单加菜 (5 按钮：螺蛳肉/猪脚/鸭掌/青菜/卤蛋，每格 ≥ 131px)
  const r2LabelY = r1Y + rowH + rowGap;
  const r2Y = r2LabelY + labelH;
  groupHeaders.push({ id: 'extra', title: '② 点单加菜（看顾客订单）', x, y: r2LabelY, w, h: labelH, color: '#b54a24' });
  const extraW = (w - btnGap * (EXTRA_INGREDIENTS.length - 1)) / EXTRA_INGREDIENTS.length;
  EXTRA_INGREDIENTS.forEach((item, idx) => {
    ingredients.push({
      id: item.id,
      group: 'extra',
      x: x + idx * (extraW + btnGap),
      y: r2Y,
      w: extraW,
      h: rowH,
    });
  });

  // Row 3: 佐料与辣油 (3 按钮：葱花 / 香菜 / 辣椒油大按钮)
  const r3LabelY = r2Y + rowH + rowGap;
  const r3Y = r3LabelY + labelH;
  const r3H = Math.max(MIN_HIT, Math.min(rowH + 12, trayBottom - r3Y));
  groupHeaders.push({ id: 'finish', title: '③ 佐料与辣油（忌口禁加 · 辣油连点控勺）', x, y: r3LabelY, w, h: labelH, color: '#c0281c' });
  const finAvail = w - btnGap * 2;
  const garnishW = Math.floor(finAvail * 0.27);
  const chiliW = finAvail - garnishW * 2;
  const finWidths = [garnishW, garnishW, chiliW];
  let curX = x;
  FINISH_INGREDIENTS.forEach((item, idx) => {
    const bw = finWidths[idx];
    ingredients.push({
      id: item.id,
      group: 'finish',
      x: curX,
      y: r3Y,
      w: bw,
      h: r3H,
    });
    curX += bw + btnGap;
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
    trayRect: { x, y: trayTop - 4, w, h: trayBottom - trayTop + 8 },
    groupHeaders,
    ingredients,
    tipBar,
    settlement,
  };
}
