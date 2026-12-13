// 程序化矢量绘制工具：螺蛳粉砂锅、13种柳州配料图标、顾客订单卡、背景与通用 UI 组件。
// 零外链图片，不使用跨帧缓存 CanvasGradient，兼容抖音小站 Canvas 2D 与双 DPR。
import { INGREDIENT_MAP, SPICE_SHORT, POT_PRICES, BURN_LOSS } from './kitchen.js';

export const THEME = {
  bgTop: '#fbf3e4',
  bgMid: '#f6ead5',
  bgBot: '#eedcc0',
  ink: '#2d1b10',
  inkSoft: '#6d503c',
  card: '#fffdf8',
  cardBorder: '#dec6a4',
  stove: '#35261e',
  stoveRim: '#7a5233',
  clayOuter: '#8d3b1e',
  clayInner: '#562111',
  gold: '#e89b1c',
  goldBright: '#ffd166',
  chili: '#d93223',
  chiliDark: '#8f170d',
  green: '#28965a',
  greenSoft: '#e4f7ec',
  redSoft: '#fde8e8',
  disabledBg: '#e2dcd3',
};

export function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawBackdrop(ctx, canvas) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const cw = canvas.width;
  const ch = canvas.height;
  const y1 = Math.floor(ch * 0.34);
  const y2 = Math.floor(ch * 0.68);
  ctx.fillStyle = THEME.bgTop;
  ctx.fillRect(0, 0, cw, y1);
  ctx.fillStyle = THEME.bgMid;
  ctx.fillRect(0, y1, cw, y2 - y1);
  ctx.fillStyle = THEME.bgBot;
  ctx.fillRect(0, y2, cw, ch - y2);
}

export function drawText(ctx, font, text, x, y, size, color = THEME.ink, align = 'center', maxWidth) {
  ctx.fillStyle = color;
  ctx.font = 'bold ' + Math.round(size) + 'px ' + font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (maxWidth) ctx.fillText(String(text), x, y, maxWidth);
  else ctx.fillText(String(text), x, y);
}

