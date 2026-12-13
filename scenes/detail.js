// 详情页场景（独立文件，按需加载；遵守 container.md 详情页规范）：
//   - 2~6 口砂锅经营主循环：顾客随机排队、耐心条、加汤→加粉→配料区按序加料→开火煮→沸腾黄金窗口交付
//   - 底部固定配料区（必配底料 / 点单加菜 / 佐料与辣油），忌口项红叉警示，误加/辣度错只能丢垃圾桶扣损失
//   - 每关结束在画布内渲染营业金币结算面板（收入/损失/净赚/完成单数/准确率），支持买锅并进下一关
//   - 全部控件位于 app.box 安全区内，命中区 ≥ 88×88 且互不重叠，无业务弹窗/Toast

import {
  INGREDIENT_MAP,
  MAX_POTS,
  TRASH_LOSS,
  matchesOrder,
} from '../kitchen.js';
import { detailLayout } from '../layout.js';
import { inside } from '../tap.js';
import {
  THEME,
  roundRect,
  drawBackdrop,
  drawText,
  drawClaypot,
  drawCustomerCard,
  drawIngredientButton,
} from '../renderer.js';

let loadedLevels = null;

export async function prepareScene() {
  try {
    const res = await fetch('detail/assets/levels.json');
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.levels)) loadedLevels = data.levels;
    }
  } catch (err) {
    console.warn('[detail] 关卡配置加载失败，使用默认配置', err);
  }
}

