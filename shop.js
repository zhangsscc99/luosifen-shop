// 2D 平涂手绘店面、整张木质主厨台、上方配料架、6 口砂锅横向总览条与顶部 HUD。
// 风格规范：平涂色块 + 2 阶手绘明暗 + 干净深暖棕描边（#3b201c），零 3D 渲染/金属反射。
import { local, line, oval, path, box, shadow, lettering, drawText } from './renderer.js';
import { food, porcelain } from './food.js';
import { INGREDIENTS, INGREDIENT_MAP, MAX_POTS } from './kitchen.js';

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

  // 时间 / 金币 / 出餐计数槽
  for (const x of [191, 333, 474]) box(c, x, 20, 119, 46, 22, '#4d2326', '#db8b48', 2.4);
  oval(c, 207, 43, 22, 22, '#fff5d6', '#f09d26', 4.5);
  box(c, 200, 13, 14, 7, 3, '#ffd55e', ink, 2);
  line(c, ink, 3.8, [207, 28], [207, 43], [217, 48]);
  drawText(c, font, Math.ceil(state.timeLeft) + 's', 269, 44, 29, state.timeLeft < 12 ? '#ff885c' : '#fff', 'center', 73);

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

function dish(c, font, r, status, guideHighlight = false, animTime = 0) {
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
      fill = '#b4623c';
      rim = '#6e3422';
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
    drawText(c, font, String(i + 1), cx, cy + 1, 17, pot.unlocked ? '#fff9df' : '#422019');
  }

  // 底部横排标识说明（清晰落在边框内不压线）
  const rangeText = b.maxPotOffset > 0
    ? ('6口砂锅横排 · 第' + (b.potOffset + 1) + '-' + (b.potOffset + b.visiblePotCount) + '口（可左右滑/点选）')
    : '6口砂锅全景横排（1-6号）';
  drawText(c, font, rangeText, bar.x + bar.w / 2, bar.y + bar.h - 17, 15, '#ffe7a6', 'center', bar.w - 16);
}
