// 详情页场景（独立文件，按需加载；遵守 container.md 详情页规范）：
//   - 2~6 口砂锅经营主循环：顾客随机排队、耐心条、加汤→加粉→配料区按序加料→开火煮→沸腾黄金窗口交付
//   - 底部固定配料区（必配底料 / 点单加菜 / 佐料与辣油），忌口项红叉警示，误加/辣度错只能丢垃圾桶扣损失
//   - 每关结束在画布内渲染营业金币结算面板（收入/损失/净赚/完成单数/准确率），支持买锅并进下一关
//   - 全部控件位于 app.box 安全区内，命中区 ≥ 88×88 且互不重叠，无业务弹窗/Toast

import {
  MAX_POTS,
  matchesOrder,
} from '../kitchen.js';
import { detailLayout } from '../layout.js';
import { inside } from '../tap.js';
import {
  THEME,
  roundRect,
  drawBackdrop,
  drawText,
  lettering,
} from '../renderer.js';
import { drawClaypot, vessel } from '../cookware.js';
import { storefront, worktop, hud, rail } from '../shop.js';
import { queue } from '../patrons.js';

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
  let paused = false;
  let offset = null;
  let drag = null;
  let cachedBox = null;
  let cachedLayout = null;

  function getLayout() {
    if (!app || !app.box) return null;
    if (cachedBox === app.box && cachedLayout) return cachedLayout;
    cachedBox = app.box;
    cachedLayout = detailLayout(app.box, offset);
    return cachedLayout;
  }

  function handleTap(p) {
    const b = getLayout();
    if (!b) return;
    const k = app.store.kitchen;
    const st = k.state;

    // 结算阶段交互
    if (st.phase === 'settlement') {
      if (st.settlement?.failed) {
        // 经营失败结算页：只提供「重闯本关」，严禁买锅或跳过本关
        if (inside(p, b.settlement.retryLevelBtn)) {
          const res = k.retryLevel();
          if (res.ok) {
            app.vibrate();
          }
          app.invalidate();
        }
        return;
      }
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
        const res = k.startNextLevel();
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      return;
    }

    if (inside(p, b.pause)) {
      paused = !paused;
      app.invalidate();
      return;
    }
    if (paused) return;
    if (inside(p, b.rack)) {
      offset = b.compact ? (b.offset === b.maxOffset ? 0 : Math.min(b.maxOffset, b.offset + b.ingredients.length))
        : offset === null ? 0 : null;
      cachedLayout = null;
      app.invalidate();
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
    if (inside(p, b.actions.bowl)) {
      const res = k.servePot(st.selectedPotId);
      if (res.ok) {
        app.store.saveProgress();
        app.vibrate();
      }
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

    // 4. 底部配料区（未解锁碟子点按用金币永久解锁；已解锁碟子点按立即加料）
    for (const ingRect of b.ingredients) {
      if (!inside(p, ingRect)) continue;
      if (!k.isIngredientUnlocked(ingRect.id)) {
        const res = k.unlockIngredient(ingRect.id);
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        } else if (res.blocked) {
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      const res = k.addIngredient(ingRect.id);
      if (res.ok || res.spoiled || res.blocked) app.vibrate();
      app.invalidate();
      return;
    }
  }

  function renderSettlement(ctx, font, b, st) {
    const s = st.settlement;
    if (!s) return;
    const card = b.settlement.card;
    const isFail = Boolean(s.failed);

    // 卡片背景（画布内完整结算界面，非 DOM 弹窗）
    ctx.fillStyle = isFail ? '#fff6f6' : '#fffaf0';
    roundRect(ctx, card.x, card.y, card.w, card.h, 24);
    ctx.fill();
    ctx.strokeStyle = isFail ? '#d62828' : '#d98a1c';
    ctx.lineWidth = 4;
    ctx.stroke();

    const cx = card.x + card.w / 2;
    drawText(
      ctx,
      font,
      isFail ? ('第 ' + s.level + ' 关 · 经营失败') : ('第 ' + s.level + ' 关 · 打烊通关'),
      cx,
      card.y + 54,
      36,
      isFail ? '#b91c1c' : THEME.ink,
      'center',
      card.w - 40
    );

    let subTitle = s.title + (s.isTutorial ? '（教学关）' : '（正式关）');
    if (isFail) {
      if (s.failReason === 'too_many_fails') subTitle = '连续失误达上限，口碑受损打烊';
      else if (s.failReason === 'loss_limit') subTitle = '失误损失达到上限 ¥' + s.maxLoss + '，资金链断裂';
      else subTitle = '未达本关经营目标（需 ≥' + s.targetServed + '单 且净赚 ≥¥' + s.minNetCoins + '）';
    }
    drawText(ctx, font, subTitle, cx, card.y + 96, 20, isFail ? '#c02020' : THEME.inkSoft, 'center', card.w - 40);

    // 账本明细区
    const ledgerX = card.x + 28;
    const ledgerY = card.y + 124;
    const ledgerW = card.w - 56;
    const rows = [
      { label: '本关营业收入', value: '+¥' + s.revenue, color: '#1f9d55' },
      { label: '失误损失（丢桶/糊锅/气走）', value: '-¥' + s.loss, color: s.loss > 0 ? '#d62828' : THEME.inkSoft },
      { label: '本关净赚金币（收入-损失）', value: (s.net >= 0 ? '+¥' : '-¥') + Math.abs(s.net), color: s.net >= 0 ? '#c97610' : '#d62828', bold: true },
      { label: '完成单数 / 准确率', value: s.servedCount + '/' + s.targetServed + ' 单  ·  ' + s.accuracy + '%', color: THEME.ink },
      { label: '失误明细（丢桶/糊锅/气走）', value: s.trashCount + ' / ' + s.burntCount + ' / ' + s.angryLeaves, color: THEME.inkSoft },
      { label: '当前钱包金币', value: '¥' + s.coins, color: '#c97610', bold: true },
      { label: '砂锅 / 已解锁配料', value: s.potsUnlocked + '/' + MAX_POTS + ' 口 · ' + s.unlockedCount + '/' + s.totalIngredients + ' 碟', color: THEME.ink },
    ];

    const btnTop = b.settlement.retryLevelBtn.y;
    const availForRowsAndCallout = btnTop - ledgerY - 16;
    const needCallout = isFail || s.tutorialJustEnded;
    const calloutH = needCallout ? 96 : 0;
    const rowH = Math.min(64, Math.floor((availForRowsAndCallout - calloutH - (needCallout ? 14 : 0)) / rows.length));

    rows.forEach((row, idx) => {
      const ry = ledgerY + idx * rowH;
      ctx.fillStyle = idx % 2 === 0 ? (isFail ? '#fceaea' : '#f7ecd9') : '#fffdf8';
      roundRect(ctx, ledgerX, ry, ledgerW, rowH - 6, 12);
      ctx.fill();
      drawText(ctx, font, row.label, ledgerX + 16, ry + (rowH - 6) / 2, row.bold ? 22 : 20, THEME.ink, 'left', ledgerW * 0.62);
      drawText(ctx, font, row.value, ledgerX + ledgerW - 16, ry + (rowH - 6) / 2, row.bold ? 26 : 22, row.color, 'right');
    });

    const calloutY = ledgerY + rows.length * rowH + 10;

    if (isFail) {
      // 经营失败说明卡
      ctx.fillStyle = '#fde2e2';
      roundRect(ctx, ledgerX, calloutY, ledgerW, calloutH, 14);
      ctx.fill();
      ctx.strokeStyle = '#d62828';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawText(ctx, font, '经营失败！不可跳过，不可靠买锅绕过', cx, calloutY + 30, 21, '#b91c1c', 'center', ledgerW - 24);
      drawText(
        ctx,
        font,
        '重闯将把金币复位至本关开局 ¥' + s.shiftStartCoins + ' 并清空本关进度',
        cx,
        calloutY + 66,
        18,
        '#7f1d1d',
        'center',
        ledgerW - 24
      );

      // 唯一按钮：重闯本关
      const rb = b.settlement.retryLevelBtn;
      ctx.fillStyle = '#d62828';
      roundRect(ctx, rb.x, rb.y, rb.w, rb.h, 18);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3.5;
      ctx.stroke();
      drawText(ctx, font, '重闯本关', rb.x + rb.w / 2, rb.y + rb.h * 0.38, 28, '#fff', 'center', rb.w - 20);
      drawText(
        ctx,
        font,
        '复位金币与第 ' + s.level + ' 关进度重新挑战',
        rb.x + rb.w / 2,
        rb.y + rb.h * 0.74,
        18,
        '#ffe8e8',
        'center',
        rb.w - 20
      );
      return;
    }

    if (s.tutorialJustEnded) {
      // 教学关结束过渡说明卡
      ctx.fillStyle = '#fff1d6';
      roundRect(ctx, ledgerX, calloutY, ledgerW, calloutH, 14);
      ctx.fill();
      ctx.strokeStyle = '#d9531e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      drawText(ctx, font, '教学关结束：我看不到提示了！', cx, calloutY + 30, 22, '#b91c1c', 'center', ledgerW - 24);
      drawText(ctx, font, '后面没有提示了，靠你自己看订单', cx, calloutY + 66, 20, '#8f340c', 'center', ledgerW - 24);
    }

    // 买锅按钮（仅通关结算可用）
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

    // 下一关按钮
    const nb = b.settlement.nextLevelBtn;
    ctx.fillStyle = '#1f9d55';
    roundRect(ctx, nb.x, nb.y, nb.w, nb.h, 18);
    ctx.fill();
    ctx.strokeStyle = '#a3f0c2';
    ctx.lineWidth = 3;
    ctx.stroke();
    drawText(ctx, font, '进入第 ' + (s.level + 1) + ' 关', nb.x + nb.w / 2, nb.y + nb.h / 2, 26, '#fff', 'center', nb.w - 16);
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

    cancelPress() {
      drag = null;
    },

    onLayout() {
      drag = null;
      offset = null;
      cachedBox = null;
      cachedLayout = null;
    },

    update(dt) {
      if (paused) return false;
      animTime += dt;
      const k = app.store.kitchen;
      const prevPhase = k.state.phase;
      k.tick(dt);
      if (prevPhase !== 'settlement' && k.state.phase === 'settlement' && !k.state.settlement?.failed) {
        app.store.saveProgress();
      }
      return true;
    },

    onPointer(type, p) {
      if (!app || !app.box) return;
      const b = getLayout();
      if (type === 'pointerdown') {
        drag = null;
        if (!paused && b.offset !== null && app.store.kitchen.state.phase === 'playing'
            && inside(p, b.trayRect) && !inside(p, b.rack) && !inside(p, b.actions.trash)) {
          drag = { start: p, offset: b.offset, moved: false };
        } else handleTap(p);
      } else if (drag && type === 'pointercancel') {
        drag = null;
      } else if (drag) {
        const dx = drag.start.x - p.x;
        if (Math.abs(dx) > 16 || Math.abs(drag.start.y - p.y) > 16) drag.moved = true;
        const step = Math.round(dx / (b.ingredients[0].w * .72));
        offset = Math.max(0, Math.min(b.maxOffset, drag.offset + step));
        if (offset !== b.offset) {
          cachedLayout = null;
          app.invalidate();
        }
        if (type === 'pointerup') {
          if (!drag.moved) handleTap(drag.start);
          drag = null;
        }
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

      const counter = b.pots[0].y - 6;
      storefront(ctx, b.hud.y, counter);
      if (st.phase !== 'settlement') queue(ctx, font, b, st);
      worktop(ctx, counter, b.tipBar.y, b.box.bottom);
      hud(ctx, font, b, st, paused);
      if (st.phase === 'settlement') {
        renderSettlement(ctx, font, b, st);
        return;
      }

      const price = k.nextPotPrice();
      for (const r of b.pots) {
        drawClaypot(ctx, font, r, st.pots[r.id], {
          selected: r.id === st.selectedPotId,
          animTime,
          next: r.id === st.potsUnlocked,
          canBuy: r.id === st.potsUnlocked && st.coins >= price,
        });
      }
      rail(ctx, font, b, k, paused);
      for (const r of Object.values(b.actions)) vessel(ctx, font, r, st.pots[st.selectedPotId], st.isTutorial);

      // Keep rapid taps from building a stack of labels over the food.
      const seen = new Set();
      for (let i = st.popups.length - 1; i >= 0; i--) {
        const pop = st.popups[i];
        if (seen.has(pop.potId)) continue;
        seen.add(pop.potId);
        const r = b.pots[pop.potId];
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pop.t / 1.1);
        lettering(ctx, font, pop.text, r.x + r.w / 2, r.y + r.h * .32 - pop.t * 35,
          25, '#fff6ab', '#822716', r.w - 10);
        ctx.restore();
      }
    },
  };
}