export function createScene() {
  let app = null;
  let animTime = 0;
  let cachedBox = null;
  let cachedLayout = null;

  function getLayout() {
    if (!app || !app.box) return null;
    if (cachedBox === app.box && cachedLayout) return cachedLayout;
    cachedBox = app.box;
    cachedLayout = detailLayout(app.box);
    return cachedLayout;
  }

  function handleTap(p) {
    const b = getLayout();
    if (!b) return;
    const k = app.store.kitchen;
    const st = k.state;

    // 结算阶段交互
    if (st.phase === 'settlement') {
      if (inside(p, b.settlement.buyPotBtn)) {
        const res = k.buyPot();
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      if (inside(p, b.settlement.nextLevelBtn)) {
        k.startNextLevel();
        app.store.saveProgress();
        app.vibrate();
        app.invalidate();
        return;
      }
      return;
    }

    // 1. 顾客队列点击：若当前选中锅沸腾且匹配 -> 直接端粉交付！否则聚焦该顾客单
    for (let i = 0; i < b.customers.length; i++) {
      if (!inside(p, b.customers[i])) continue;
      const customer = st.customers[i];
      if (!customer) return;
      const curPot = st.pots[st.selectedPotId];
      if (curPot && curPot.stage === 'boiling' && matchesOrder(curPot, customer.order)) {
        const res = k.servePot(curPot.id, customer.id);
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
      } else {
        // 如果其他口锅正沸腾且匹配这位顾客，也可直接交付！
        const readyPot = st.pots.find((pt) => pt.unlocked && pt.stage === 'boiling' && matchesOrder(pt, customer.order));
        if (readyPot) {
          const res = k.servePot(readyPot.id, customer.id);
          if (res.ok) {
            app.store.saveProgress();
            app.vibrate();
          }
        } else {
          k.selectCustomer(customer.id);
        }
      }
      app.invalidate();
      return;
    }

    // 2. 6 口砂锅灶台点击：未解锁 -> 尝试买锅；沸腾 -> 选中或直接交付；糊锅 -> 立即清理；其余 -> 选中锅
    for (const potRect of b.pots) {
      if (!inside(p, potRect)) continue;
      const pot = st.pots[potRect.id];
      if (!pot.unlocked) {
        const res = k.buyPot();
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
      } else if (pot.stage === 'boiling' && st.selectedPotId === pot.id) {
        const res = k.servePot(pot.id);
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
      } else if (pot.stage === 'burnt') {
        k.trashPot(pot.id);
        app.vibrate();
      } else {
        k.selectPot(pot.id);
      }
      app.invalidate();
      return;
    }

    // 3. 砂锅操作与垃圾桶快捷栏
    if (inside(p, b.actions.water)) {
      const res = k.addWater();
      if (res.ok) app.vibrate();
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.noodles)) {
      const res = k.addNoodles();
      if (res.ok) app.vibrate();
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.cook)) {
      const curPot = st.pots[st.selectedPotId];
      if (curPot && curPot.stage === 'boiling') {
        const res = k.servePot(curPot.id);
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
      } else {
        const res = k.startCook();
        if (res.ok || res.spoiled) app.vibrate();
      }
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.trash)) {
      const res = k.trashPot();
      if (res.ok) {
        app.store.saveProgress();
        app.vibrate();
      }
      app.invalidate();
      return;
    }

    // 4. 底部配料区（必配底料 / 点单加菜 / 佐料与辣油）
    for (const ingRect of b.ingredients) {
      if (!inside(p, ingRect)) continue;
      const res = k.addIngredient(ingRect.id);
      if (res.ok || res.spoiled) app.vibrate();
      app.invalidate();
      return;
    }
  }

  function renderHud(ctx, font, b, st) {
    const h = b.hud;
    ctx.fillStyle = '#3b2416';
    roundRect(ctx, h.x, h.y, h.w, h.h, 16);
    ctx.fill();

    const midY = h.y + h.h / 2;
    drawText(ctx, font, '第' + st.level + '关', h.x + 18, midY, 24, '#ffd166', 'left');

    const timeUrgent = st.timeLeft <= 12;
    ctx.fillStyle = timeUrgent ? '#c82333' : '#573623';
    roundRect(ctx, h.x + h.w * 0.25, h.y + 8, 134, h.h - 16, 12);
    ctx.fill();
    drawText(ctx, font, '余 ' + Math.ceil(st.timeLeft) + 's', h.x + h.w * 0.25 + 67, midY, 22, '#fff');

    // 金币显示
    ctx.fillStyle = '#573623';
    roundRect(ctx, h.x + h.w * 0.48, h.y + 8, 168, h.h - 16, 12);
    ctx.fill();
    drawText(ctx, font, '金币 ¥' + st.coins, h.x + h.w * 0.48 + 84, midY, 22, '#ffd166', 'center', 156);

    // 完成单数 & 锅数
    drawText(
      ctx,
      font,
      st.servedCount + '单 · ' + st.potsUnlocked + '/' + MAX_POTS + '锅',
      h.x + h.w - 14,
      midY,
      20,
      '#f4e2ce',
      'right',
      170
    );
  }

  function renderActionBar(ctx, font, b, st) {
    const curPot = st.pots[st.selectedPotId];
    const { water, noodles, cook, trash } = b.actions;

    // 1. 加汤水
    const waterReady = curPot && curPot.stage === 'empty';
    ctx.fillStyle = waterReady ? '#d98a1c' : '#d5c7b5';
    roundRect(ctx, water.x, water.y, water.w, water.h, 14);
    ctx.fill();
    if (waterReady) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawText(ctx, font, '加汤水', water.x + water.w / 2, water.y + water.h * 0.4, 24, waterReady ? '#fff' : '#7f7061');
    drawText(ctx, font, '第一步', water.x + water.w / 2, water.y + water.h * 0.74, 15, waterReady ? '#fff2d6' : '#968779');

    // 2. 加米粉
    const noodleReady = curPot && curPot.stage === 'broth';
    ctx.fillStyle = noodleReady ? '#c86a1f' : '#d5c7b5';
    roundRect(ctx, noodles.x, noodles.y, noodles.w, noodles.h, 14);
    ctx.fill();
    if (noodleReady) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawText(ctx, font, '加米粉', noodles.x + noodles.w / 2, noodles.y + noodles.h * 0.4, 24, noodleReady ? '#fff' : '#7f7061');
    drawText(ctx, font, '第二步', noodles.x + noodles.w / 2, noodles.y + noodles.h * 0.74, 15, noodleReady ? '#fff2d6' : '#968779');

    // 3. 开火煮 / 趁热交付
    let cookLabel = '开火煮';
    let cookSub = '配料齐了开煮';
    let cookBg = '#c9bdb0';
    let cookTxt = '#6c6054';
    if (curPot) {
      if (curPot.stage === 'boiling') {
        cookLabel = '趁热交付!';
        cookSub = '倒进顾客碗中';
        cookBg = '#1f9d55';
        cookTxt = '#fff';
      } else if (curPot.stage === 'cooking') {
        cookLabel = '煮制中…';
        cookSub = Math.max(0.1, curPot.cookDuration - curPot.cookTimer).toFixed(1) + 's 后沸腾';
        cookBg = '#d17b18';
        cookTxt = '#fff';
      } else if (curPot.stage === 'spoiled') {
        cookLabel = '做错了!';
        cookSub = '不可交付·点垃圾桶';
        cookBg = '#9e2a2b';
        cookTxt = '#ffd6d6';
      } else if (curPot.stage === 'seasoning' && curPot.subStep === 'finish') {
        const garnishOk = curPot.order.garnishRequired.every((g) => curPot.added.includes(g));
        const ready = garnishOk && curPot.chiliSpoons === curPot.order.spice;
        cookLabel = '开火煮';
        cookSub = ready ? '点击立即开煮!' : '先加佐料与辣油';
        cookBg = ready ? '#df431e' : '#b86842';
        cookTxt = '#fff';
      }
    }
    ctx.fillStyle = cookBg;
    roundRect(ctx, cook.x, cook.y, cook.w, cook.h, 14);
    ctx.fill();
    if (curPot && (curPot.stage === 'boiling' || (curPot.stage === 'seasoning' && curPot.subStep === 'finish'))) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    drawText(ctx, font, cookLabel, cook.x + cook.w / 2, cook.y + cook.h * 0.39, 25, cookTxt, 'center', cook.w - 14);
    drawText(ctx, font, cookSub, cook.x + cook.w / 2, cook.y + cook.h * 0.75, 15, cookTxt, 'center', cook.w - 14);

    // 4. 垃圾桶（永远可用；错误餐时红光高亮提示）
    const mustTrash = curPot && (curPot.stage === 'spoiled' || curPot.stage === 'burnt');
    ctx.fillStyle = mustTrash ? '#d62828' : '#635349';
    roundRect(ctx, trash.x, trash.y, trash.w, trash.h, 14);
    ctx.fill();
    if (mustTrash) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.5;
      ctx.stroke();
    }
    drawText(ctx, font, '垃圾桶', trash.x + trash.w / 2, trash.y + trash.h * 0.4, 22, '#fff');
    drawText(
      ctx,
      font,
      curPot && curPot.stage === 'burnt' ? '清糊锅' : '丢弃 -¥' + TRASH_LOSS,
      trash.x + trash.w / 2,
      trash.y + trash.h * 0.74,
      15,
      mustTrash ? '#ffe399' : '#e0d3c6'
    );
  }

  function renderSettlement(ctx, font, b, st) {
    const s = st.settlement;
    if (!s) return;
    const card = b.settlement.card;

    // 卡片背景（画布内完整结算界面，非 DOM 弹窗）
    ctx.fillStyle = '#fffaf0';
    roundRect(ctx, card.x, card.y, card.w, card.h, 24);
    ctx.fill();
    ctx.strokeStyle = '#d98a1c';
    ctx.lineWidth = 4;
    ctx.stroke();

    const cx = card.x + card.w / 2;
    drawText(
      ctx,
      font,
      s.endReason === 'time_up' ? '第 ' + s.level + ' 关 · 打烊结算' : '连续失误 · 本关结束',
      cx,
      card.y + 62,
      38,
      THEME.ink,
      'center',
      card.w - 40
    );
    drawText(ctx, font, s.title, cx, card.y + 106, 22, THEME.inkSoft);

    // 账本明细区
    const ledgerX = card.x + 28;
    const ledgerY = card.y + 140;
    const ledgerW = card.w - 56;
    const rows = [
      { label: '本关营业收入', value: '+¥' + s.revenue, color: '#1f9d55' },
      { label: '垃圾桶与糊锅损失', value: '-¥' + s.loss, color: s.loss > 0 ? '#d62828' : THEME.inkSoft },
      { label: '本关净赚金币（收入-损失）', value: (s.net >= 0 ? '+¥' : '-¥') + Math.abs(s.net), color: s.net >= 0 ? '#c97610' : '#d62828', bold: true },
      { label: '完成单数 / 准确率', value: s.servedCount + ' 单  ·  ' + s.accuracy + '%', color: THEME.ink },
      { label: '失误明细（丢桶/糊锅/气走）', value: s.trashCount + ' / ' + s.burntCount + ' / ' + s.angryLeaves, color: THEME.inkSoft },
      { label: '当前钱包金币', value: '¥' + s.coins, color: '#c97610', bold: true },
      { label: '已拥有砂锅', value: s.potsUnlocked + ' / ' + MAX_POTS + ' 口', color: THEME.ink },
    ];

    const rowH = 68;
    rows.forEach((row, idx) => {
      const ry = ledgerY + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? '#f7ecd9' : '#fffdf8';
      roundRect(ctx, ledgerX, ry, ledgerW, rowH - 8, 12);
      ctx.fill();
      drawText(ctx, font, row.label, ledgerX + 18, ry + (rowH - 8) / 2, row.bold ? 24 : 21, THEME.ink, 'left', ledgerW * 0.6);
      drawText(ctx, font, row.value, ledgerX + ledgerW - 18, ry + (rowH - 8) / 2, row.bold ? 28 : 23, row.color, 'right');
    });

    // 买锅按钮
    const bp = b.settlement.buyPotBtn;
    const price = s.nextPotPrice;
    const canBuy = price !== null && s.coins >= price;
    ctx.fillStyle = canBuy ? '#e59216' : '#cfc4b6';
    roundRect(ctx, bp.x, bp.y, bp.w, bp.h, 18);
    ctx.fill();
    if (canBuy) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const buyTitle = price === null ? '砂锅已满 6 口' : '买第' + (s.potsUnlocked + 1) + '口锅';
    const buySub = price === null ? '已达上限' : (canBuy ? '花费 ¥' + price : '需 ¥' + price + '(不足)');
    drawText(ctx, font, buyTitle, bp.x + bp.w / 2, bp.y + bp.h * 0.38, 24, canBuy ? '#fff' : '#6f6458', 'center', bp.w - 16);
    drawText(ctx, font, buySub, bp.x + bp.w / 2, bp.y + bp.h * 0.72, 18, canBuy ? '#fff5da' : '#85796c', 'center', bp.w - 16);

    // 下一关 / 重试按钮
    const nb = b.settlement.nextLevelBtn;
    ctx.fillStyle = '#1f9d55';
    roundRect(ctx, nb.x, nb.y, nb.w, nb.h, 18);
    ctx.fill();
    ctx.strokeStyle = '#a3f0c2';
    ctx.lineWidth = 3;
    ctx.stroke();
    const nextLabel = s.endReason === 'too_many_fails' ? '重试第 ' + s.level + ' 关' : '进入第 ' + (s.level + 1) + ' 关';
    drawText(ctx, font, nextLabel, nb.x + nb.w / 2, nb.y + nb.h / 2, 26, '#fff', 'center', nb.w - 16);
  }

  return {
    mount(hostApp) {
      app = hostApp;
      cachedBox = null;
      cachedLayout = null;
      if (loadedLevels) app.store.kitchen.setLevels(loadedLevels);
    },

    unmount() {
      cachedBox = null;
      cachedLayout = null;
      app = null;
    },

    onLayout() {
      cachedBox = null;
      cachedLayout = null;
    },

    update(dt) {
      animTime += dt;
      const k = app.store.kitchen;
      const prevPhase = k.state.phase;
      k.tick(dt);
      if (prevPhase !== 'settlement' && k.state.phase === 'settlement') {
        app.store.saveProgress();
      }
      return true;
    },

    onPointer(type, p) {
      if (!app || !app.box) return;
      if (type === 'pointerdown') {
        handleTap(p);
      }
    },

    render(ctx) {
      if (!app) return;
      drawBackdrop(ctx, app.canvas);
      const b = getLayout();
      if (!b) return;

      const font = app.font;
      const k = app.store.kitchen;
      const st = k.state;

      app.applyDesignTransform(ctx);

      // 结算画面
      if (st.phase === 'settlement') {
        renderHud(ctx, font, b, st);
        renderSettlement(ctx, font, b, st);
        return;
      }

      // 1. 顶部 HUD
      renderHud(ctx, font, b, st);

      // 2. 顾客排队订单区
      const selPot = st.pots[st.selectedPotId];
      for (let i = 0; i < b.customers.length; i++) {
        const customer = st.customers[i] || null;
        const canDeliver = Boolean(
          customer && st.pots.some((pt) => pt.unlocked && pt.stage === 'boiling' && matchesOrder(pt, customer.order))
        );
        drawCustomerCard(ctx, font, b.customers[i], customer, {
          selected: Boolean(customer && customer.id === st.selectedCustomerId),
          canDeliver,
        });
      }

      // 3. 砂锅灶台区 (3×2)
      const nextPrice = k.nextPotPrice();
      const canBuy = nextPrice !== null && st.coins >= nextPrice;
      for (const potRect of b.pots) {
        const pot = st.pots[potRect.id];
        drawClaypot(ctx, font, potRect, pot, {
          selected: pot.id === st.selectedPotId,
          animTime,
          canBuy: !pot.unlocked && pot.id === st.potsUnlocked && canBuy,
        });
      }

      // 4. 操作与垃圾桶快捷栏
      renderActionBar(ctx, font, b, st);

      // 5. 底部固定配料区
      ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
      roundRect(ctx, b.trayRect.x, b.trayRect.y, b.trayRect.w, b.trayRect.h, 16);
      ctx.fill();
      ctx.strokeStyle = '#dec6a4';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      for (const gh of b.groupHeaders) {
        drawText(ctx, font, gh.title, gh.x + 12, gh.y + gh.h / 2, 16, gh.color, 'left', gh.w - 24);
      }

      for (const ingRect of b.ingredients) {
        const item = INGREDIENT_MAP[ingRect.id];
        const status = k.getIngredientStatus(ingRect.id, st.selectedPotId);
        drawIngredientButton(ctx, font, ingRect, item, status);
      }

      // 6. 底部实时指引条
      const tb = b.tipBar;
      const toneColors = {
        info: { bg: '#3b2416', fg: '#fff4e0' },
        good: { bg: '#1e7e45', fg: '#ffffff' },
        warn: { bg: '#c76f12', fg: '#ffffff' },
        bad: { bg: '#b91c1c', fg: '#ffffff' },
      };
      const tone = toneColors[st.noticeTone] || toneColors.info;
      ctx.fillStyle = tone.bg;
      roundRect(ctx, tb.x, tb.y, tb.w, tb.h, 12);
      ctx.fill();
      drawText(ctx, font, st.notice, tb.x + tb.w / 2, tb.y + tb.h / 2, 19, tone.fg, 'center', tb.w - 24);

      // 7. 锅上飘字即时反馈（同锅多个飘字错开垂直间距，避免重叠）
      const perPotStack = {};
      for (let i = st.popups.length - 1; i >= 0; i--) {
        const pop = st.popups[i];
        const stackIdx = perPotStack[pop.potId] || 0;
        perPotStack[pop.potId] = stackIdx + 1;
        const potRect = b.pots[pop.potId] || b.pots[0];
        const px = potRect.x + potRect.w / 2;
        const py = potRect.y + potRect.h * 0.36 - pop.t * 46 - stackIdx * 28;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pop.t / 1.1);
        drawText(ctx, font, pop.text, px, py, 22, pop.color);
        ctx.restore();
      }
    },
  };
}
