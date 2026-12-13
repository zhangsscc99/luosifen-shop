// 详情页场景（独立文件，按需加载；遵守 container.md 详情页规范）：
//   - 2D 平涂手绘主厨作业台：顶部顾客 Q 版立绘排队 + 竖长订单卡、上方实木配料台、中段 6 口砂锅横向一排（可横滑/翻页）、前沿核心厨具栏
//   - 点料自动派锅：直接点加汤水/加米粉/配料/辣椒油/开火煮，自动派往最匹配的砂锅并切到可视区；保留先点锅再点料兜底
//   - 第 1 关教学关分步高亮引导 + 无失败惩罚；第 3 关起正式关零提示 + 经营失败必须重闯本关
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
import { storefront, worktop, hud, rail, potPager, dish, drawTutorialSpotlight, drawTimerIntroBanner, drawIntroOverlay, drawEntranceOverlay } from '../shop.js';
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
  let potOffset = 0;
  let drag = null;
  let cachedBox = null;
  let cachedKey = '';
  let cachedLayout = null;

  function getLayout() {
    if (!app || !app.box) return null;
    const k = app.store.kitchen;
    const visibleIds = k.getVisibleIngredients();
    const key = visibleIds.join(',') + '|' + String(offset) + '|' + String(potOffset);
    if (cachedBox === app.box && cachedKey === key && cachedLayout) return cachedLayout;
    cachedBox = app.box;
    cachedKey = key;
    cachedLayout = detailLayout(app.box, {
      ingOffset: offset,
      potOffset,
      ingredientIds: visibleIds,
    });
    potOffset = cachedLayout.potOffset;
    return cachedLayout;
  }

  function ensurePotVisible(potId) {
    const b = getLayout();
    if (!b || !Number.isInteger(potId)) return;
    if (potId < potOffset) {
      potOffset = Math.max(0, potId);
      cachedLayout = null;
    } else if (potId >= potOffset + b.visiblePotCount) {
      potOffset = Math.min(b.maxPotOffset, potId - b.visiblePotCount + 1);
      cachedLayout = null;
    }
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
            potOffset = 0;
            cachedLayout = null;
            app.vibrate();
          }
          app.invalidate();
        }
        return;
      }
      if (b.settlement.unlockIngBtn && inside(p, b.settlement.unlockIngBtn)) {
        const nextIng = st.settlement?.nextIngredient;
        if (nextIng) {
          const res = k.unlockIngredient(nextIng.id);
          if (res.ok) {
            cachedLayout = null;
            app.store.saveProgress();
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
          potOffset = 0;
          offset = null;
          cachedLayout = null;
          app.store.saveProgress();
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      return;
    }

    // 开场介绍阶段：仅响应「跳过」与「下一步 / 开始营业」，彻底拦截其余台面点击
    if (st.stage === 'intro') {
      if (inside(p, b.intro.skipBtn)) {
        const res = k.skipIntro();
        if (res.ok) {
          app.store.markIntroSeen?.();
          app.store.saveProgress?.();
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      if (inside(p, b.intro.nextBtn)) {
        const res = k.advanceIntro();
        if (res.ok && res.done) {
          app.store.markIntroSeen?.();
          app.store.saveProgress?.();
        }
        if (res.ok) app.vibrate();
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

    // 客人入店走路 / 分步报单演出期间：拦截全部加料/开火/出餐/买锅操作，给出友好提示
    if (st.stage !== 'cookable') {
      k.addWater();
      app.vibrate();
      app.invalidate();
      return;
    }

    if (b.rack && inside(p, b.rack)) {
      offset = b.compact
        ? (b.offset === b.maxOffset ? 0 : Math.min(b.maxOffset, b.offset + b.ingredients.length))
        : (offset === null ? 0 : null);
      cachedLayout = null;
      app.invalidate();
      return;
    }

    // 0. 6 口砂锅横向翻页与总览条点选
    if (b.potPrev && inside(p, b.potPrev)) {
      if (potOffset > 0) {
        potOffset -= 1;
        cachedLayout = null;
        app.vibrate();
        app.invalidate();
      }
      return;
    }
    if (b.potNext && inside(p, b.potNext)) {
      if (potOffset < b.maxPotOffset) {
        potOffset += 1;
        cachedLayout = null;
        app.vibrate();
        app.invalidate();
      }
      return;
    }
    if (b.potMiniBar && inside(p, b.potMiniBar)) {
      const ratio = Math.max(0, Math.min(0.9999, (p.x - b.potMiniBar.x) / b.potMiniBar.w));
      const slotId = Math.floor(ratio * MAX_POTS);
      if (st.pots[slotId]?.unlocked) {
        k.selectPot(slotId);
      }
      if (b.maxPotOffset > 0) {
        potOffset = Math.max(0, Math.min(b.maxPotOffset, slotId - Math.floor(b.visiblePotCount / 2)));
        cachedLayout = null;
      }
      app.vibrate();
      app.invalidate();
      return;
    }

    // 1. 顾客队列点击：若当前选中锅沸腾且匹配 -> 直接端粉交付！否则聚焦该顾客单
    for (let i = 0; i < b.customers.length; i++) {
      if (!inside(p, b.customers[i])) continue;
      const customer = st.queueCap === 1 ? st.customers[0] : st.customers[i];
      if (!customer) return;
      const curPot = st.pots[st.selectedPotId];
      if (curPot && curPot.stage === 'boiling' && matchesOrder(curPot, customer.order)) {
        const res = k.servePot(curPot.id, customer.id);
        if (res.ok) {
          app.store.saveProgress();
          app.vibrate();
        }
      } else {
        const readyPot = st.pots.find((pt) => pt.unlocked && pt.stage === 'boiling' && matchesOrder(pt, customer.order));
        if (readyPot) {
          const res = k.servePot(readyPot.id, customer.id);
          if (res.ok) {
            ensurePotVisible(readyPot.id);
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

    // 2. 横向砂锅灶台点击：未解锁 -> 尝试买锅；沸腾 -> 选中或直接交付；糊锅 -> 立即清理；其余 -> 选中锅（精确兜底）
    for (const potRect of b.pots) {
      if (!inside(p, potRect)) continue;
      const pot = st.pots[potRect.id];
      if (!pot.unlocked) {
        const res = k.buyPot();
        if (res.ok) {
          ensurePotVisible(res.potIndex);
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

    // 3. 前沿厨具操作栏（全部走自动派锅，不要求先点锅）
    if (inside(p, b.actions.water)) {
      const res = k.addWater();
      if (res.ok) {
        ensurePotVisible(res.potId);
        app.vibrate();
      }
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.noodles)) {
      const res = k.addNoodles();
      if (res.ok) {
        ensurePotVisible(res.potId);
        app.vibrate();
      }
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.bowl)) {
      const res = k.servePot();
      if (res.ok) {
        ensurePotVisible(st.selectedPotId);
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
        if (res.ok) {
          ensurePotVisible(res.potId);
          app.vibrate();
        } else if (res.spoiled) {
          ensurePotVisible(st.selectedPotId);
          app.vibrate();
        } else {
          const boilingPot = st.pots.find((pt) => pt.unlocked && pt.stage === 'boiling');
          if (boilingPot) {
            const served = k.servePot(boilingPot.id);
            if (served.ok) {
              ensurePotVisible(boilingPot.id);
              app.store.saveProgress();
              app.vibrate();
            }
          }
        }
      }
      app.invalidate();
      return;
    }
    if (inside(p, b.actions.trash)) {
      const res = k.trashPot();
      if (res.ok) {
        ensurePotVisible(st.selectedPotId);
        app.store.saveProgress();
        app.vibrate();
      }
      app.invalidate();
      return;
    }

    // 4. 砂锅上方的配料台（锁定碟点按用金币永久解锁；已解锁碟点按自动派锅加料）
    for (const ingRect of b.ingredients) {
      if (!inside(p, ingRect)) continue;
      if (!k.isIngredientUnlocked(ingRect.id)) {
        const res = k.unlockIngredient(ingRect.id);
        if (res.ok) {
          cachedLayout = null;
          app.store.saveProgress();
          app.vibrate();
        } else if (res.blocked) {
          app.vibrate();
        }
        app.invalidate();
        return;
      }
      const res = k.addIngredient(ingRect.id);
      if (res.ok || res.spoiled) {
        ensurePotVisible(res.potId ?? st.selectedPotId);
        app.vibrate();
      } else if (res.blocked) {
        app.vibrate();
      }
      app.invalidate();
      return;
    }
  }

  function renderSettlement(ctx, font, b, st) {
    const s = st.settlement;
    if (!s) return;
    const card = b.settlement.card;
    const isFail = Boolean(s.failed);

    // 2D 平涂木框账本结算卡（画布内完整结算界面，非 DOM 弹窗）
    ctx.fillStyle = isFail ? '#fff5f4' : '#fff9ec';
    roundRect(ctx, card.x, card.y, card.w, card.h, 24);
    ctx.fill();
    ctx.strokeStyle = isFail ? '#c92a2a' : '#b86a28';
    ctx.lineWidth = 4.5;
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

    const btnTop = isFail ? b.settlement.retryLevelBtn.y : b.settlement.unlockIngBtn.y;
    const availForRowsAndCallout = btnTop - ledgerY - 14;
    const needCallout = isFail || s.tutorialJustEnded;
    const calloutH = needCallout ? 88 : 0;
    const rowH = Math.min(58, Math.floor((availForRowsAndCallout - calloutH - (needCallout ? 10 : 0)) / rows.length));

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
      ctx.fillStyle = '#fff1d6';
      roundRect(ctx, ledgerX, calloutY, ledgerW, calloutH, 14);
      ctx.fill();
      ctx.strokeStyle = '#d9531e';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      drawText(ctx, font, '教学关结束：我看不到提示了！', cx, calloutY + 30, 22, '#b91c1c', 'center', ledgerW - 24);
      drawText(ctx, font, '后面没有提示了，靠你自己看订单', cx, calloutY + 66, 20, '#8f340c', 'center', ledgerW - 24);
    } else if (b.settlement.unlockIngBtn.y - calloutY >= 78) {
      const tipBoxH = Math.min(76, b.settlement.unlockIngBtn.y - calloutY - 12);
      ctx.fillStyle = '#fff3d6';
      roundRect(ctx, ledgerX, calloutY + 4, ledgerW, tipBoxH, 14);
      ctx.fill();
      ctx.strokeStyle = '#d69738';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      drawText(ctx, font, '赚到金币啦！先选买新砂锅或解锁新配菜，再去下一关', cx, calloutY + 4 + tipBoxH / 2, 20, '#7c3a10', 'center', ledgerW - 24);
    }

    // 解锁新配菜商店按钮（赚了钱后自主选择买锅或解锁新配菜）
    const ub = b.settlement.unlockIngBtn;
    const nextIng = s.nextIngredient;
    const canUnlockIng = Boolean(nextIng && s.coins >= nextIng.unlockPrice);
    ctx.fillStyle = canUnlockIng ? '#1c8468' : '#d8cfc4';
    roundRect(ctx, ub.x, ub.y, ub.w, ub.h, 18);
    ctx.fill();
    if (canUnlockIng) {
      ctx.strokeStyle = '#9ef0c8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const ingTitle = nextIng ? ('解锁新配菜：' + nextIng.name) : '全部 13 样配菜已解锁';
    const ingSub = nextIng
      ? (canUnlockIng ? ('花费 ¥' + nextIng.unlockPrice + '（永久解锁，后续关卡可用）') : ('需 ¥' + nextIng.unlockPrice + '（金币不足）'))
      : '满配招牌菜单已齐备';
    drawText(ctx, font, ingTitle, ub.x + ub.w / 2, ub.y + ub.h * 0.37, 24, canUnlockIng ? '#fff' : '#6f6458', 'center', ub.w - 20);
    drawText(ctx, font, ingSub, ub.x + ub.w / 2, ub.y + ub.h * 0.73, 18, canUnlockIng ? '#e4fff2' : '#85796c', 'center', ub.w - 20);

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
      cachedKey = '';
      if (loadedLevels) app.store.kitchen.setLevels(loadedLevels);
      app.store.kitchen.enterDetailScene();
    },

    unmount() {
      cachedBox = null;
      cachedLayout = null;
      cachedKey = '';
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
      cachedKey = '';
    },

    setPotOffset(next) {
      potOffset = Math.max(0, Math.min(MAX_POTS - 1, Number(next) || 0));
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
      if (!b) return;
      if (type === 'pointerdown') {
        drag = null;
        if (!paused && app.store.kitchen.state.phase === 'playing' && app.store.kitchen.state.stage === 'cookable') {
          if (b.maxPotOffset > 0 && inside(p, b.stoveRect)) {
            drag = { kind: 'pot', start: p, offset: potOffset, moved: false };
            return;
          }
          if (b.offset !== null && inside(p, b.trayRect) && (!b.rack || !inside(p, b.rack))) {
            drag = { kind: 'ing', start: p, offset: b.offset, moved: false };
            return;
          }
        }
        handleTap(p);
      } else if (drag && type === 'pointercancel') {
        drag = null;
      } else if (drag) {
        const dx = drag.start.x - p.x;
        if (Math.abs(dx) > 18 || Math.abs(drag.start.y - p.y) > 18) drag.moved = true;
        if (drag.kind === 'pot') {
          const stepW = Math.max(120, (b.pots[0]?.w || 200) * 0.65);
          const nextPotOffset = Math.max(0, Math.min(b.maxPotOffset, drag.offset + Math.round(dx / stepW)));
          if (nextPotOffset !== potOffset) {
            potOffset = nextPotOffset;
            cachedLayout = null;
            app.invalidate();
          }
        } else if (drag.kind === 'ing') {
          const stepW = Math.max(80, (b.ingredients[0]?.w || 110) * 0.72);
          const nextIngOffset = Math.max(0, Math.min(b.maxOffset, drag.offset + Math.round(dx / stepW)));
          if (nextIngOffset !== offset) {
            offset = nextIngOffset;
            cachedLayout = null;
            app.invalidate();
          }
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

      const counter = b.worktopTop - 6;
      storefront(ctx, b.hud.y, counter, Math.max(720, b.box.right + 16));
      if (st.phase !== 'settlement' && st.stage !== 'intro') queue(ctx, font, b, st, animTime);
      worktop(ctx, counter, st.phase === 'settlement' ? b.box.bottom : b.stoveRect, b.box.bottom);
      if (st.stage !== 'intro') hud(ctx, font, b, st, paused);
      if (st.phase === 'settlement') {
        renderSettlement(ctx, font, b, st);
        return;
      }

      const guide = paused ? null : k.getTutorialGuide();
      rail(ctx, font, b, k, paused, guide, animTime);
      potPager(ctx, font, b, k, animTime);

      const price = k.nextPotPrice();
      for (const r of b.pots) {
        const isPotGuide = Boolean(
          guide && (
            (guide.targetType === 'pot' && guide.targetId === r.id) ||
            (guide.step === 'serve' && guide.potId === r.id)
          )
        );
        drawClaypot(ctx, font, r, st.pots[r.id], {
          selected: r.id === st.selectedPotId,
          animTime,
          next: r.id === st.potsUnlocked,
          canBuy: r.id === st.potsUnlocked && st.coins >= price,
          guideHighlight: isPotGuide,
        });
      }

      const curPot = st.pots[st.selectedPotId];
      for (const r of Object.values(b.actions)) {
        const isActionGuide = Boolean(guide && guide.targetType === 'action' && guide.targetId === r.id);
        vessel(ctx, font, r, curPot, st.isTutorial, isActionGuide, animTime);
      }

      // 飘字反馈（按锅 id 定位到当前可见横排砂锅上，避免越界）
      const seen = new Set();
      for (let i = st.popups.length - 1; i >= 0; i--) {
        const pop = st.popups[i];
        if (seen.has(pop.potId)) continue;
        seen.add(pop.potId);
        const r = b.pots.find((item) => item.id === pop.potId);
        const px = r ? r.x + r.w / 2 : b.stoveRect.x + b.stoveRect.w / 2;
        const py = r ? r.y + r.h * 0.28 : b.stoveRect.y + b.stoveRect.h * 0.25;
        const maxW = r ? r.w - 10 : b.stoveRect.w - 40;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - pop.t / 1.1);
        lettering(ctx, font, pop.text, px, py - pop.t * 35, 25, '#fff6ab', '#822716', maxW);
        ctx.restore();
      }

      // BRIEF-v5：开场介绍覆层（首次进详情页播一次）
      if (st.stage === 'intro') {
        drawIntroOverlay(ctx, font, b, st, animTime);
        return;
      }

      // BRIEF-v5：客人入店过场 & 分步订单 reveal & 报单气泡
      if (st.stage === 'customer_walk_in' || st.stage === 'order_reveal') {
        drawEntranceOverlay(ctx, font, b, st, animTime);
        return;
      }

      // 第 1 关教学聚光引导（聚光高亮目标 + 全屏压暗周围 + 大字高对比气泡 + 持续轻微抖动）
      if (guide) {
        let targetRect = null;
        let drawTargetFn = null;
        if (guide.targetType === 'action' && b.actions[guide.targetId]) {
          targetRect = b.actions[guide.targetId];
          drawTargetFn = () => vessel(ctx, font, targetRect, curPot, st.isTutorial, true, animTime);
        } else if (guide.targetType === 'ingredient') {
          targetRect = b.ingredients.find((item) => item.id === guide.targetId) || null;
          if (targetRect) {
            drawTargetFn = () => dish(ctx, font, targetRect, k.getIngredientStatus(targetRect.id), true, animTime);
          }
        } else if (guide.targetType === 'pot') {
          targetRect = b.pots.find((item) => item.id === guide.targetId) || null;
          if (targetRect) {
            drawTargetFn = () => drawClaypot(ctx, font, targetRect, st.pots[targetRect.id], {
              selected: targetRect.id === st.selectedPotId,
              animTime,
              next: targetRect.id === st.potsUnlocked,
              canBuy: targetRect.id === st.potsUnlocked && st.coins >= price,
              guideHighlight: true,
            });
          }
        }
        if (targetRect && drawTargetFn) {
          drawTutorialSpotlight(ctx, font, b, guide, targetRect, drawTargetFn, animTime, st);
        } else if (st.timerIntroBannerTimer > 0) {
          drawTimerIntroBanner(ctx, font, b, st);
        }
      } else if (st.timerIntroBannerTimer > 0) {
        drawTimerIntroBanner(ctx, font, b, st);
      }
    },
  };
}
