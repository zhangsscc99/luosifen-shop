// 2D 平涂手绘店面、整张木质主厨台、上方配料架、6 口砂锅横向总览条与顶部 HUD。
// 风格规范：平涂色块 + 2 阶手绘明暗 + 干净深暖棕描边（#3b201c），零 3D 渲染/金属反射。
import { local, line, oval, path, box, shadow, lettering, drawText, roundRect } from './renderer.js';
import { food, porcelain } from './food.js';
import { INGREDIENTS, INGREDIENT_MAP, MAX_POTS, INTRO_STEPS } from './kitchen.js';
import { getCustomerDrawPose } from './patrons.js';

const ink = '#3b201c';
const butter = '#fff5d1';

function blossom(c, x, y, size) {
  for (let i = 0; i < 5; i++) {
    const a = Math.PI * 0.4 * i;
    oval(c, x + Math.cos(a) * size, y + Math.sin(a) * size, size, size * 0.74,
      i % 2 ? '#ffd4e4' : '#fff2ec', '#d97a8c', 1.2, a);
  }
  oval(c, x, y, size * 0.48, size * 0.48, '#ffb84d');
}

// 2D 平涂手绘店外街景、樱花枝、红白条布棚与深靛门帘（纯景延伸至安全区外）
export function storefront(c, top, counter, rightEdge = 720) {
  box(c, -800, -800, 3200, 3200, 0, '#5a2b26');
  // 平涂三段暖晨天空色带（无 3D 渐变）
  const skyH = Math.max(100, counter);
  box(c, -500, 0, 2600, skyH, 0, '#9bd9e3');
  box(c, -500, skyH * 0.34, 2600, skyH * 0.38, 0, '#cbece2');
  box(c, -500, skyH * 0.68, 2600, skyH * 0.34, 0, '#fff0c4');

  // 远景老街店面（平涂暖墙 + 瓦檐 + 木格窗）
  for (let i = -2; i <= 12; i++) {
    const x = 148 * i;
    const y = counter - 188 + 54 * Math.sin(i * 4);
    box(c, x, y, 150, 320, 0, i % 2 ? '#ffe5b4' : '#ffd2a6', '#a46c56', 2.4);
    box(c, x + 110, y + 24, 38, 290, 0, i % 2 ? '#f3cf95' : '#efc090');
    for (let j = 0; j < 3; j++) {
      box(c, x + 12 + 44 * j, y + 42, 36, 120, 2, '#7d92a4', '#9e5d46', 4);
      line(c, '#e6b882', 3.5, [x + 12 + 44 * j, y + 81], [x + 48 + 44 * j, y + 81]);
    }
    path(c, '#566c84', '#3f2e3a', 3, [x - 12, y + 21], [x + 18, y - 20], [x + 134, y - 20], [x + 161, y + 21]);
    for (let j = 0; j <= 10; j++) {
      line(c, '#8ba3b5', 4, [x + 16 + j * 12, y - 14], [x - 5 + j * 16, y + 18]);
    }
    box(c, x - 8, y + 20, 168, 12, 2, '#b85035', ink, 2);
  }

  // 左右两侧平涂樱花树枝
  for (const s of [1, -1]) {
    local(c, s === 1 ? 0 : rightEdge, top + 62, s, 1);
    line(c, '#6a3832', 22, [-24, 215], [3, 38, 184, 18]);
    line(c, '#8c5144', 7, [-18, 205], [6, 46, 170, 22]);
    for (let i = 0; i < 48; i++) {
      const dx = i * 4.6;
      const dy = 44 * Math.cos(i * 2.4) + 66 - dx * 0.32;
      oval(c, dx, dy, 30, 22, ['#f695a8', '#fbbac0', '#e57589'][i % 3]);
      if (i % 2 === 0) blossom(c, dx, dy, 8.5 + 3.5 * Math.cos(i));
    }
    c.restore();
  }

  // 顶部红白平涂遮阳布棚（平涂底色 + 侧边暗条 + 缝线高光）
  const eave = top + 9;
  box(c, -500, -500, 2600, eave + 480, 0, '#7c2e28');
  for (let i = -6; i <= 22; i++) {
    const x = i * 90;
    const red = i % 2 !== 0;
    box(c, x, -432, 90, eave + 432, 30, red ? '#da492d' : '#ffebb3', '#7f3023', 3);
    // 单侧平涂明暗带
    box(c, x + 64, -432, 22, eave + 422, 10, red ? '#b93520' : '#efd28d');
    box(c, x + 8, -432, 16, eave + 414, 8, red ? '#f16c49' : '#fff8dc');
    line(c, red ? '#ffba66' : '#e89652', 3.5, [x + 8, eave - 34], [x + 12, eave + 3, x + 78, eave + 3, x + 82, eave - 34]);
  }

  // 深靛蓝平涂门额（保证顶部状态栏清晰易读）
  const hem = eave - 67;
  box(c, -500, -510, 2600, hem + 510, 0, '#1e4a55');
  box(c, -500, hem - 26, 2600, 26, 0, '#265c67');
  line(c, '#f2b554', 5, [-500, hem], [2100, hem]);
  for (let i = -5; i <= 34; i++) {
    const x = 48 * i;
    for (let j = 0; j < 3; j++) {
      const r = 24 - j * 7;
      line(c, '#568f8c', 2, [x - r, hem - 6], [x, hem - 6 - r * 1.7, x + r, hem - 6]);
    }
  }
}

