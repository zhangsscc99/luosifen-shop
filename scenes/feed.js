// Feed 场景（独立文件，遵守 container.md Feed 规范）：
//   - 只支持独立单击（singleTap 抬手确认），禁用双击、连击、滑动、拖拽、长按
//   - 所有按钮与文字在 app.box 安全区内，热区 ≥ 88×88
//   - 无业务弹窗、Toast、二级面板；不自建「进入详情」按钮，使用平台侧主按钮
//   - 与详情页共享 app.store.kitchen 金币与进度：Feed 试煮一碗赚的金币进详情页继续用！

import { singleTap, inside } from '../tap.js';
import { feedLayout } from '../layout.js';
import { THEME, roundRect, drawBackdrop, drawText, drawClaypot } from '../renderer.js';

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

      // 招牌标题与金币状态
      const signW = Math.min(340, b.box.right - b.box.left - 32);
      ctx.fillStyle = '#3b2416';
      roundRect(ctx, b.cx - signW / 2, b.headerY - 36, signW, 68, 18);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
      drawText(ctx, font, '螺蛳粉小店', b.cx, b.headerY - 2, 40, '#ffd166');
      drawText(
        ctx,
        font,
        '金币 ¥' + kitchen.coins + '  ·  已出餐 ' + (kitchen.servedCount + bowlsServed) + ' 碗  ·  ' + kitchen.potsUnlocked + '/6口锅',
        b.cx,
        b.subHeaderY,
        22,
        THEME.inkSoft,
        'center',
        b.box.right - b.box.left - 12
      );

      // 顾客示范订单卡
      const oc = b.orderCard;
      ctx.fillStyle = THEME.card;
      roundRect(ctx, oc.x, oc.y, oc.w, oc.h, 18);
      ctx.fill();
      ctx.strokeStyle = THEME.cardBorder;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      drawText(ctx, font, '顾客点单：中辣 2勺 · 不要葱 · 加猪脚', oc.x + oc.w / 2, oc.y + oc.h * 0.32, 24, THEME.ink, 'center', oc.w - 24);
      ctx.fillStyle = '#fde4e4';
      roundRect(ctx, oc.x + 22, oc.y + oc.h * 0.54, oc.w - 44, 42, 12);
      ctx.fill();
      drawText(ctx, font, cur.hint, oc.x + oc.w / 2, oc.y + oc.h * 0.54 + 21, 20, '#b5281c', 'center', oc.w - 60);

      // 中心砂锅
      drawClaypot(ctx, font, b.potHit, makeDemoPot(), { selected: true, animTime });

      // 漂浮即时反馈文字（画布内，无 Toast/弹窗）
      if (burstTimer > 0 && burstText) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, burstTimer * 1.4);
        drawText(ctx, font, burstText, b.cx, b.potHit.y - 16 - (1.2 - burstTimer) * 28, 30, '#d93223');
        ctx.restore();
      }

      // 底部单步交互大按钮（≥ 88×88）
      const ab = b.actionBtn;
      const pad = pressed ? 3 : 0;
      ctx.fillStyle = stepIndex === 4 ? '#1f9d55' : '#d9481f';
      roundRect(ctx, ab.x + pad, ab.y + pad, ab.w - pad * 2, ab.h - pad * 2, 24);
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.stroke();
      drawText(ctx, font, cur.label, ab.x + ab.w / 2, ab.y + ab.h / 2, 28, '#fff', 'center', ab.w - 24);
    },
  };
}
