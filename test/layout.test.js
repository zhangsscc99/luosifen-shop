import test from 'node:test';
import assert from 'node:assert/strict';
import { feedLayout, detailLayout, FALLBACK_FEED, FALLBACK_DETAIL, MIN_HIT } from '../layout.js';
import { overlaps, rectInsideBox } from '../tap.js';
import { safeBox } from '../safe-box.js';

function assertHitRectsValid(name, rects, box) {
  for (const r of rects) {
    assert.ok(r.w >= MIN_HIT - 1e-6 && r.h >= MIN_HIT - 1e-6,
      `${name} 命中区 ${r.label || r.id || ''} 尺寸过小: ${r.w.toFixed(1)}x${r.h.toFixed(1)} < ${MIN_HIT}x${MIN_HIT}`);
    assert.ok(rectInsideBox(r, box),
      `${name} 命中区 ${r.label || r.id || ''} 超出 safeArea: ${JSON.stringify(r)} vs ${JSON.stringify(box)}`);
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      assert.equal(
        overlaps(rects[i], rects[j]),
        false,
        `${name} 命中区重叠: ${rects[i].label || rects[i].id} 与 ${rects[j].label || rects[j].id}`
      );
    }
  }
}

test('Feed 场景命中区 ≥ 88×88、互不重叠、全在 safeArea 内', () => {
  const boxes = [
    FALLBACK_FEED,
    { left: 48, top: 180, right: 560, bottom: 1120 },
  ];
  for (const box of boxes) {
    const f = feedLayout(box);
    const rects = [
      { ...f.potHit, label: 'feed.pot' },
      { ...f.actionBtn, label: 'feed.actionBtn' },
    ];
    assertHitRectsValid('Feed', rects, box);
  }
});

test('详情页所有命中区（顾客卡/6口锅/翻页键/操作栏/垃圾桶/13个配料按钮）≥ 88×88、互不重叠、全在 safeArea 内', () => {
  const boxes = [
    FALLBACK_DETAIL,
    { left: 24, top: 120, right: 688, bottom: 1480 },
    { left: 40, top: 140, right: 660, bottom: 1440 },
  ];
  for (const box of boxes) {
    const d = detailLayout(box);
    const playRects = [
      ...d.customers.map((r) => ({ ...r, label: 'customer-' + r.index })),
      ...d.pots.map((r) => ({ ...r, label: 'pot-' + r.id })),
      ...(d.potPrev ? [{ ...d.potPrev, label: 'potPrev' }] : []),
      ...(d.potNext ? [{ ...d.potNext, label: 'potNext' }] : []),
      ...(d.potMiniBar ? [{ ...d.potMiniBar, label: 'potMiniBar' }] : []),
      { ...d.actions.water, label: 'action-water' },
      { ...d.actions.noodles, label: 'action-noodles' },
      { ...d.actions.cook, label: 'action-cook' },
      { ...d.actions.bowl, label: 'action-bowl' },
      { ...d.actions.trash, label: 'action-trash' },
      ...d.ingredients.map((r) => ({ ...r, label: 'ing-' + r.id })),
      ...(d.rack ? [{ ...d.rack, label: 'rack' }] : []),
    ];
    assertHitRectsValid('Detail-Play', playRects, box);

    // 显式断言配料区按钮互不重叠且不与任何锅重叠
    for (const ing of d.ingredients) {
      assert.ok(ing.w >= MIN_HIT && ing.h >= MIN_HIT, `配料 ${ing.id} 小于 88x88`);
      for (const pot of d.pots) {
        assert.equal(overlaps(ing, pot), false, `配料 ${ing.id} 与锅 ${pot.id} 重叠`);
      }
    }

    // 结算页按钮命中区校验（通关解锁配菜+买锅+下一关三按钮 + 失败重闯按钮）
    const settlementRects = [
      { ...d.settlement.unlockIngBtn, label: 'settlement-unlockIng' },
      { ...d.settlement.buyPotBtn, label: 'settlement-buyPot' },
      { ...d.settlement.nextLevelBtn, label: 'settlement-nextLevel' },
    ];
    assertHitRectsValid('Detail-Settlement', settlementRects, box);
    assertHitRectsValid('Detail-FailedSettlement', [{ ...d.settlement.retryLevelBtn, label: 'settlement-retryLevel' }], box);

    // BRIEF-v5：开场介绍跳过按钮与下一步按钮 ≥ 88×88、互不重叠、全在 safeArea 内
    assertHitRectsValid('Detail-Intro', [
      { ...d.intro.skipBtn, label: 'intro-skipBtn' },
      { ...d.intro.nextBtn, label: 'intro-nextBtn' },
    ], box);
  }
});