// 整张贯通画面的 2D 平涂手绘木质主厨台（配料台 + 横向砂锅灶堂 + 前沿厨具台完全融为一体）
export function worktop(c, y, stoveOrEdge, bottom) {
  const stoveRect = stoveOrEdge && typeof stoveOrEdge === 'object' ? stoveOrEdge : null;
  const benchBottom = stoveRect ? bottom + 22 : (typeof stoveOrEdge === 'number' ? stoveOrEdge : bottom);

  // 整张木台面平涂底色 + 交替原木板条（手绘拼接与木纹）
  box(c, -500, y, 2600, 2200, 0, '#dda05a');
  const plankW = 120;
  for (let i = -4; i <= 16; i++) {
    const px = i * plankW;
    box(c, px, y, plankW, benchBottom - y + 40, 0, i % 2 ? '#e3a862' : '#d5944e');
    line(c, '#9a4f2a', 3, [px, y], [px, benchBottom + 40]);
    line(c, '#f6cf8c', 2.4, [px + 4, y], [px + 4, benchBottom + 40]);
    // 简洁手绘木纹与木节
    const knotY = y + 140 + ((i * 97 + 420) % 280);
    line(c, 'rgba(138, 63, 28, 0.22)', 2, [px + 26, y + 14], [px + 22, y + 260, px + 32, y + 560, px + 24, benchBottom]);
    line(c, 'rgba(255, 232, 168, 0.36)', 2, [px + 72, y + 14], [px + 78, y + 300, px + 68, y + 620, px + 74, benchBottom]);
    oval(c, px + 58, knotY, 7, 22, null, 'rgba(138, 63, 28, 0.26)', 2);
  }

  // 柜台顶部木沿（顾客与主厨台的分界实木台唇）
  box(c, -500, y - 4, 2600, 16, 0, '#803b25', ink, 3);
  line(c, '#ffd686', 4, [-500, y + 3], [2100, y + 3]);

  // 左右竹卷帘边柱装饰（仅在标准竖屏安全区外侧边缘，呼应参考图主厨台围合感）
  const rightBambooX = stoveRect && stoveRect.x + stoveRect.w > 760 ? stoveRect.x + stoveRect.w + 10 : 718;
  for (const bx of [-34, rightBambooX]) {
    box(c, bx, y - 18, 36, benchBottom - y + 40, 8, '#c88442', ink, 3);
    box(c, bx + 4, y - 14, 10, benchBottom - y + 32, 4, '#f0be74');
    for (let ry = y + 16; ry < benchBottom; ry += 42) {
      line(c, '#7c3f21', 2.4, [bx + 2, ry], [bx + 34, ry]);
    }
  }

  // 嵌入式哑光石板砂锅灶堂（6 口砂锅横向一排所在的烹饪灶面，平涂无金属反光）
  if (stoveRect) {
    const sx = stoveRect.x - 8;
    const sy = stoveRect.y - 6;
    const sw = stoveRect.w + 16;
    const sh = stoveRect.h + 12;
    box(c, sx, sy, sw, sh, 18, '#6e3422', ink, 3.5);
    box(c, sx + 5, sy + 5, sw - 10, sh - 10, 14, '#4b3b39', '#8a5d4a', 2.8);
    // 灶面内衬暗条与横向导轨线（凸显「横向一排锅」视觉秩序）
    box(c, sx + 12, sy + 12, sw - 24, sh - 24, 10, '#3e3030');
    line(c, '#6a534f', 3, [sx + 18, sy + sh * 0.45], [sx + sw - 18, sy + sh * 0.45]);
    line(c, '#ffd282', 3, [sx + 12, sy + sh - 3], [sx + sw - 12, sy + sh - 3]);
  }

  // 底部前沿桌沿与柜体抽屉装饰（延伸至 safeArea 下方）
  box(c, -500, benchBottom, 2600, 420, 0, '#6a2d25', ink, 4);
  box(c, -500, benchBottom + 4, 2600, 12, 0, '#cf763e');
  for (let i = -4; i <= 14; i++) {
    box(c, i * 145 + 4, benchBottom + 24, 134, 220, 5, '#8c392a', '#d97c43', 3.5);
    box(c, i * 145 + 42, benchBottom + 40, 58, 12, 6, '#f6bc4c', ink, 2);
  }
}

// 2D 平涂手绘顶部 HUD 经营牌与暂停键
export function hud(c, font, b, state, paused) {
  const h = b.hud;
  const sx = Math.min(1.15, h.w / 696);
  const ox = h.x + (h.w - 696 * sx) / 2;
  local(c, ox, h.y, sx, 1);
  // 暖木牌底板 + 底部暗面 + 暖金描边
  box(c, 2, 13, 602, 67, 29, '#6e2d20', ink, 4);
  box(c, 3, 9, 600, 65, 27, '#a74e2b', '#f5be5b', 3.8);
  box(c, 8, 42, 590, 28, 16, '#873a24');

  // 关卡模式徽章
  box(c, 13, 18, 158, 48, 21, state.isTutorial ? '#1c8468' : '#b82b22', '#ffdf80', 2.4);
  drawText(c, font, '第' + state.level + '关·' + (state.isTutorial ? '教学' : '正式'), 92, 43, 24, '#fff9d1', 'center', 145);

  // 时间 / 金币 / 出餐计数槽（教学第1、2单不计时：时间槽灰暗隐藏；第3单起激活高亮）
  const timerActive = state.timerVisible !== false;
  const timerIntroFlash = timerActive && state.timerIntroBannerTimer > 0;
  box(
    c,
    191,
    20,
    119,
    46,
    22,
    timerActive ? '#4d2326' : '#3a3436',
    timerIntroFlash ? '#ffe44d' : (timerActive ? '#db8b48' : '#73686b'),
    timerIntroFlash ? 4.2 : 2.4
  );
  for (const x of [333, 474]) box(c, x, 20, 119, 46, 22, '#4d2326', '#db8b48', 2.4);

  if (timerActive) {
    oval(c, 207, 43, 22, 22, '#fff5d6', timerIntroFlash ? '#ffe44d' : '#f09d26', 4.5);
    box(c, 200, 13, 14, 7, 3, '#ffd55e', ink, 2);
    line(c, ink, 3.8, [207, 28], [207, 43], [217, 48]);
    drawText(c, font, Math.ceil(state.timeLeft) + 's', 269, 44, 29, state.timeLeft < 12 ? '#ff885c' : '#fff', 'center', 73);
  } else {
    oval(c, 207, 43, 22, 22, '#7d7578', '#5c5558', 3.5);
    box(c, 200, 13, 14, 7, 3, '#8f878a', '#4a4346', 2);
    line(c, '#4a4346', 3.2, [207, 29], [207, 43], [216, 47]);
    drawText(c, font, '不计时', 269, 44, 22, '#b9afb2', 'center', 73);
  }

  oval(c, 350, 41, 23, 23, '#ffbe1c', '#863810', 3);
  oval(c, 350, 40, 18, 18, null, '#fff492', 2.8);
  drawText(c, font, '¥', 350, 42, 27, '#a84d12');
  drawText(c, font, state.coins, 412, 43, 29, '#ffe471', 'center', 71);

  porcelain(c, 489, 42, 47);
  food(c, 'ludan', 488, 38, 32);
  drawText(c, font, state.servedCount + '/' + state.targetServed, 551, 43, 28, '#fff5dc', 'center', 73);

  // 2D 平涂珊瑚红暂停键
  if (state.phase !== 'settlement') {
    box(c, 615, 10, 72, 71, 22, '#872220', ink, 4);
    box(c, 615, 5, 72, 68, 22, '#e6492a', '#fff1a3', 3.8);
    box(c, 619, 39, 64, 30, 14, '#c7321e');
    if (paused) path(c, '#fff', null, 0, [640, 20], [668, 40], [640, 59]);
    else for (const x of [637, 655]) box(c, x, 20, 11, 38, 4, '#fff');
  }
  c.restore();
}

