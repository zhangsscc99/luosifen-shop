// Feed 场景（独立文件，遵守 container.md Feed 规范）：
//   - 只支持独立单击（singleTap 抬手确认），禁用双击、连击、滑动、拖拽、长按
//   - 所有按钮与文字在 app.box 安全区内，热区 ≥ 88×88
//   - 无业务弹窗、Toast、二级面板；不自建「进入详情」按钮，使用平台侧主按钮
//   - 与详情页共享 app.store.kitchen 金币与进度：Feed 试煮一碗赚的金币进详情页继续用！

import { singleTap, inside } from '../tap.js';
import { feedLayout } from '../layout.js';
import { drawBackdrop, drawText, lettering, box, local } from '../renderer.js';
import { drawClaypot, vessel } from '../cookware.js';
import { storefront, worktop } from '../shop.js';
import { character } from '../patrons.js';
import { food, porcelain } from '../food.js';

const STEPS = [
  { stage: 'empty', label: '① 点此加螺蛳汤水', hint: '开局试煮一碗中辣螺蛳粉（不要葱）', soupStep: '空锅' },
  { stage: 'broth', label: '② 点此加柳州米粉', hint: '热汤滚起，放入劲道干米粉', soupStep: '已加汤' },
  { stage: 'seasoning', label: '③ 点此加酸笋腐竹', hint: '避开忌口葱花，放入灵魂配料', soupStep: '加标配' },
  { stage: 'seasoning', label: '④ 点此加 2 勺辣椒油', hint: '中辣 2 勺红油，香味扑鼻！', soupStep: '加辣油' },
  { stage: 'boiling', label: '⑤ 沸腾！点此端给顾客 (+¥32)', hint: '黄金沸腾窗口！马上倒入碗中交付', soupStep: '沸腾中' },
];

export function createScene() {
  let app = null;
  let stepIndex = 0;
  let bowlsServed = 0;
  let animTime = 0;
  let burstText = '';
  let burstTimer = 0;
  let pressed = false;
  const tap = singleTap();

  function makeDemoPot() {
    const cur = STEPS[stepIndex];
    return {
      id: 0,
      unlocked: true,
      stage: cur.stage,
      subStep: stepIndex >= 3 ? 'finish' : 'base',
      targetCustomerId: 1,
      order: { spice: 2, avoid: ['cong'] },
      added: stepIndex >= 3 ? ['suansun', 'fuzhu', 'muer', 'huasheng'] : (stepIndex >= 2 ? ['suansun', 'fuzhu'] : []),
      chiliSpoons: stepIndex >= 4 ? 2 : 0,
      cookTimer: 0,
      cookDuration: 4,
      boilTimer: 5.5,
      boilWindow: 6,
    };
  }

  function advanceDemo() {
    if (stepIndex < STEPS.length - 1) {
      stepIndex += 1;
      burstText = stepIndex === 1 ? '+螺蛳汤' : stepIndex === 2 ? '+米粉' : stepIndex === 3 ? '+酸笋腐竹' : '沸腾! 快出锅!';
      burstTimer = 0.9;
    } else {
      stepIndex = 0;
      bowlsServed += 1;
      app.store.addFeedBonus(32);
      burstText = '交付成功 +¥32 金币!';
      burstTimer = 1.2;
    }
    app.vibrate();
    app.invalidate();
  }

  return {
    mount(hostApp) {
      app = hostApp;
      pressed = false;
      tap.cancel();
    },

    unmount() {
      pressed = false;
      tap.cancel();
      app = null;
    },

    onLayout() {
      pressed = false;
      tap.cancel();
    },

    cancelPress() {
      pressed = false;
      tap.cancel();
    },

    update(dt) {
      animTime += dt;
      if (burstTimer > 0) burstTimer = Math.max(0, burstTimer - dt);
      return stepIndex === 4 || burstTimer > 0;
    },

    onPointer(type, p, e) {
      if (!app || !app.box) return;
      const b = feedLayout(app.box);
      const hitTarget = inside(p, b.actionBtn) ? 'action' : (inside(p, b.potHit) ? 'pot' : null);
      if (type === 'pointerdown') pressed = Boolean(hitTarget);
      if (type === 'pointerup' || type === 'pointercancel') pressed = false;
      const tapped = tap.handle(type, p, e, hitTarget);
      if (tapped) advanceDemo();
      app.invalidate();
    },

    render(ctx) {
      if (!app) return;
      drawBackdrop(ctx, app.canvas);
      if (!app.box) return;

      const b = feedLayout(app.box);
      const font = app.font;
      const kitchen = app.store.kitchen.state;
      const cur = STEPS[stepIndex];

      app.applyDesignTransform(ctx);

      const oc = b.orderCard;
      const edge = oc.y + oc.h + 26;
      const ab = b.actionBtn;
      storefront(ctx, b.headerY - 50, edge);
      character(ctx, oc.x + oc.w * .2, edge, oc.w * .32, oc.h * 1.38, 1, 1);
      worktop(ctx, edge, ab.y + ab.h + 35, ab.y + ab.h + 45);
      box(ctx, b.cx - 165, b.headerY - 47, 330, 75, 24, '#8e3026', '#ffce76', 5);
      lettering(ctx, font, '螺蛳粉小店', b.cx, b.headerY - 10, 47, '#ffedb0', '#542329', 305);
      const x = oc.x + oc.w * .68;
      const w = oc.w * .61;
      box(ctx, x - w / 2, oc.y - 9, w, oc.h + 14, 15, '#fff1cc', '#7d3d2c', 4);
      drawText(ctx, font, '中辣 2勺 · 不要葱', x, oc.y + 23, 28, '#a72c19', 'center', w - 12);
      drawText(ctx, font, '金币 ¥' + kitchen.coins + ' · 已出餐 ' + (kitchen.servedCount + bowlsServed) + ' 碗', x, oc.y + 69, 23, '#723e23', 'center', w - 12);
      drawText(ctx, font, cur.hint, x, oc.y + oc.h - 27, 22, '#6b4937', 'center', w - 14);

      const pot = makeDemoPot();
      drawClaypot(ctx, font, b.potHit, pot, { selected: true, animTime, demo: true });
      for (const [i, id] of ['water', 'noodles'].entries()) {
        vessel(ctx, font, { id, x: b.cx + (i ? 143 : -263), y: b.potHit.y + 48, w: 120, h: 135 }, pot, false);
      }
      const d = Math.min(117, oc.w / 4);
      for (const [i, id] of ['suansun', 'muer', 'fuzhu', 'chili'].entries()) {
        porcelain(ctx, b.cx + (i - 1.5) * d, ab.y - 61, d * .94);
        food(ctx, id, b.cx + (i - 1.5) * d, ab.y - 67, d * .78);
      }
      if (burstTimer > 0 && burstText) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, burstTimer * 1.4);
        lettering(ctx, font, burstText, b.cx, b.potHit.y + burstTimer * 35, 30, '#fff8d0', '#a9311a', oc.w);
        ctx.restore();
      }
      local(ctx, b.cx, ab.y + ab.h / 2, pressed ? .96 : 1);
      box(ctx, -ab.w / 2, -ab.h / 2, ab.w, ab.h, 38, stepIndex === 4 ? '#1f8558' : '#c4391a', '#ffd673', 5);
      drawText(ctx, font, cur.label, 0, 0, 31, '#fff6d6', 'center', ab.w - 20);
      ctx.restore();
    },
  };
}