export function drawIngredientIcon(ctx, id, cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  switch (id) {
    case 'suansun': { // 酸笋片
      ctx.fillStyle = '#e8c456';
      ctx.strokeStyle = '#9c7218';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.save();
        ctx.translate(i * r * 0.34, i * r * 0.08);
        ctx.rotate(i * 0.35 - 0.15);
        roundRect(ctx, -r * 0.42, -r * 0.24, r * 0.84, r * 0.48, r * 0.16);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'muer': { // 黑木耳
      ctx.fillStyle = '#382f2c';
      ctx.strokeStyle = '#6c5c56';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.08, r * 0.44, 0, Math.PI * 2);
      ctx.arc(r * 0.28, -r * 0.04, r * 0.4, 0, Math.PI * 2);
      ctx.arc(0, r * 0.24, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8b7b74';
      ctx.beginPath();
      ctx.arc(-r * 0.18, -r * 0.12, r * 0.2, 0.3, 2.5);
      ctx.stroke();
      break;
    }
    case 'fuzhu': { // 油炸腐竹
      ctx.fillStyle = '#f5ca64';
      ctx.strokeStyle = '#b47418';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        ctx.save();
        ctx.rotate(i * 0.42 + 0.2);
        roundRect(ctx, -r * 0.72, -r * 0.22 + i * r * 0.18, r * 1.44, r * 0.38, r * 0.14);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'huasheng': { // 油炸花生米
      const pts = [[-0.36, -0.22], [0.32, -0.24], [0, 0.08], [-0.3, 0.32], [0.36, 0.26]];
      for (const [px, py] of pts) {
        ctx.fillStyle = '#d48642';
        ctx.strokeStyle = '#824313';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(px * r, py * r, r * 0.28, r * 0.2, px, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f3bc7e';
        ctx.beginPath();
        ctx.ellipse(px * r - r * 0.06, py * r - r * 0.05, r * 0.09, r * 0.05, px, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'suandoujiao': { // 酸豆角丁
      ctx.strokeStyle = '#47631d';
      ctx.lineWidth = 1.8;
      const segs = [[-0.45, -0.2, 0.3], [0.1, -0.3, -0.4], [-0.15, 0.15, 0.5], [0.36, 0.22, -0.25]];
      for (const [sx, sy, rot] of segs) {
        ctx.save();
        ctx.translate(sx * r, sy * r);
        ctx.rotate(rot);
        ctx.fillStyle = '#7ea33f';
        roundRect(ctx, -r * 0.32, -r * 0.14, r * 0.64, r * 0.28, r * 0.1);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      break;
    }
    case 'luosirou': { // 螺蛳肉
      ctx.fillStyle = '#6f4c38';
      ctx.strokeStyle = '#3d2518';
      ctx.lineWidth = 2;
      const bits = [[-0.3, -0.1], [0.28, -0.16], [0.05, 0.24]];
      for (const [bx, by] of bits) {
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#b98e6e';
        ctx.beginPath();
        ctx.arc(bx * r, by * r, r * 0.18, 0.5, 4.4);
        ctx.stroke();
        ctx.strokeStyle = '#3d2518';
      }
      break;
    }
    case 'zhujiao': { // 卤猪脚
      ctx.fillStyle = '#c5622e';
      ctx.strokeStyle = '#6e2c0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.74, r * 0.56, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e79e65';
      ctx.beginPath();
      ctx.ellipse(-r * 0.06, -r * 0.04, r * 0.48, r * 0.34, -0.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff5e4';
      ctx.beginPath();
      ctx.arc(r * 0.06, r * 0.02, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'yazhang': { // 炸卤鸭掌
      ctx.fillStyle = '#d4823d';
      ctx.strokeStyle = '#7b4012';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.7);
      ctx.lineTo(-r * 0.18, -r * 0.12);
      ctx.lineTo(-r * 0.68, r * 0.45);
      ctx.quadraticCurveTo(-r * 0.32, r * 0.52, -r * 0.14, r * 0.36);
      ctx.lineTo(0, r * 0.66);
      ctx.quadraticCurveTo(r * 0.24, r * 0.52, r * 0.24, r * 0.34);
      ctx.lineTo(r * 0.68, r * 0.42);
      ctx.lineTo(r * 0.18, -r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'qingcai': { // 烫青菜
      ctx.fillStyle = '#47a84f';
      ctx.strokeStyle = '#1f6426';
      ctx.lineWidth = 2;
      for (const ang of [-0.55, 0, 0.55]) {
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.ellipse(0, -r * 0.18, r * 0.28, r * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#d9f2d0';
      roundRect(ctx, -r * 0.18, r * 0.18, r * 0.36, r * 0.42, r * 0.12);
      ctx.fill();
      break;
    }
    case 'ludan': { // 卤蛋
      ctx.fillStyle = '#a85f2c';
      ctx.strokeStyle = '#5e2e0f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.58, r * 0.72, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f6dfbc';
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.42, r * 0.54, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3a826';
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'cong': { // 葱花
      const rings = [[-0.36, -0.18], [0.28, -0.24], [0, 0.08], [-0.28, 0.3], [0.34, 0.24]];
      for (const [rx, ry] of rings) {
        ctx.fillStyle = '#44b84e';
        ctx.beginPath();
        ctx.arc(rx * r, ry * r, r * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e7fae4';
        ctx.beginPath();
        ctx.arc(rx * r, ry * r, r * 0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'xiangcai': { // 香菜叶
      ctx.strokeStyle = '#196943';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, r * 0.65);
      ctx.lineTo(0, -r * 0.42);
      ctx.stroke();
      ctx.fillStyle = '#2da86e';
      for (const [lx, ly, lr] of [[-0.34, -0.05, 0.28], [0.34, -0.05, 0.28], [0, -0.4, 0.3], [-0.24, 0.24, 0.22], [0.24, 0.24, 0.22]]) {
        ctx.beginPath();
        ctx.arc(lx * r, ly * r, lr * r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'chili': { // 辣椒油勺
      ctx.fillStyle = '#fff5ea';
      ctx.strokeStyle = '#8e180d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#df2f20';
      ctx.beginPath();
      ctx.arc(0, r * 0.1, r * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9843';
      ctx.beginPath();
      ctx.arc(-r * 0.14, -r * 0.04, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      // 小勺柄
      ctx.strokeStyle = '#b9884f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(r * 0.34, -r * 0.22);
      ctx.lineTo(r * 0.72, -r * 0.62);
      ctx.stroke();
      break;
    }
    default: {
      ctx.fillStyle = '#d9a45b';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawClaypot(ctx, font, rect, pot, opts = {}) {
  const { selected = false, animTime = 0, canBuy = false, isTutorial = true } = opts;
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h * 0.52;
  const potR = Math.min(rect.w * 0.36, rect.h * 0.39);

  // 灶位底板
  ctx.fillStyle = pot.unlocked ? '#3e2d24' : '#4a3b33';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.fill();

  if (selected && pot.unlocked) {
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4.5;
    roundRect(ctx, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, 15);
    ctx.stroke();
  } else {
    ctx.strokeStyle = pot.unlocked ? '#6b4c38' : '#7c6656';
    ctx.lineWidth = 2;
    roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 16);
    ctx.stroke();
  }

  // 未解锁砂锅位：显示买新锅入口
  if (!pot.unlocked) {
    const price = POT_PRICES[pot.id] || 60;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(cx, cy - 6, potR * 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.setLineDash([7, 5]);
    ctx.strokeStyle = canBuy ? '#ffd166' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.setLineDash([]);

    drawText(ctx, font, '买新砂锅', cx, cy - 16, 22, canBuy ? '#ffd166' : '#e6d6c3', 'center', rect.w - 14);
    ctx.fillStyle = canBuy ? '#f39c12' : '#6c5a4d';
    roundRect(ctx, cx - 52, cy + 6, 104, 34, 17);
    ctx.fill();
    drawText(ctx, font, '¥' + price, cx, cy + 23, 21, canBuy ? '#24140a' : '#d5c7b8');
    return;
  }

  // 炉火光晕（煮制/沸腾时）
  if (pot.stage === 'cooking' || pot.stage === 'boiling') {
    const flicker = 0.85 + Math.sin(animTime * 16 + pot.id) * 0.15;
    ctx.fillStyle = pot.stage === 'boiling' ? 'rgba(255, 196, 36, 0.34)' : 'rgba(255, 118, 40, 0.28)';
    ctx.beginPath();
    ctx.arc(cx, cy, potR * (1.22 * flicker), 0, Math.PI * 2);
    ctx.fill();
  }

  // 砂锅双耳
  ctx.fillStyle = THEME.clayOuter;
  roundRect(ctx, cx - potR - 12, cy - 11, 18, 22, 6);
  ctx.fill();
  roundRect(ctx, cx + potR - 6, cy - 11, 18, 22, 6);
  ctx.fill();

  // 砂锅外圈 & 内壁
  ctx.fillStyle = THEME.clayOuter;
  ctx.beginPath();
  ctx.arc(cx, cy, potR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = THEME.clayInner;
  ctx.beginPath();
  ctx.arc(cx, cy, potR * 0.84, 0, Math.PI * 2);
  ctx.fill();

  // 汤底颜色
  if (pot.stage !== 'empty') {
    let soupColor = '#dfb05d'; // 原味螺蛳汤
    if (pot.stage === 'burnt') soupColor = '#2b2421';
    else if (pot.stage === 'spoiled') soupColor = '#6f6c58';
    else if (pot.chiliSpoons >= 3) soupColor = '#c82418';
    else if (pot.chiliSpoons === 2) soupColor = '#dd4822';
    else if (pot.chiliSpoons === 1) soupColor = '#e37733';

    ctx.fillStyle = soupColor;
    ctx.beginPath();
    ctx.arc(cx, cy, potR * 0.78, 0, Math.PI * 2);
    ctx.fill();
  }

  // 米粉线条（加粉后显示）
  if (pot.stage === 'seasoning' || pot.stage === 'cooking' || pot.stage === 'boiling') {
    ctx.strokeStyle = '#fff5dc';
    ctx.lineWidth = 3.2;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.arc(cx + k * 4, cy + k * 2, potR * (0.28 + Math.abs(k) * 0.08), 0.2 + k * 0.4, 2.8 + k * 0.4);
      ctx.stroke();
    }
  }

  // 已加入的小配料点缀
  if (pot.added.length > 0 && pot.stage !== 'burnt') {
    const show = pot.added.slice(0, 6);
    show.forEach((id, idx) => {
      const ang = (idx / Math.max(show.length, 1)) * Math.PI * 2 + 0.4;
      const dx = Math.cos(ang) * potR * 0.42;
      const dy = Math.sin(ang) * potR * 0.42;
      const item = INGREDIENT_MAP[id];
      ctx.fillStyle = item ? item.color : '#ffe299';
      ctx.beginPath();
      ctx.arc(cx + dx, cy + dy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  // 煮制进度环 / 沸腾黄金倒计时环
  if (pot.stage === 'cooking') {
    const p = Math.min(1, pot.cookTimer / Math.max(0.1, pot.cookDuration));
    ctx.strokeStyle = '#ff9f43';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, cy, potR + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.stroke();
    // 煮沸微泡
    for (let b = 0; b < 3; b++) {
      const phase = (animTime * 2.4 + b * 0.9 + pot.id) % 1;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.65 * (1 - phase)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(cx + (b - 1) * 14, cy - phase * 18, 4 + phase * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pot.stage === 'boiling') {
    const ratio = Math.max(0, pot.boilTimer / Math.max(0.1, pot.boilWindow));
    const urgent = ratio < 0.35;
    ctx.strokeStyle = urgent ? '#ff4757' : '#2ed573';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, potR + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    // 翻滚沸腾气泡
    for (let b = 0; b < 5; b++) {
      const phase = (animTime * 4.5 + b * 0.7 + pot.id) % 1;
      const bx = cx + Math.cos(b * 1.4) * potR * 0.45;
      const by = cy + Math.sin(b * 1.4) * potR * 0.35 - phase * 16;
      ctx.fillStyle = 'rgba(255,248,210,' + (0.85 * (1 - phase)).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(bx, by, 5 + phase * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pot.stage === 'spoiled') {
    ctx.strokeStyle = '#ff4757';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx - 18, cy - 18);
    ctx.lineTo(cx + 18, cy + 18);
    ctx.moveTo(cx + 18, cy - 18);
    ctx.lineTo(cx - 18, cy + 18);
    ctx.stroke();
  } else if (pot.stage === 'burnt') {
    for (let s = 0; s < 3; s++) {
      ctx.fillStyle = 'rgba(60, 52, 48, 0.75)';
      ctx.beginPath();
      ctx.arc(cx + (s - 1) * 14, cy - 10 - (s % 2) * 8, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 左上角锅号与绑定单号
  ctx.fillStyle = selected ? '#ffd166' : 'rgba(0,0,0,0.45)';
  roundRect(ctx, rect.x + 8, rect.y + 7, 52, 24, 12);
  ctx.fill();
  drawText(ctx, font, (pot.id + 1) + '号锅', rect.x + 34, rect.y + 19, 15, selected ? '#24140a' : '#fff');

  if (pot.targetCustomerId && pot.stage !== 'empty') {
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, rect.x + rect.w - 60, rect.y + 7, 52, 24, 12);
    ctx.fill();
    drawText(ctx, font, '#' + pot.targetCustomerId + '单', rect.x + rect.w - 34, rect.y + 19, 14, '#ffe9c6');
  }

  // 底部状态标签
  let badge = '空锅·点加汤';
  let badgeBg = 'rgba(255,255,255,0.14)';
  let badgeColor = '#f2e4d2';
  if (pot.stage === 'broth') {
    badge = '已加汤·点加粉';
    badgeBg = '#8c5a18';
    badgeColor = '#fff7e6';
  } else if (pot.stage === 'seasoning') {
    if (pot.subStep === 'base') badge = '①加必配底料';
    else if (pot.subStep === 'extra') badge = '②加顾客配菜';
    else badge = isTutorial
      ? ('③佐料+辣(' + pot.chiliSpoons + '/' + (pot.order?.spice || 1) + '勺)')
      : ('③佐料+辣(已加' + pot.chiliSpoons + '勺)');
    badgeBg = '#9c4c1c';
    badgeColor = '#fff7e6';
  } else if (pot.stage === 'cooking') {
    const left = Math.max(0.1, pot.cookDuration - pot.cookTimer).toFixed(1);
    badge = '煮制中 ' + left + 's';
    badgeBg = '#c76812';
    badgeColor = '#fff';
  } else if (pot.stage === 'boiling') {
    badge = '沸腾! 快出锅 ' + pot.boilTimer.toFixed(1) + 's';
    badgeBg = '#1f9d55';
    badgeColor = '#fff';
  } else if (pot.stage === 'spoiled') {
    badge = '做错了·丢垃圾桶';
    badgeBg = '#c82333';
    badgeColor = '#fff';
  } else if (pot.stage === 'burnt') {
    badge = '糊锅! -¥' + BURN_LOSS;
    badgeBg = '#5c1414';
    badgeColor = '#ffb3b3';
  }

  const bw = rect.w - 14;
  const bh = 27;
  ctx.fillStyle = badgeBg;
  roundRect(ctx, rect.x + 7, rect.y + rect.h - bh - 6, bw, bh, 10);
  ctx.fill();
  drawText(ctx, font, badge, cx, rect.y + rect.h - bh / 2 - 6, 16, badgeColor, 'center', bw - 8);
}

export function drawCustomerCard(ctx, font, rect, customer, opts = {}) {
  const { selected = false, canDeliver = false } = opts;
  if (!customer) {
    ctx.fillStyle = 'rgba(130, 95, 62, 0.12)';
    roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
    ctx.fill();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(130, 95, 62, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    drawText(ctx, font, '等位中…', rect.x + rect.w / 2, rect.y + rect.h / 2, 22, '#9a7d62');
    return;
  }

  const ratio = Math.max(0, Math.min(1, customer.patience / customer.maxPatience));
  const urgent = ratio < 0.3;

  // 卡片底
  ctx.fillStyle = canDeliver ? '#eefcf3' : THEME.card;
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.fill();

  ctx.strokeStyle = canDeliver ? '#24a85a' : (selected ? '#e59216' : (urgent ? '#e03e3e' : THEME.cardBorder));
  ctx.lineWidth = (canDeliver || selected) ? 4 : 2;
  roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 16);
  ctx.stroke();

  // 顶部：顾客头像 + 名字 + 赏金
  const topY = rect.y + 26;
  ctx.fillStyle = customer.avatarColor;
  ctx.beginPath();
  ctx.arc(rect.x + 24, topY, 15, 0, Math.PI * 2);
  ctx.fill();
  // 简易表情
  ctx.fillStyle = '#2d1b10';
  ctx.beginPath();
  ctx.arc(rect.x + 19, topY - 3, 2.2, 0, Math.PI * 2);
  ctx.arc(rect.x + 29, topY - 3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2d1b10';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  if (urgent) ctx.arc(rect.x + 24, topY + 8, 5, Math.PI * 1.15, Math.PI * 1.85);
  else ctx.arc(rect.x + 24, topY + 3, 5, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  drawText(ctx, font, '#' + customer.id + ' ' + customer.name, rect.x + 44, topY, 18, THEME.ink, 'left', rect.w - 102);
  drawText(ctx, font, '¥' + customer.order.reward, rect.x + rect.w - 10, topY, 18, '#c97610', 'right');

  // 耐心进度条
  const barX = rect.x + 10;
  const barY = rect.y + 47;
  const barW = rect.w - 20;
  const barH = 10;
  ctx.fillStyle = '#ece1d1';
  roundRect(ctx, barX, barY, barW, barH, 5);
  ctx.fill();
  ctx.fillStyle = ratio > 0.5 ? '#2eb866' : (ratio > 0.28 ? '#f0a51a' : '#e53935');
  roundRect(ctx, barX, barY, Math.max(8, barW * ratio), barH, 5);
  ctx.fill();

  // 辣度标签
  const pillW = rect.w - 20;
  const spiceY = barY + 18;
  const spiceColors = { 1: '#f08a24', 2: '#df4a22', 3: '#b91c1c' };
  ctx.fillStyle = spiceColors[customer.order.spice] || '#df4a22';
  roundRect(ctx, barX, spiceY, pillW, 32, 9);
  ctx.fill();
  drawText(ctx, font, SPICE_SHORT[customer.order.spice], rect.x + rect.w / 2, spiceY + 16, 19, '#fff', 'center', pillW - 8);

  // 忌口红条（核心辨识信息）
  const avoidY = spiceY + 38;
  const avoidText = customer.order.avoid.map((id) => '不要' + (INGREDIENT_MAP[id]?.name || id)).join(' ');
  ctx.fillStyle = '#fde4e4';
  roundRect(ctx, barX, avoidY, pillW, 30, 8);
  ctx.fill();
  ctx.strokeStyle = '#e55353';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawText(ctx, font, '✕ ' + avoidText, rect.x + rect.w / 2, avoidY + 15, 17, '#c02020', 'center', pillW - 8);

  // 加菜标签
  const extraY = avoidY + 36;
  const extraText = customer.order.extras.length
    ? '+ ' + customer.order.extras.map((id) => INGREDIENT_MAP[id]?.name || id).join(' ')
    : '标准配料';
  ctx.fillStyle = '#fff1d6';
  roundRect(ctx, barX, extraY, pillW, 28, 8);
  ctx.fill();
  drawText(ctx, font, extraText, rect.x + rect.w / 2, extraY + 14, 17, '#8f470c', 'center', pillW - 8);

  // 底部交付提示或选中标记
  const footY = rect.y + rect.h - 22;
  if (canDeliver) {
    ctx.fillStyle = '#1f9d55';
    roundRect(ctx, barX, footY - 12, pillW, 24, 8);
    ctx.fill();
    drawText(ctx, font, '点此端粉交付!', rect.x + rect.w / 2, footY, 16, '#fff');
  } else if (selected) {
    drawText(ctx, font, '● 当前备餐单', rect.x + rect.w / 2, footY, 15, '#c7730c');
  } else {
    drawText(ctx, font, '等 ' + Math.ceil(customer.patience) + 's', rect.x + rect.w / 2, footY, 15, urgent ? '#d92626' : '#8d6e53');
  }
}

export function drawIngredientButton(ctx, font, rect, item, status) {
  const {
    avoidWarning = false,
    blockedFlash = false,
    added = false,
    count = 0,
    needed = false,
    isChili = false,
    showSpiceTarget = false,
    targetSpice = null,
    spiceHint = '',
    chiliSpoons = 0,
  } = status;

  // 背景底色（仅教学关 avoidWarning=true 显示禁用灰底，正式关恢复完全正常外观）
  if (avoidWarning) ctx.fillStyle = blockedFlash ? '#f9d0d0' : '#dfd8d0';
  else if (isChili) ctx.fillStyle = needed ? '#fff0ec' : '#fff8f5';
  else if (added) ctx.fillStyle = '#e8f7ee';
  else if (needed) ctx.fillStyle = '#fff9e6';
  else ctx.fillStyle = '#fffdf8';

  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 14);
  ctx.fill();

  // 边框
  if (avoidWarning) {
    ctx.strokeStyle = blockedFlash ? '#b01212' : '#d62828';
    ctx.lineWidth = blockedFlash ? 4.2 : 2.8;
  } else if (needed) {
    ctx.strokeStyle = isChili ? '#e03526' : '#e89b1c';
    ctx.lineWidth = 3.2;
  } else if (added) {
    ctx.strokeStyle = '#2fa362';
    ctx.lineWidth = 2.2;
  } else {
    ctx.strokeStyle = '#d8c3a5';
    ctx.lineWidth = 1.8;
  }
  roundRect(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, 14);
  ctx.stroke();

  if (isChili) {
    // 辣椒油大按钮：教学关显示「此单要 X 勺」+ 目标勺数槽；正式关不提示目标勺数，仅展示已加勺数
    const badgeW = Math.min(92, Math.max(74, Math.floor(rect.w * 0.35)));
    const badgeX = rect.x + rect.w - badgeW - 8;
    const badgeY = rect.y + 10;
    const badgeH = rect.h - 20;

    const iconR = Math.min(24, rect.h * 0.24, rect.w * 0.1);
    const iconX = rect.x + iconR + 10;
    drawIngredientIcon(ctx, 'chili', iconX, rect.y + rect.h * 0.5, iconR);

    const textX = iconX + iconR + 10;
    const textMaxW = Math.max(52, badgeX - textX - 8);
    drawText(ctx, font, '辣椒油', textX, rect.y + rect.h * 0.34, 22, '#b81d13', 'left', textMaxW);
    drawText(
      ctx,
      font,
      showSpiceTarget && spiceHint ? spiceHint : '+1勺/点',
      textX,
      rect.y + rect.h * 0.68,
      showSpiceTarget ? 18 : 16,
      showSpiceTarget ? '#c82333' : '#7c4c38',
      'left',
      textMaxW
    );

    // 右侧勺数胶囊
    ctx.fillStyle = chiliSpoons > 0 ? '#d93223' : '#f3dfd9';
    roundRect(ctx, badgeX, badgeY, badgeW, badgeH, 12);
    ctx.fill();
    const badgeText = showSpiceTarget && targetSpice
      ? (chiliSpoons + '/' + targetSpice + '勺')
      : ('已加' + chiliSpoons + '勺');
    drawText(
      ctx,
      font,
      badgeText,
      badgeX + badgeW / 2,
      badgeY + badgeH * 0.36,
      showSpiceTarget ? 19 : 17,
      chiliSpoons > 0 ? '#fff' : '#8f2e24',
      'center',
      badgeW - 8
    );
    // 3 格勺子点：正式关不高亮目标勺数，只亮已加勺数
    const dotStep = Math.min(24, (badgeW - 22) / 2);
    for (let s = 1; s <= 3; s++) {
      const dotX = badgeX + badgeW / 2 + (s - 2) * dotStep;
      const dotY = badgeY + badgeH * 0.74;
      let dotFill = 'rgba(0,0,0,0.14)';
      if (s <= chiliSpoons) {
        dotFill = '#ffd166';
      } else if (showSpiceTarget && targetSpice && s <= targetSpice) {
        dotFill = 'rgba(255,255,255,0.65)';
      }
      ctx.fillStyle = dotFill;
      ctx.beginPath();
      ctx.arc(dotX, dotY, 6.5, 0, Math.PI * 2);
      ctx.fill();
      if (showSpiceTarget && targetSpice && s <= targetSpice && s > chiliSpoons) {
        ctx.strokeStyle = '#d93223';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
    return;
  }

  // 普通配料按钮：图标 + 名字 + 一勺量感
  const iconR = Math.min(26, rect.w * 0.22, rect.h * 0.24);
  ctx.save();
  if (avoidWarning) ctx.globalAlpha = 0.3;
  drawIngredientIcon(ctx, item.id, rect.x + rect.w / 2, rect.y + rect.h * 0.34, iconR);
  ctx.restore();

  drawText(
    ctx,
    font,
    item.name,
    rect.x + rect.w / 2,
    rect.y + rect.h * 0.69,
    20,
    avoidWarning ? '#8a7e77' : THEME.ink,
    'center',
    rect.w - 10
  );
  drawText(
    ctx,
    font,
    avoidWarning ? '不要加·禁' : (added ? '已加 ' + count : item.unit),
    rect.x + rect.w / 2,
    rect.y + rect.h * 0.88,
    14,
    avoidWarning ? '#c72626' : (added ? '#1f8a4c' : '#8b6f56'),
    'center',
    rect.w - 10
  );

  // 仅教学关展示忌口禁用红叉警示与「待加」角标；正式关不给任何提示
  if (avoidWarning) {
    ctx.strokeStyle = blockedFlash ? '#b01212' : 'rgba(214, 38, 38, 0.86)';
    ctx.lineWidth = blockedFlash ? 5 : 4;
    ctx.beginPath();
    ctx.moveTo(rect.x + 14, rect.y + 12);
    ctx.lineTo(rect.x + rect.w - 14, rect.y + rect.h - 32);
    ctx.moveTo(rect.x + rect.w - 14, rect.y + 12);
    ctx.lineTo(rect.x + 14, rect.y + rect.h - 32);
    ctx.stroke();

    ctx.fillStyle = '#d62828';
    roundRect(ctx, rect.x + rect.w - 44, rect.y + 5, 39, 20, 8);
    ctx.fill();
    drawText(ctx, font, '禁加', rect.x + rect.w - 24.5, rect.y + 15, 13, '#fff');
  } else if (needed) {
    ctx.fillStyle = '#e89b1c';
    roundRect(ctx, rect.x + rect.w - 44, rect.y + 5, 39, 20, 8);
    ctx.fill();
    drawText(ctx, font, '待加', rect.x + rect.w - 24.5, rect.y + 15, 13, '#fff');
  } else if (added) {
    ctx.fillStyle = '#28965a';
    ctx.beginPath();
    ctx.arc(rect.x + rect.w - 16, rect.y + 16, 10, 0, Math.PI * 2);
    ctx.fill();
    drawText(ctx, font, '✓', rect.x + rect.w - 16, rect.y + 16, 13, '#fff');
  }
}