function padlock(c, x, y, scale, canUnlock) {
  local(c, x, y, scale);
  box(c, -11, -24, 22, 22, 10, null, canUnlock ? '#fff1a6' : '#d5dce8', 4.5);
  box(c, -17, -7, 34, 25, 6, canUnlock ? '#f09414' : '#5e6678', canUnlock ? '#692a11' : '#2d2c38', 2.8);
  line(c, canUnlock ? '#ffdf78' : '#96a0b2', 2.5, [-11, -2], [11, -2]);
  oval(c, 0, 3, 4.2, 4.2, canUnlock ? '#59230e' : '#232430');
  line(c, canUnlock ? '#59230e' : '#232430', 3.5, [0, 5], [0, 12]);
  c.restore();
}

export function dish(c, font, r, status, guideHighlight = false, animTime = 0) {
  const d = r.diameter;
  const cy = r.y + r.h * (r.h > 170 ? 0.50 : 0.45);
  local(c, r.x + r.w / 2, cy, 1, Math.min(1, r.h / (d * 0.96)));
  const name = INGREDIENT_MAP[r.id].name;
  const y = d * 0.39;

  if (status.locked) {
    porcelain(c, 0, 0, d, status.canUnlock ? '#d98c1f' : '#7b808c');
    if (status.canUnlock) {
      oval(c, 0, 0, d * 0.49, d * 0.36, null, '#ffd84d', 4.5);
    } else if (status.blockedFlash) {
      oval(c, 0, 0, d * 0.49, d * 0.36, null, '#ff4d4f', 5);
    }
    food(c, r.id, 0, -4, d * 0.82);
    oval(c, 0, -1, d * 0.44, d * 0.31,
      status.blockedFlash ? '#8c2224a8' : status.canUnlock ? '#4a351975' : '#353844b8',
      status.canUnlock ? '#ffd859' : '#a0a8b8', 2.5);
    line(c, status.canUnlock ? '#fff3ba88' : '#dce3ef66', 3, [-d * 0.26, -d * 0.16], [-d * 0.08, -d * 0.24]);
    padlock(c, 0, -4, d / 130, status.canUnlock);
    if (status.canUnlock) {
      lettering(c, font, '可解锁', 0, y - 22, 17, '#fff7a8', '#8c370c', d);
    }
    lettering(c, font, name, 0, y, 22, status.canUnlock ? '#fff9d6' : '#d5d2cc', status.canUnlock ? '#692b14' : '#35333d', d);
    const priceLabel = '¥' + status.unlockPrice;
    const pw = 58;
    box(c, d * 0.49 - pw, -d * 0.42, pw, 26, 11,
      status.canUnlock ? '#e58600' : '#4a4f5e',
      status.canUnlock ? '#fff2a6' : '#c0c7d6', 2.2);
    drawText(c, font, priceLabel, d * 0.49 - pw / 2, -d * 0.42 + 14, 19,
      status.canUnlock ? '#fff' : '#e6eaf2', 'center', pw - 4);
    c.restore();
    return;
  }

  const rim = { base: '#236996', extra: '#c14a37', finish: '#138974' }[r.group];
  porcelain(c, 0, 0, d, rim);
  if (guideHighlight || status.needed || status.avoidWarning || status.added) {
    const pulse = guideHighlight ? 5.5 : 4.8;
    const ring = status.avoidWarning ? '#f53b23' : guideHighlight ? '#ffe14d' : status.added ? '#28d593' : '#ffce24';
    oval(c, 0, 0, d * 0.49, d * 0.36, null, ring, pulse);
  }
  food(c, r.id, 0, -4, d * 0.82);
  lettering(c, font, name, 0, y, 22, '#fffde4', '#652620', d);

  if (status.avoidWarning) {
    oval(c, 0, 0, d * 0.42, d * 0.30, status.blockedFlash ? '#ff1a184d' : '#4c35475e');
    for (const s of [-1, 1]) {
      line(c, '#fff3c8', 11, [-22, s * 20], [22, -s * 20]);
      line(c, '#e92520', 7.5, [-22, s * 20], [22, -s * 20]);
    }
    lettering(c, font, '不要加·禁', 0, y - 22, 16, '#fff', '#bc1719', d);
  }

  let tag = status.avoidWarning ? '禁加' : (status.needed && !guideHighlight) ? '待加' : status.added ? '×' + status.count : '';
  if (status.isChili) {
    tag = '已加' + status.chiliSpoons + '勺';
    if (status.showSpiceTarget) lettering(c, font, status.spiceHint, 0, y - 23, 18, '#fff7a8', '#972322', d);
  }
  if (tag) {
    const w = status.isChili ? 80 : 50;
    const color = status.avoidWarning || status.isChili ? '#cc211c' : status.needed ? '#ffce31' : '#14825a';
    box(c, d * 0.49 - w, -d * 0.42, w, 26, 11, color, '#ffedb4', 2);
    drawText(c, font, tag, d * 0.49 - w / 2, -d * 0.42 + 14, 18,
      status.needed && !status.isChili ? ink : '#fff', 'center', w - 4);
  }

  if (guideHighlight) {
    box(c, -40, -d * 0.56, 80, 24, 10, '#ffcf33', '#8a2b10', 2.6);
    drawText(c, font, '点这里', 0, -d * 0.56 + 12, 17, '#5e1d0b', 'center', 72);
  }
  c.restore();
}