test('safeBox 正确避开右侧与底部 avoidAreas', () => {
  const box = safeBox(
    { left: 0, top: 96, right: 720, bottom: 1520 },
    [
      { left: 580, top: 500, right: 720, bottom: 1300 },
      { left: 0, top: 1200, right: 720, bottom: 1520 },
    ],
    720,
    1560
  );
  assert.ok(box);
  assert.ok(box.right <= 580 + 1e-6);
  assert.ok(box.bottom <= 1200 + 1e-6);
});

test('BRIEF-v3 主厨台：6 锅同一 y 带横排（单锅直径 ≥105px）、配料在锅上方不在最底部条、顾客占屏高 ≥15%', () => {
  const boxes = [
    FALLBACK_DETAIL,
    { left: 55, top: 200, right: 639, bottom: 1523 },
    { left: 56, top: 196, right: 576, bottom: 1170 },
    { left: 100, top: 160, right: 530, bottom: 1420 },
    { left: 0, top: 0, right: 400, bottom: 680 },
  ];
  const cssScale390 = 844 / 1560;
  const cssScale360 = 780 / 1560;

  for (const b of boxes) {
    const d = detailLayout(b);
    assert.equal(d.customers.length, 4);

    // 1. 6 口砂锅严格落在同一水平 y 带内，按 x 递增横向排成一排，绝不 2×3 竖摞
    assert.equal(d.allPots.length, 6, '必须包含全部 6 口砂锅');
    assert.equal(new Set(d.allPots.map((r) => r.y)).size, 1, '6 口砂锅必须在同一水平 y 带内');
    assert.equal(new Set(d.allPots.map((r) => Math.round(r.worldX))).size, 6, '6 口砂锅必须横向依次排开');
    for (let i = 1; i < d.allPots.length; i++) {
      assert.ok(d.allPots[i].worldX > d.allPots[i - 1].worldX, '砂锅必须从左到右单调横排');
    }

    // 横滑/翻页切片应能完整遍历全部 6 口锅且都在安全区内
    const seenPots = new Set();
    for (let po = 0; po <= d.maxPotOffset; po++) {
      const pv = detailLayout(b, { potOffset: po });
      assert.equal(new Set(pv.pots.map((r) => r.y)).size, 1);
      for (const pot of pv.pots) {
        seenPots.add(pot.id);
        assert.ok(rectInsideBox(pot, b), `potOffset=${po} 时锅 ${pot.id} 超出安全区`);
      }
      const rects = [
        ...pv.customers.map((r) => ({ ...r, label: 'c-' + r.index })),
        ...pv.pots.map((r) => ({ ...r, label: 'p-' + r.id })),
        ...(pv.potPrev ? [{ ...pv.potPrev, label: 'potPrev' }] : []),
        ...(pv.potNext ? [{ ...pv.potNext, label: 'potNext' }] : []),
        ...(pv.potMiniBar ? [{ ...pv.potMiniBar, label: 'potMiniBar' }] : []),
        ...Object.values(pv.actions).map((r) => ({ ...r, label: 'a-' + r.id })),
        ...pv.ingredients.map((r) => ({ ...r, label: 'i-' + r.id })),
        { ...pv.pause, label: 'pause' },
        ...(pv.rack ? [{ ...pv.rack, label: 'rack' }] : []),
      ];
      assertHitRectsValid('worktop-potOffset-' + po, rects, b);
    }
    assert.equal(seenPots.size, 6, '通过横滑/翻页必须能访问全部 6 口砂锅');

    // 2. 配料严格位于砂锅上方（绝不在画面最底部条）
    for (const ing of d.ingredients) {
      assert.ok(ing.y + ing.h <= d.stoveRect.y + 1e-6, `配料 ${ing.id} 必须位于砂锅上方`);
      assert.ok(ing.y < d.actions.water.y, `配料 ${ing.id} 不得位于画面最底部条`);
    }
    assert.ok(d.trayRect.y + d.trayRect.h <= d.stoveRect.y + 1e-6, '配料台整体必须在砂锅上方');

    // 3. 标准竖屏下：单锅可视直径 ≥ 105 CSS px（390px 与 360px 均达标）、顾客立绘占屏高 ≥ 15%
    if (b === FALLBACK_DETAIL) {
      d.allPots.forEach((r) => {
        assert.ok(r.diameter * cssScale390 >= 105, `390px 屏下锅直径不足 105px: ${(r.diameter * cssScale390).toFixed(1)}`);
        assert.ok(r.diameter * cssScale360 >= 105, `360px 屏下锅直径不足 105px: ${(r.diameter * cssScale360).toFixed(1)}`);
      });
      d.ingredients.forEach((r) => {
        assert.ok(r.diameter * cssScale390 >= 60, `配料 ${r.id} 直径不足 60px`);
      });
      assert.ok(d.customers[0].h / 1560 >= 0.15, `顾客立绘高度占比不足 15%: ${(d.customers[0].h / 1560 * 100).toFixed(1)}%`);
    }
    if (b.right - b.left >= 584) {
      d.allPots.forEach((r) => {
        assert.ok(r.diameter * cssScale390 >= 105, `宽安全区下锅直径不足 105px: ${(r.diameter * cssScale390).toFixed(1)}`);
      });
    }

    // 4. 单排横滑模式可完整覆盖全部 13 样配料且所有命中区合法
    const reached = new Set();
    for (let i = 0; i <= d.maxOffset; i++) {
      const view = detailLayout(b, i);
      assert.equal(new Set(view.ingredients.map((r) => r.y)).size, 1);
      view.ingredients.forEach((r) => reached.add(r.id));
      const rects = [
        ...view.customers.map((r) => ({ ...r, label: 'c-' + r.index })),
        ...view.pots.map((r) => ({ ...r, label: 'p-' + r.id })),
        ...(view.potPrev ? [{ ...view.potPrev, label: 'potPrev' }] : []),
        ...(view.potNext ? [{ ...view.potNext, label: 'potNext' }] : []),
        ...(view.potMiniBar ? [{ ...view.potMiniBar, label: 'potMiniBar' }] : []),
        ...Object.values(view.actions).map((r) => ({ ...r, label: 'a-' + r.id })),
        ...view.ingredients.map((r) => ({ ...r, label: 'i-' + r.id })),
        { ...view.pause, label: 'pause' },
        ...(view.rack ? [{ ...view.rack, label: 'rack' }] : []),
      ];
      assertHitRectsValid('worktop-ingOffset-' + i, rects, b);
    }
    assert.equal(reached.size, 13);

    // 开场跳过按钮在所有安全区下均满足 ≥ 88×88 且在安全区内
    assertHitRectsValid('intro-safe-' + (b.right - b.left) + 'x' + (b.bottom - b.top), [
      { ...d.intro.skipBtn, label: 'intro-skipBtn' },
      { ...d.intro.nextBtn, label: 'intro-nextBtn' },
    ], b);
  }
});
