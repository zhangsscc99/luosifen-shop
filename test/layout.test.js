import test from 'node:test';
import assert from 'node:assert/strict';
import { feedLayout, detailLayout, FALLBACK_FEED, FALLBACK_DETAIL, MIN_HIT } from '../layout.js';
import { overlaps, rectInsideBox } from '../tap.js';
import { safeBox } from '../safe-box.js';

function assertHitRectsValid(name, rects, box) {
  for (const r of rects) {
    assert.ok(r.w >= MIN_HIT - 1e-6 && r.h >= MIN_HIT - 1e-6,
      `${name} 命中区 ${r.label} 尺寸过小: ${r.w.toFixed(1)}x${r.h.toFixed(1)} < ${MIN_HIT}x${MIN_HIT}`);
    assert.ok(rectInsideBox(r, box),
      `${name} 命中区 ${r.label} 超出 safeArea: ${JSON.stringify(r)} vs ${JSON.stringify(box)}`);
  }
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      assert.equal(
        overlaps(rects[i], rects[j]),
        false,
        `${name} 命中区重叠: ${rects[i].label} 与 ${rects[j].label}`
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

test('详情页所有命中区（顾客卡/6口锅/操作栏/垃圾桶/13个配料按钮）≥ 88×88、互不重叠、全在 safeArea 内', () => {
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
      { ...d.actions.water, label: 'action-water' },
      { ...d.actions.noodles, label: 'action-noodles' },
      { ...d.actions.cook, label: 'action-cook' },
      { ...d.actions.trash, label: 'action-trash' },
      ...d.ingredients.map((r) => ({ ...r, label: 'ing-' + r.id })),
    ];
    assertHitRectsValid('Detail-Play', playRects, box);

    // 显式断言配料区按钮互不重叠且不与任何锅重叠
    for (const ing of d.ingredients) {
      assert.ok(ing.w >= MIN_HIT && ing.h >= MIN_HIT, `配料 ${ing.id} 小于 88x88`);
      for (const pot of d.pots) {
        assert.equal(overlaps(ing, pot), false, `配料 ${ing.id} 与锅 ${pot.id} 重叠`);
      }
    }

    // 结算页按钮命中区校验（通关双按钮 + 失败重闯按钮）
    const settlementRects = [
      { ...d.settlement.buyPotBtn, label: 'settlement-buyPot' },
      { ...d.settlement.nextLevelBtn, label: 'settlement-nextLevel' },
    ];
    assertHitRectsValid('Detail-Settlement', settlementRects, box);
    assertHitRectsValid('Detail-FailedSettlement', [{ ...d.settlement.retryLevelBtn, label: 'settlement-retryLevel' }], box);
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

test('主厨台两列三排，单排滑动与展开时所有实物、暂停、切换键都在安全区', () => {
  for (const b of [FALLBACK_DETAIL, { left: 55, top: 200, right: 639, bottom: 1523 },
    { left: 56, top: 196, right: 576, bottom: 1170 }, { left: 100, top: 160, right: 530, bottom: 1420 },
    { left: 0, top: 0, right: 400, bottom: 680 }]) {
    const d = detailLayout(b);
    assert.equal(d.customers.length, 4);
    assert.equal(new Set(d.pots.map(r => r.x)).size, 2);
    assert.equal(new Set(d.pots.map(r => r.y)).size, 3);
    assert.equal(d.ingredients.length, d.compact ? 13 - d.maxOffset : 13);
    const reached = new Set();
    for (let i = -1; i <= d.maxOffset; i++) {
      const view = i < 0 ? d : detailLayout(b, i);
      const rects = [...view.customers, ...view.pots, ...Object.values(view.actions),
        ...view.ingredients, view.pause, view.rack];
      assertHitRectsValid('worktop', rects, b);
      if (i >= 0) {
        assert.equal(new Set(view.ingredients.map(r => r.y)).size, 1);
        view.ingredients.forEach(r => reached.add(r.id));
      }
      if (b.right - b.left >= 584) {
        view.pots.forEach(r => assert.ok(r.diameter >= 242));
        view.ingredients.forEach(r => assert.ok(r.diameter * 844 / 1560 >= 60));
      }
    }
    assert.equal(reached.size, 13);
    if (!d.compact) assert.deepEqual([...reached], d.ingredients.map(r => r.id));
  }
});