// 砂锅上方的配料台 + 嵌入式提示/教学引导条
export function rail(c, font, b, kitchen, paused, guide = null, animTime = 0) {
  const st = kitchen.state;
  const t = b.tipBar;
  const r = b.rack;
  const one = b.offset !== null;

  // 嵌入式天然实木配料浅托盘（与木质主厨台融为一体，绝非悬浮黑卡片）
  const tr = b.trayRect;
  box(c, tr.x - 4, tr.y - 2, tr.w + 8, tr.h + 4, 16, '#9c5228', ink, 3);
  box(c, tr.x, tr.y + 2, tr.w, tr.h - 4, 13, '#c87e42', '#f4c780', 2.2);

  // 分排木搁板线（按实际配料行数自适应）
  const uniqueRows = [...new Set(b.ingredients.map((item) => Math.round(item.y)))].sort((a, z) => a - z);
  const rowH = b.ingredients[0] ? b.ingredients[0].h : tr.h;
  for (let i = 0; i < uniqueRows.length; i++) {
    const ry = uniqueRows[i];
    box(c, tr.x + 4, ry + 2, tr.w - 8, rowH - 4, 10, i % 2 ? '#d78f4e' : '#cc8445');
    line(c, '#f6cd86', 3, [tr.x + 12, ry + rowH - 3], [tr.x + tr.w - 12, ry + rowH - 3]);
    line(c, '#8f4722', 2, [tr.x + 12, ry + rowH], [tr.x + tr.w - 12, ry + rowH]);
  }

  // 绘制每味具体食材瓷碟
  for (const item of b.ingredients) {
    const isGuide = Boolean(guide && guide.targetType === 'ingredient' && guide.targetId === item.id);
    dish(c, font, item, kitchen.getIngredientStatus(item.id), isGuide, animTime);
  }

  // 窄屏/单排模式下的切排竹屉键
  if (r) {
    local(c, r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w / 128, r.h / 118));
    shadow(c, 0, 20, 52, 28);
    for (let i = 0; i < 3; i++) {
      oval(c, 0, 12 - i * 14, 50, 28, '#bd5a26', ink, 2.2);
      oval(c, 0, 7 - i * 14, 50, 28, '#ffe295', '#984c1b', 2.8);
    }
    oval(c, 0, -20, 44, 22, '#b86c31', '#814023', 2);
    for (let i = 0; i < 3; i++) {
      food(c, ['zhujiao', 'ludan', 'yazhang'][i], (i - 1) * 24, -19 + (i % 2) * 4, 34);
    }
    lettering(c, font, b.compact ? '换一排' : (one ? '展开' : '单排'), 0, 36, 22, butter, ink, 104);
    c.restore();
  }

  // 嵌入式主厨台提示 / 第 1 关教学引导条
  const colors = { info: '#6a3123', warn: '#b3491d', good: '#1a7356', bad: '#b52424' };
  const useGuide = !paused && guide && (st.noticeTimer <= 0 || st.noticeTone === 'info');
  const barColor = paused ? '#5a3a34' : (useGuide ? '#1c785c' : (colors[st.noticeTone] || colors.info));
  const message = paused
    ? '已暂停 · 点右上角继续营业'
    : (useGuide ? guide.hint : st.notice);

  box(c, t.x - 4, t.y, t.w + 8, t.h, 14, barColor, ink, 3.2);
  box(c, t.x, t.y + 3, t.w, t.h - 6, 11, null, '#f8c86c', 2);
  drawText(c, font, message, t.x + t.w / 2, t.y + t.h / 2, b.compact ? 19 : 23, '#fff9d6', 'center', t.w - 20);
}

// 6 口砂锅横向翻页与全景总览条（一眼看清 1~6 号锅横排成行与各锅实时状态）
export function potPager(c, font, b, kitchen, animTime = 0) {
  const st = kitchen.state;
  const bar = b.potMiniBar;
  if (!bar) return;

  // 左右翻页箭头按钮（≥ 88×88 命中区，平涂琥珀木键）
  if (b.potPrev) {
    const enabled = b.potOffset > 0;
    const r = b.potPrev;
    box(c, r.x, r.y + 4, r.w, r.h - 4, 18, enabled ? '#8e3d1e' : '#634334', ink, 3.2);
    box(c, r.x, r.y, r.w, r.h - 8, 18, enabled ? '#d97630' : '#8d6b57', enabled ? '#ffdf88' : '#b89a84', 3);
    drawText(c, font, '‹ 左锅', r.x + r.w / 2, r.y + (r.h - 8) / 2, 22, enabled ? '#fff9d8' : '#d5c1b0', 'center', r.w - 8);
  }
  if (b.potNext) {
    const enabled = b.potOffset < b.maxPotOffset;
    const r = b.potNext;
    box(c, r.x, r.y + 4, r.w, r.h - 4, 18, enabled ? '#8e3d1e' : '#634334', ink, 3.2);
    box(c, r.x, r.y, r.w, r.h - 8, 18, enabled ? '#d97630' : '#8d6b57', enabled ? '#ffdf88' : '#b89a84', 3);
    drawText(c, font, '右锅 ›', r.x + r.w / 2, r.y + (r.h - 8) / 2, 22, enabled ? '#fff9d8' : '#d5c1b0', 'center', r.w - 8);
  }

  // 中央 6 口砂锅横向全景缩略轨道
  box(c, bar.x, bar.y + 2, bar.w, bar.h - 4, 16, '#5c2d23', ink, 3.2);
  box(c, bar.x + 3, bar.y + 5, bar.w - 6, bar.h - 10, 13, '#723a29', '#cf8a4c', 2);

  const padX = 8;
  const innerW = bar.w - padX * 2;
  const slotW = innerW / MAX_POTS;
  const slotY = bar.y + 9;
  const slotH = bar.h - 38;

  // 当前可见视口窗口金色高亮框（覆盖 potOffset .. potOffset + visiblePotCount - 1）
  const winX = bar.x + padX + b.potOffset * slotW;
  const winW = b.visiblePotCount * slotW;
  box(c, winX, slotY - 2, winW, slotH + 4, 11, 'rgba(255, 220, 96, 0.22)', '#ffd84d', 3);

  for (let i = 0; i < MAX_POTS; i++) {
    const pot = st.pots[i];
    const sx = bar.x + padX + i * slotW + 3;
    const sw = slotW - 6;
    const cx = sx + sw / 2;
    const cy = slotY + slotH * 0.5;
    const selected = i === st.selectedPotId;

    let fill = '#5d3e38';
    let rim = '#b9835b';
    if (!pot.unlocked) {
      fill = '#3f2e2c';
      rim = i === st.potsUnlocked ? '#f0b654' : '#7b6258';
    } else if (pot.stage === 'boiling') {
      fill = Math.sin(animTime * 10) > 0 ? '#1ea66d' : '#28c780';
      rim = '#fff7a6';
    } else if (pot.stage === 'cooking') {
      fill = '#e26a26';
      rim = '#ffe16b';
    } else if (pot.stage === 'spoiled' || pot.stage === 'burnt') {
      fill = '#c92e28';
      rim = '#ff9f87';
    } else if (pot.stage === 'broth' || pot.stage === 'seasoning') {
      fill = '#d98e2b';
      rim = '#ffe08a';
    }

    oval(c, cx, cy, Math.min(sw * 0.44, 24), Math.min(slotH * 0.42, 15), fill, selected ? '#ffdf4d' : rim, selected ? 3.2 : 2.2);
    const slotText = pot.unlocked ? String(i + 1) : (i === st.potsUnlocked ? '+' : String(i + 1));
    drawText(c, font, slotText, cx, cy + 1, 17, pot.unlocked ? '#fff9df' : (i === st.potsUnlocked ? '#ffd84d' : '#b79f90'));
  }

  // 底部横排标识说明（清晰落在边框内不压线）
  const rangeText = b.maxPotOffset > 0
    ? ('已开 ' + st.potsUnlocked + '/' + MAX_POTS + ' 口锅 · 横排第' + (b.potOffset + 1) + '-' + (b.potOffset + b.visiblePotCount) + '位（可左右滑/买锅）')
    : ('已开 ' + st.potsUnlocked + '/' + MAX_POTS + ' 口锅 · 6位全景横排');
  drawText(c, font, rangeText, bar.x + bar.w / 2, bar.y + bar.h - 17, 15, '#ffe7a6', 'center', bar.w - 16);
}

// ---------------- 教学醒目引导：聚光压暗 + 大字高对比气泡 + 目标轻微抖动 ----------------

export const GUIDE_BUBBLE_STYLE = {
  minFontRatio: 0.06,
  fontRatio: 0.067, // 720 宽时 = 48px，390 CSS 宽时 ≈ 26px（≥ 23.4px / 24px）
  introFontSize: 46, // 720 宽时 = 46px（0.064W），390 宽 ≈ 24.9px ≥ 23.4px，360 宽 = 23.0px ≥ 21.6px
  bgColor: '#fffef2',
  textColor: '#24110e',
  borderColor: '#e06218',
  outerInkColor: '#3b201c',
  scrimColor: 'rgba(8, 4, 2, 0.76)', // 真全屏压暗遮罩（含顶部店招与非目标区）
  haloFill: 'rgba(255, 250, 214, 0.56)', // 聚光孔内暖亮照亮层（不糊成不透明大黄块）
  haloStroke: '#ffe44d',
  haloOuterRing: 'rgba(255, 232, 128, 0.42)',
};

export const SPOTLIGHT_STYLE = {
  fullScreenScrimAlpha: 0.76,
  scrimColor: GUIDE_BUBBLE_STYLE.scrimColor,
  innerGlowAlpha: 0.56,
  innerGlowColor: GUIDE_BUBBLE_STYLE.haloFill,
  ringColor: '#ffe44d',
  ringInnerColor: '#fff8c8',
  minLumRatio: 1.6,
};

export function relativeLuminance(hex) {
  const clean = String(hex).replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((ch) => ch + ch).join('')
    : clean.slice(0, 6);
  const rgb = [
    parseInt(full.slice(0, 2), 16) / 255,
    parseInt(full.slice(2, 4), 16) / 255,
    parseInt(full.slice(4, 6), 16) / 255,
  ].map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return +((hi + 0.05) / (lo + 0.05)).toFixed(2);
}

// 正交双相抖动 + 呼吸脉动：任意 ~120ms 间隔速度矢量非零，目标区稳定有柔和可见微动，静止区 0 变化
export function getGuideWiggleTransform(animTime = 0) {
  const tx = Math.sin(animTime * 16) * 5.2;
  const ty = Math.cos(animTime * 16) * 3.6;
  const scale = 1 + Math.sin(animTime * 10) * 0.048;
  const angle = Math.sin(animTime * 16) * 0.045;
  return { tx, ty, scale, angle };
}

export function computeGuideBubble(guide, targetRect, box, designWidth = 720) {
  const fontSize = Math.max(Math.ceil(designWidth * GUIDE_BUBBLE_STYLE.minFontRatio) + 4, Math.round(designWidth * GUIDE_BUBBLE_STYLE.fontRatio));
  const text = String(guide?.bubbleText || guide?.hint || '点这里');
  const maxBubbleW = Math.min(box.right - box.left - 20, 640);
  const estTextW = text.length * fontSize * 1.04;
  const w = Math.max(290, Math.min(maxBubbleW, Math.ceil(estTextW + 58)));
  const h = Math.max(96, Math.round(fontSize * 1.95));
  const tcx = targetRect.x + targetRect.w / 2;
  const x = Math.max(box.left + 10, Math.min(box.right - w - 10, tcx - w / 2));

  // 目标在下半区时气泡放在目标正上方，否则放在目标正下方，避免遮挡目标实物
  const placeAbove = (targetRect.y - box.top) > (h + 54);
  const gap = 24;
  let y = placeAbove ? (targetRect.y - h - gap) : (targetRect.y + targetRect.h + gap);
  y = Math.max(box.top + 96, Math.min(box.bottom - h - 10, y));

  const pointerX = Math.max(x + 34, Math.min(x + w - 34, tcx));
  return {
    text,
    fontSize,
    x,
    y,
    w,
    h,
    placeAbove,
    pointerX,
    bgColor: GUIDE_BUBBLE_STYLE.bgColor,
    textColor: GUIDE_BUBBLE_STYLE.textColor,
    contrast: contrastRatio(GUIDE_BUBBLE_STYLE.textColor, GUIDE_BUBBLE_STYLE.bgColor),
  };
}

// 第 3 单倒计时引入一次性醒目提示条（指向顶部刚激活的 HUD 计时槽）
export function drawTimerIntroBanner(c, font, b, state) {
  if (!state.timerVisible || state.timerIntroBannerTimer <= 0 || !state.timerIntroText) return null;
  const w = Math.min(b.box.right - b.box.left - 16, 660);
  const h = 76;
  const x = b.box.left + (b.box.right - b.box.left - w) / 2;
  const y = b.hud.y + b.hud.h + 14;

  // 指向 HUD 计时槽的小三角
  const sx = Math.min(1.15, b.hud.w / 696);
  const ox = b.hud.x + (b.hud.w - 696 * sx) / 2;
  const timerCx = Math.max(x + 36, Math.min(x + w - 36, ox + 250 * sx));

  box(c, x, y + 4, w, h, 20, 'rgba(30, 12, 8, 0.45)');
  box(c, x, y, w, h, 20, '#fff7d4', '#d94816', 4.5);
  path(c, '#fff7d4', '#d94816', 4, [timerCx - 16, y + 2], [timerCx, y - 16], [timerCx + 16, y + 2]);
  line(c, '#fff7d4', 5, [timerCx - 13, y + 2], [timerCx + 13, y + 2]);
  drawText(c, font, state.timerIntroText, x + w / 2, y + h / 2, 26, '#2b120d', 'center', w - 28);
  return { x, y, w, h };
}

function drawCutoutScrim(c, topY, holeX, holeY, holeW, holeH, holeR, scrimColor) {
  c.save();
  c.beginPath();
  c.rect(-1200, topY, 4200, 5200);
  const r = Math.max(0, Math.min(holeR, holeW / 2, holeH / 2));
  c.moveTo(holeX + r, holeY);
  c.arcTo(holeX + holeW, holeY, holeX + holeW, holeY + holeH, r);
  c.arcTo(holeX + holeW, holeY + holeH, holeX, holeY + holeH, r);
  c.arcTo(holeX, holeY + holeH, holeX, holeY, r);
  c.arcTo(holeX, holeY, holeX + holeW, holeY, r);
  c.closePath();
  c.fillStyle = scrimColor;
  c.fill('evenodd');
  c.restore();
}

export function drawTutorialSpotlight(c, font, b, guide, targetRect, drawTargetFn, animTime = 0, state = null) {
  if (!guide || !targetRect || typeof drawTargetFn !== 'function') return null;

  // 1. 计算贴合目标的聚光灯孔位（单排配料碟槽较高时收紧到碟面周围，避免把整条木槽糊成长方黄块）
  const pad = 10;
  let holeX = targetRect.x - pad;
  let holeY = targetRect.y - pad;
  let holeW = targetRect.w + pad * 2;
  let holeH = targetRect.h + pad * 2;
  if (guide.targetType === 'ingredient' && targetRect.h > targetRect.w * 1.65) {
    const cy = targetRect.y + targetRect.h * (targetRect.h > 170 ? 0.50 : 0.45);
    const fitH = Math.min(targetRect.h + 8, Math.max(targetRect.w * 1.48, 212));
    holeY = cy - fitH / 2;
    holeH = fitH;
  }
  const holeR = Math.min(30, holeW * 0.24, holeH * 0.24);

  // 2. 从门额金边线（y = hud.y - 58 ≈ 50）以下全屏 even-odd 镂空压暗（覆盖遮阳棚、HUD 与全部非目标台面）
  const scrimTop = Math.max(8, b.hud.y - 58);
  drawCutoutScrim(c, scrimTop, holeX, holeY, holeW, holeH, holeR, GUIDE_BUBBLE_STYLE.scrimColor);

  // 3. 聚光孔内暖亮照亮层 + 柔和光晕 + 呼吸金色双环（目标区域显著提亮）
  const cx = holeX + holeW / 2;
  const cy = holeY + holeH / 2;
  const glowPulse = 1 + Math.sin(animTime * 10) * 0.035;

  local(c, cx, cy, glowPulse, glowPulse);
  box(c, -holeW / 2 - 6, -holeH / 2 - 6, holeW + 12, holeH + 12, holeR + 4, GUIDE_BUBBLE_STYLE.haloOuterRing, SPOTLIGHT_STYLE.ringColor, 5);
  box(c, -holeW / 2, -holeH / 2, holeW, holeH, holeR, GUIDE_BUBBLE_STYLE.haloFill, SPOTLIGHT_STYLE.ringInnerColor, 3.5);
  c.restore();

  // 4. 目标实物持续轻微抖动/呼吸脉动并清晰重绘在聚光亮区之上
  const tcx = targetRect.x + targetRect.w / 2;
  const tcy = targetRect.y + targetRect.h / 2;
  const { tx, ty, scale, angle } = getGuideWiggleTransform(animTime);
  c.save();
  c.translate(tcx + tx, tcy + ty);
  c.rotate(angle);
  c.scale(scale, scale);
  c.translate(-tcx, -tcy);
  drawTargetFn();
  c.restore();

  // 5. 高对比大字气泡对话框（锚定聚光孔位，字号 ≥ 屏宽 × 0.06，对比度 ≥ 4.5:1）
  const anchorRect = { x: holeX, y: holeY, w: holeW, h: holeH };
  const bubble = computeGuideBubble(guide, anchorRect, b.box, 720);
  box(c, bubble.x + 4, bubble.y + 6, bubble.w, bubble.h, 24, 'rgba(10, 4, 2, 0.52)');
  box(c, bubble.x, bubble.y, bubble.w, bubble.h, 24, bubble.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 6.5);
  box(c, bubble.x + 4, bubble.y + 4, bubble.w - 8, bubble.h - 8, 20, bubble.bgColor, GUIDE_BUBBLE_STYLE.borderColor, 3.5);

  const px = bubble.pointerX;
  if (bubble.placeAbove) {
    const by = bubble.y + bubble.h - 2;
    path(c, bubble.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 5, [px - 18, by], [px, by + 20], [px + 18, by]);
    line(c, bubble.bgColor, 7, [px - 14, by - 1], [px + 14, by - 1]);
  } else {
    const by = bubble.y + 2;
    path(c, bubble.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 5, [px - 18, by], [px, by - 20], [px + 18, by]);
    line(c, bubble.bgColor, 7, [px - 14, by + 1], [px + 14, by + 1]);
  }

  drawText(
    c,
    font,
    bubble.text,
    bubble.x + bubble.w / 2,
    bubble.y + bubble.h / 2,
    bubble.fontSize,
    bubble.textColor,
    'center',
    bubble.w - 32
  );

  // 第 3 单刚引入倒计时时，把顶部 HUD 与一次性倒计时提示条置顶高亮，让玩家清楚看到计时开启瞬间
  if (state && state.timerVisible && state.timerIntroBannerTimer > 0) {
    hud(c, font, b, state, false);
    drawTimerIntroBanner(c, font, b, state);
  }

  return { targetRect, holeRect: anchorRect, bubble };
}

// ---------------- BRIEF-v5：开场介绍（首次进详情页只播一次，可跳过，大字高对比气泡） ----------------

function drawIntroMiniVisual(c, font, kind, cx, cy, width) {
  const pillW = Math.min(width - 28, 560);
  box(c, cx - pillW / 2, cy - 52, pillW, 104, 18, '#faeed2', '#d79b52', 2.8);
  if (kind === 'storefront') {
    // 门面开局固定 3 样基础配菜（酸笋 / 腐竹 / 花生）
    porcelain(c, cx - 150, cy, 74, '#236996');
    food(c, 'suansun', cx - 150, cy - 2, 48);
    porcelain(c, cx, cy, 78, '#236996');
    food(c, 'fuzhu', cx, cy - 2, 50);
    porcelain(c, cx + 150, cy, 74, '#236996');
    food(c, 'huasheng', cx + 150, cy - 2, 46);
  } else if (kind === 'flow') {
    const steps = ['1.加汤', '2.加粉', '3.配菜', '4.开火', '5.出餐'];
    const sw = (pillW - 24) / steps.length;
    steps.forEach((label, i) => {
      const sx = cx - pillW / 2 + 12 + i * sw + 4;
      box(c, sx, cy - 30, sw - 8, 60, 14, i === 4 ? '#1c8468' : '#e07a2f', ink, 2.4);
      drawText(c, font, label, sx + (sw - 8) / 2, cy + 1, 22, '#fffef2', 'center', sw - 14);
    });
  } else if (kind === 'rules') {
    // 正面「要：酸笋、花生」 + 红叉「不要：腐竹」对照示意
    const lx = cx - pillW * 0.24;
    const rx = cx + pillW * 0.24;
    box(c, lx - 114, cy - 34, 228, 68, 16, '#eaf7ef', '#1c8468', 3);
    drawText(c, font, '要：酸笋、花生', lx, cy + 1, 23, '#105c40', 'center', 208);

    box(c, rx - 114, cy - 34, 228, 68, 16, '#fff4f2', '#d62828', 3);
    line(c, '#d62828', 5.5, [rx - 90, cy - 12], [rx - 66, cy + 12]);
    line(c, '#d62828', 5.5, [rx - 66, cy - 12], [rx - 90, cy + 12]);
    drawText(c, font, '不要：腐竹', rx + 12, cy + 1, 23, '#b91c1c', 'center', 148);
  } else {
    // 赚钱买锅解锁 + 前两单不计时
    const lx = cx - pillW * 0.24;
    const rx = cx + pillW * 0.24;
    box(c, lx - 114, cy - 34, 228, 68, 16, '#fff7e0', '#d97706', 3);
    drawText(c, font, '赚币买锅/解锁菜', lx, cy + 1, 22, '#8a4308', 'center', 208);
    box(c, rx - 114, cy - 34, 228, 68, 16, '#e8f7f0', '#1c8468', 3);
    drawText(c, font, '前两单不计时', rx, cy + 1, 23, '#13614c', 'center', 208);
  }
}

export function drawIntroOverlay(c, font, b, state, animTime = 0) {
  const stepIdx = Math.max(0, Math.min(INTRO_STEPS.length - 1, state.introStep || 0));
  const step = INTRO_STEPS[stepIdx];
  const { card, skipBtn, nextBtn } = b.intro;

  // 压暗台面，同时柔和保留上方红白布棚与店招门面感
  box(c, -1200, -1200, 4200, b.worktopTop + 1200, 0, 'rgba(12, 6, 4, 0.44)');
  box(c, -1200, b.worktopTop, 4200, 4000, 0, 'rgba(10, 5, 3, 0.78)');

  // 顶部实木店招门匾（交代这是柳州螺蛳粉小店）
  const signW = Math.min(b.box.right - b.box.left - skipBtn.w - 32, 460);
  const signX = b.box.left + 12;
  const signY = skipBtn.y + 6;
  const signH = skipBtn.h - 12;
  box(c, signX, signY + 4, signW, signH, 20, '#5a2419', ink, 4);
  box(c, signX, signY, signW, signH - 4, 18, '#a64724', '#ffd670', 3.6);
  drawText(c, font, '柳州螺蛳粉小店', signX + signW / 2, signY + (signH - 4) / 2, 30, '#fff7d4', 'center', signW - 24);

  // 右上角「跳过」按钮（≥ 88×88 且严格位于 safeArea 内）
  box(c, skipBtn.x, skipBtn.y + 4, skipBtn.w, skipBtn.h - 4, 22, '#7c2419', ink, 4);
  box(c, skipBtn.x, skipBtn.y, skipBtn.w, skipBtn.h - 8, 22, '#e05a2b', '#ffe28a', 3.6);
  drawText(c, font, '跳过', skipBtn.x + skipBtn.w / 2, skipBtn.y + (skipBtn.h - 8) / 2, 30, '#fffef2', 'center', skipBtn.w - 18);

  // 中央高对比大字气泡卡（字号 ≥ 屏宽 × 0.06，对比度 17.83:1 ≥ 4.5:1）
  const bob = Math.sin(animTime * 4) * 3;
  const cy = card.y + bob;
  box(c, card.x + 6, cy + 8, card.w, card.h, 30, 'rgba(8, 3, 2, 0.55)');
  box(c, card.x, cy, card.w, card.h, 30, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 7);
  box(c, card.x + 5, cy + 5, card.w - 10, card.h - 10, 26, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.borderColor, 4);

  const cx = card.x + card.w / 2;

  // 顶部徽章条
  const badgeW = Math.min(card.w - 48, 440);
  box(c, cx - badgeW / 2, cy + 26, badgeW, 54, 22, '#1c8468', '#ffd86b', 3);
  drawText(c, font, step.badge, cx, cy + 54, 26, '#fffef2', 'center', badgeW - 24);

  // 大字核心文案（≥ 屏宽 × 0.06：46px）
  const mainFontSize = GUIDE_BUBBLE_STYLE.introFontSize;
  const lineStartY = cy + (card.h > 420 ? 156 : 132);
  const lineGap = Math.max(66, Math.round(mainFontSize * 1.48));
  step.lines.forEach((txt, i) => {
    drawText(
      c,
      font,
      txt,
      cx,
      lineStartY + i * lineGap,
      mainFontSize,
      GUIDE_BUBBLE_STYLE.textColor,
      'center',
      card.w - 40
    );
  });

  // 卡片内手绘配图要点条
  if (card.h >= 380) {
    drawIntroMiniVisual(c, font, step.visual, cx, cy + card.h - 112, card.w - 28);
  }

  // 底部进度点（● ○ ○ ○）
  const dotY = cy + card.h - 32;
  for (let i = 0; i < INTRO_STEPS.length; i++) {
    const dx = cx + (i - (INTRO_STEPS.length - 1) / 2) * 34;
    oval(c, dx, dotY, i === stepIdx ? 11 : 7, i === stepIdx ? 11 : 7,
      i === stepIdx ? '#e06218' : '#d8c5a3', ink, 2);
  }

  // 底部「下一步 / 开始营业」主按钮（≥ 88×88 且在 safeArea 内）
  const isLast = stepIdx === INTRO_STEPS.length - 1;
  box(c, nextBtn.x, nextBtn.y + 5, nextBtn.w, nextBtn.h - 5, 26, isLast ? '#115946' : '#8e3d19', ink, 4.5);
  box(c, nextBtn.x, nextBtn.y, nextBtn.w, nextBtn.h - 8, 26, isLast ? '#1c8468' : '#e07a22', '#ffe68c', 4);
  drawText(
    c,
    font,
    step.cta,
    nextBtn.x + nextBtn.w / 2,
    nextBtn.y + (nextBtn.h - 8) / 2,
    36,
    '#fffef2',
    'center',
    nextBtn.w - 28
  );
}

// ---------------- BRIEF-v5：客人入店走路 + 分步点单 Reveal + 报单气泡 ----------------

export function drawEntranceOverlay(c, font, b, state, animTime = 0) {
  if (state.stage !== 'customer_walk_in' && state.stage !== 'order_reveal') return null;
  const activeId = state.activeEntranceCustomerId;
  const custIndex = state.customers.findIndex((item) => item.id === activeId);
  const customer = custIndex >= 0 ? state.customers[custIndex] : state.customers[0];
  if (!customer || !customer.entrance) return null;
  const slot = b.customers[Math.max(0, Math.min(b.customers.length - 1, custIndex >= 0 ? custIndex : 0))];
  const ent = customer.entrance;

  // 演出期间柔和压暗下方操作台（表达当前先听客人点单、暂不可操作）
  box(c, -1200, b.worktopTop, 4200, 4000, 0, state.stage === 'customer_walk_in' ? 'rgba(14, 7, 4, 0.30)' : 'rgba(14, 7, 4, 0.42)');

  if (state.stage === 'customer_walk_in') {
    const pose = getCustomerDrawPose(customer, slot, 720);
    // 跟随客人的「新客人进店」气泡横幅（保证运动过程高辨识度与连续帧差清晰）
    const tagW = 280;
    const tagH = 68;
    const tagX = Math.max(b.box.left + 12, Math.min(b.box.right - tagW - 12, pose.x - tagW * 0.45));
    const tagY = b.worktopTop + 18 + Math.sin(animTime * 12) * 4;
    box(c, tagX + 4, tagY + 5, tagW, tagH, 20, 'rgba(14, 6, 4, 0.42)');
    box(c, tagX, tagY, tagW, tagH, 20, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 4.5);
    box(c, tagX + 3, tagY + 3, tagW - 6, tagH - 6, 17, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.borderColor, 2.5);
    // 尖角指向移动中的客人
    const tipX = Math.max(tagX + 26, Math.min(tagX + tagW - 26, pose.x));
    path(c, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 4, [tipX - 14, tagY + 2], [tipX, tagY - 14], [tipX + 14, tagY + 2]);
    line(c, GUIDE_BUBBLE_STYLE.bgColor, 6, [tipX - 11, tagY + 2], [tipX + 11, tagY + 2]);
    drawText(c, font, customer.name + ' 走过来了…', tagX + tagW / 2, tagY + tagH / 2, 28, GUIDE_BUBBLE_STYLE.textColor, 'center', tagW - 22);

    // 底部提示条提醒「先听听客人要什么」
    const hintW = Math.min(b.box.right - b.box.left - 32, 540);
    const hintH = 64;
    const hintX = b.box.left + (b.box.right - b.box.left - hintW) / 2;
    const hintY = b.tipBar.y - 6;
    box(c, hintX, hintY, hintW, hintH, 18, '#5a2419', '#ffd670', 3.5);
    drawText(c, font, '先听听客人要什么…', hintX + hintW / 2, hintY + hintH / 2, 26, '#fff8d4', 'center', hintW - 24);
    return { stage: 'customer_walk_in', pose };
  }

  // order_reveal：站定抬手后分步 reveal 订单气泡 + 红叉忌口 + 最后报单口语气泡
  const revealed = ent.revealSteps.slice(0, ent.revealStep);
  const contentChips = revealed.filter((s) => s.kind !== 'callout');
  const calloutStep = revealed.find((s) => s.kind === 'callout') || null;

  const panelW = Math.min(b.box.right - b.box.left - 24, 652);
  const panelX = b.box.left + (b.box.right - b.box.left - panelW) / 2;
  const panelY = b.trayRect.y + 18;
  const chipRows = Math.max(1, contentChips.length);
  const chipH = 54;
  const calloutH = calloutStep ? 116 : 0;
  const panelH = Math.min(b.trayRect.h + 90, 74 + chipRows * (chipH + 10) + (calloutStep ? calloutH + 14 : 10));

  const targetCx = slot.x + slot.w * 0.35;
  const tipX = Math.max(panelX + 36, Math.min(panelX + panelW - 36, targetCx));

  box(c, panelX + 5, panelY + 7, panelW, panelH, 26, 'rgba(10, 4, 2, 0.5)');
  box(c, panelX, panelY, panelW, panelH, 26, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 6);
  box(c, panelX + 4, panelY + 4, panelW - 8, panelH - 8, 22, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.borderColor, 3.5);
  path(c, GUIDE_BUBBLE_STYLE.bgColor, GUIDE_BUBBLE_STYLE.outerInkColor, 5, [tipX - 18, panelY + 2], [tipX, panelY - 20], [tipX + 18, panelY + 2]);
  line(c, GUIDE_BUBBLE_STYLE.bgColor, 7, [tipX - 14, panelY + 2], [tipX + 14, panelY + 2]);

  drawText(
    c,
    font,
    customer.name + ' 举手点单：',
    panelX + 26,
    panelY + 38,
    26,
    '#9a3b14',
    'left',
    panelW - 52
  );

  // 分步展示已 reveal 的每条要求（主诉求 / 辣度 / 红叉忌口 / 加菜）
  let cursorY = panelY + 66;
  if (contentChips.length === 0) {
    drawText(c, font, '正在开口报单…', panelX + panelW / 2, cursorY + 24, 26, '#8b5a36', 'center', panelW - 48);
    cursorY += chipH + 10;
  } else {
    for (const step of contentChips) {
      const rx = panelX + 24;
      const rw = panelW - 48;
      if (step.redCross) {
        box(c, rx, cursorY, rw, chipH, 16, '#fff0ee', '#d62828', 3.4);
        // 鲜明红叉图标
        const cxIcon = rx + 34;
        const cyIcon = cursorY + chipH / 2;
        oval(c, cxIcon, cyIcon, 18, 18, '#ffd6d2', '#d62828', 2.4);
        line(c, '#d62828', 5.2, [cxIcon - 9, cyIcon - 9], [cxIcon + 9, cyIcon + 9]);
        line(c, '#d62828', 5.2, [cxIcon + 9, cyIcon - 9], [cxIcon - 9, cyIcon + 9]);
        drawText(c, font, step.text, rx + 66, cyIcon + 1, 30, '#b91c1c', 'left', rw - 82);
      } else if (step.kind === 'required') {
        box(c, rx, cursorY, rw, chipH, 16, '#eaf7ef', '#1c8468', 3.4);
        drawText(c, font, step.text, rx + 24, cursorY + chipH / 2 + 1, 30, '#105c40', 'left', rw - 44);
      } else if (step.kind === 'extra') {
        box(c, rx, cursorY, rw, chipH, 16, '#fff6dc', '#d97706', 3.2);
        drawText(c, font, '＋ 加菜：' + step.text, rx + 24, cursorY + chipH / 2 + 1, 30, '#92400e', 'left', rw - 44);
      } else if (step.kind === 'spice') {
        const isHot = (step.spice || 0) > 0;
        box(c, rx, cursorY, rw, chipH, 16, isHot ? '#fff1ed' : '#eaf7f1', isHot ? '#d94816' : '#1c8468', 3.2);
        drawText(c, font, '辣度：' + step.text, rx + 24, cursorY + chipH / 2 + 1, 30, isHot ? '#b91c1c' : '#13614c', 'left', rw - 44);
      } else {
        box(c, rx, cursorY, rw, chipH, 16, '#fdf2d6', '#b86a28', 3.2);
        drawText(c, font, '主单：' + step.text, rx + 24, cursorY + chipH / 2 + 1, 30, GUIDE_BUBBLE_STYLE.textColor, 'left', rw - 44);
      }
      cursorY += chipH + 10;
    }
  }

  // 最后一句「报单」气泡（大字高对比完整报单口语）
  if (calloutStep) {
    const bx = panelX + 20;
    const bw = panelW - 40;
    const by = cursorY + 4;
    box(c, bx, by, bw, calloutH, 20, '#fff7cc', '#e06218', 4);
    drawText(c, font, '「' + calloutStep.text + '」', bx + bw / 2, by + calloutH / 2, 34, GUIDE_BUBBLE_STYLE.textColor, 'center', bw - 28);
  }

  return { stage: 'order_reveal', revealedCount: revealed.length, calloutVisible: Boolean(calloutStep) };
}
