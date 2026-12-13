import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createKitchen,
  INITIAL_POTS,
  MAX_POTS,
  MAX_QUEUE,
  POT_PRICES,
  TRASH_LOSS,
  BURN_LOSS,
  LEAVE_LOSS,
  BURNT_RESET_DELAY,
  MAX_CONSECUTIVE_FAILS,
  TUTORIAL_LEVELS,
  INGREDIENTS,
  INITIAL_UNLOCKED_INGREDIENTS,
  LOCKED_INGREDIENTS,
  INGREDIENT_MAP,
  BASE_PRICE,
  getLevelConfig,
  getLevelNewLockables,
  estimateSingleOrderSeconds,
  estimateOptimalPathSeconds,
  DEFAULT_LEVELS,
  TUTORIAL_ORDER_SEQUENCE,
  TUTORIAL_TIMER_INTRO_KEY,
  STAGES,
  INTRO_STEPS,
  PRESENTATION_CONFIG,
  getCustomerEntranceTiming,
  formatOrderSpec,
  buildOrderCalloutText,
  buildOrderRevealSteps,
} from '../kitchen.js';
import { readFileSync } from 'node:fs';
import { GUIDE_BUBBLE_STYLE, SPOTLIGHT_STYLE, contrastRatio, computeGuideBubble, getGuideWiggleTransform } from '../shop.js';
import { detailLayout, FALLBACK_DETAIL, MIN_HIT } from '../layout.js';
import { getCustomerDrawPose } from '../patrons.js';
import { rectInsideBox } from '../tap.js';

const ALL_INGREDIENT_IDS = INGREDIENTS.map((i) => i.id);

function makeRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function makeFixedOrder(overrides = {}) {
  const avoid = overrides.avoid || ['cong'];
  const baseRequired = (overrides.baseRequired || ['suansun', 'muer', 'fuzhu', 'huasheng']).filter((id) => !avoid.includes(id));
  const garnishRequired = ['cong', 'xiangcai'].filter((id) => !avoid.includes(id));
  const extras = overrides.extras || ['zhujiao'];
  const spice = overrides.spice ?? 2;
  return {
    spice,
    avoid,
    baseRequired,
    extras,
    garnishRequired,
    reward: overrides.reward ?? 36,
  };
}

function advanceToCookable(k) {
  if (k.state.stage === 'intro') k.skipIntro();
  for (let i = 0; i < 80 && k.state.stage !== 'cookable'; i++) {
    k.tick(0.1);
  }
}

function cookOrderToBoiling(k, potId, order) {
  advanceToCookable(k);
  assert.equal(k.addWater(potId).ok, true);
  assert.equal(k.addNoodles(potId).ok, true);
  for (const b of order.baseRequired) {
    const r = k.addIngredient(b, potId);
    assert.equal(r.ok, true, '添加必配失败: ' + b);
  }
  for (const ex of order.extras) {
    const r = k.addIngredient(ex, potId);
    assert.equal(r.ok, true, '添加加菜失败: ' + ex);
  }
  for (const g of order.garnishRequired) {
    const r = k.addIngredient(g, potId);
    assert.equal(r.ok, true, '添加佐料失败: ' + g);
  }
  for (let s = 0; s < order.spice; s++) {
    const r = k.addIngredient('chili', potId);
    assert.equal(r.ok, true, '添加辣椒油失败');
  }
  const start = k.startCook(potId);
  assert.equal(start.ok, true, '开火煮失败: ' + JSON.stringify(start));
  const pot = k.state.pots[potId];
  assert.equal(pot.stage, 'cooking');
  let elapsed = 0;
  while (elapsed < pot.cookDuration + 0.1) {
    k.tick(0.2);
    elapsed += 0.2;
  }
  assert.equal(pot.stage, 'boiling');
}

test('开局 1 锅、上限 6 锅、买锅扣金币且金币不足时拦截', () => {
  const k = createKitchen({ rng: makeRng(1) });
  assert.equal(INITIAL_POTS, 1);
  assert.equal(k.state.potsUnlocked, INITIAL_POTS);
  assert.equal(k.getUnlockedPots().length, 1);
  assert.equal(k.state.pots.filter((p) => p.unlocked).length, 1);
  assert.equal(k.state.coins, 0);

  // 金币不足拦截
  const failBuy = k.buyPot();
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.reason, 'insufficient_coins');
  assert.equal(k.state.potsUnlocked, 1);

  // 逐口买到上限 6 锅并核对扣钱
  for (let target = 2; target <= MAX_POTS; target++) {
    const price = POT_PRICES[target - 1];
    k.state.shiftStartCoins += price;
    k.state.coins += price;
    const before = k.state.coins;
    const res = k.buyPot();
    assert.equal(res.ok, true);
    assert.equal(res.price, price);
    assert.equal(k.state.potsUnlocked, target);
    assert.equal(k.getUnlockedPots().length, target);
    assert.equal(k.state.coins, before - price);
    assert.equal(k.state.pots[target - 1].unlocked, true);
  }

  // 上限 6 口锅后再买被拦截
  k.state.shiftStartCoins += 999;
  k.state.coins += 999;
  const overMax = k.buyPot();
  assert.equal(overMax.ok, false);
  assert.equal(overMax.reason, 'max_pots');
  assert.equal(k.state.potsUnlocked, MAX_POTS);
});

test('加料顺序：正确顺序可推进，错序/跳步被拦截', () => {
  const k = createKitchen({ rng: makeRng(2), unlockedIngredients: ALL_INGREDIENT_IDS });
  advanceToCookable(k);
  k.state.customers = [];
  const order = makeFixedOrder({ spice: 2, avoid: ['cong'], extras: ['zhujiao'] });
  const c = k.spawnCustomer(order);
  advanceToCookable(k);
  k.selectCustomer(c.id);

  // 空锅不能直接加粉、加料或开煮
  assert.equal(k.addNoodles(0).reason, 'order_blocked');
  assert.equal(k.addIngredient('suansun', 0).reason, 'order_blocked');
  assert.equal(k.startCook(0).reason, 'order_blocked');

  // 加汤后不能跳步直接加料或开煮
  assert.equal(k.addWater(0).ok, true);
  assert.equal(k.addIngredient('suansun', 0).reason, 'order_blocked');
  assert.equal(k.startCook(0).reason, 'order_blocked');

  // 加粉后进入 base，不能跳步加 extra 或 finish
  assert.equal(k.addNoodles(0).ok, true);
  assert.equal(k.state.pots[0].subStep, 'base');
  assert.equal(k.addIngredient('zhujiao', 0).reason, 'order_blocked');
  assert.equal(k.addIngredient('chili', 0).reason, 'order_blocked');

  // 逐一加入必配底料，验证点一下加一次料且计数正确
  for (const id of order.baseRequired) {
    const r = k.addIngredient(id, 0);
    assert.equal(r.ok, true);
    assert.equal(k.state.pots[0].counts[id], 1);
  }
  assert.equal(k.state.pots[0].subStep, 'extra');

  // extra 阶段不能跳步加 finish
  assert.equal(k.addIngredient('chili', 0).reason, 'order_blocked');
  assert.equal(k.addIngredient('zhujiao', 0).ok, true);
  assert.equal(k.state.pots[0].counts.zhujiao, 1);
  assert.equal(k.state.pots[0].subStep, 'finish');

  // 缺佐料或辣油不能开煮
  assert.equal(k.startCook(0).reason, 'order_blocked');
  assert.equal(k.addIngredient('xiangcai', 0).ok, true);
  assert.equal(k.startCook(0).reason, 'order_blocked');
});

test('辣度勺数映射：微辣 1 / 中辣 2 / 重辣 3，写错勺数判该单失败且只能丢垃圾桶', () => {
  for (const spice of [1, 2, 3]) {
    const k = createKitchen({ rng: makeRng(10 + spice), unlockedIngredients: ALL_INGREDIENT_IDS });
    k.state.customers = [];
    const order = makeFixedOrder({ spice, avoid: ['cong'], extras: ['luosirou'] });
    const c = k.spawnCustomer(order);
    k.selectCustomer(c.id);

    // 正确勺数可开煮并交付
    cookOrderToBoiling(k, 0, order);
    assert.equal(k.state.pots[0].chiliSpoons, spice);
    const served = k.servePot(0, c.id);
    assert.equal(served.ok, true);
    assert.ok(served.earned > 0);

    // 超勺数立即判做错（spoiled）
    const c2 = k.spawnCustomer(order);
    advanceToCookable(k);
    k.selectCustomer(c2.id);
    k.addWater(0);
    k.addNoodles(0);
    for (const id of order.baseRequired) k.addIngredient(id, 0);
    for (const id of order.extras) k.addIngredient(id, 0);
    for (const id of order.garnishRequired) k.addIngredient(id, 0);
    for (let s = 0; s < spice; s++) assert.equal(k.addIngredient('chili', 0).ok, true);
    const over = k.addIngredient('chili', 0);
    assert.equal(over.ok, false);
    assert.equal(over.spoiled, true);
    assert.equal(over.reason, 'wrong_spice');
    assert.equal(k.state.pots[0].stage, 'spoiled');
    assert.equal(k.servePot(0, c2.id).reason, 'spoiled_must_trash');
  }

  // 少加勺数点开火煮也判做错（中辣 2 勺只加 1 勺）
  const kUnder = createKitchen({ rng: makeRng(99), unlockedIngredients: ALL_INGREDIENT_IDS });
  advanceToCookable(kUnder);
  kUnder.state.customers = [];
  const order2 = makeFixedOrder({ spice: 2, avoid: ['cong'], extras: ['yazhang'] });
  const cUnder = kUnder.spawnCustomer(order2);
  advanceToCookable(kUnder);
  kUnder.selectCustomer(cUnder.id);
  kUnder.addWater(0);
  kUnder.addNoodles(0);
  for (const id of order2.baseRequired) kUnder.addIngredient(id, 0);
  for (const id of order2.extras) kUnder.addIngredient(id, 0);
  for (const id of order2.garnishRequired) kUnder.addIngredient(id, 0);
  assert.equal(kUnder.addIngredient('chili', 0).ok, true); // 仅 1 勺
  const cookFail = kUnder.startCook(0);
  assert.equal(cookFail.ok, false);
  assert.equal(cookFail.spoiled, true);
  assert.equal(cookFail.reason, 'wrong_spice');
  assert.equal(kUnder.state.pots[0].stage, 'spoiled');
});

test('教学关（1~2关）忌口键禁用+红叉警示且点击不加料，辣度给目标勺数提示，结束给过渡说明', () => {
  for (const tutorialLvl of [1, 2]) {
    for (const avoidItem of ['cong', 'xiangcai', 'suansun', 'huasheng', 'muer']) {
      const k = createKitchen({ rng: makeRng(20 + tutorialLvl), initialLevel: tutorialLvl, unlockedIngredients: ALL_INGREDIENT_IDS });
      advanceToCookable(k);
      assert.equal(k.isTutorialLevel(), true);
      k.state.customers = [];
      const order = makeFixedOrder({ spice: 2, avoid: [avoidItem], extras: ['qingcai'] });
      const c = k.spawnCustomer(order);
      advanceToCookable(k);
      k.selectCustomer(c.id);

      // 教学关：忌口键为禁用+警示态，辣椒油提示目标勺数
      const status = k.getIngredientStatus(avoidItem, 0);
      assert.equal(status.isTutorial, true);
      assert.equal(status.avoided, true);
      assert.equal(status.avoidWarning, true, avoidItem + ' 教学关必须处于红叉警示态');
      assert.equal(status.disabled, true, avoidItem + ' 教学关必须处于禁用态');

      const chiliStatus = k.getIngredientStatus('chili', 0);
      assert.equal(chiliStatus.showSpiceTarget, true, '教学关辣椒油按钮必须提示目标勺数');
      assert.equal(chiliStatus.targetSpice, 2);
      assert.equal(chiliStatus.spiceHint, '此单要 2 勺');

      // 教学关点击忌口键：不能加料、不报废、给出明确提示
      k.addWater(0);
      k.addNoodles(0);
      const res = k.addIngredient(avoidItem, 0);
      assert.equal(res.ok, false);
      assert.equal(res.blocked, true);
      assert.equal(res.tutorialProtected, true);
      assert.equal(res.spoiled, false);
      assert.equal(res.reason, 'tutorial_avoid_blocked');
      assert.equal(k.state.pots[0].added.includes(avoidItem), false, '教学关点击忌口键不得加料');
      assert.equal(k.state.pots[0].counts[avoidItem], undefined);
      assert.equal(k.state.pots[0].stage, 'seasoning', '教学关点击忌口键不得报废该锅');
      assert.match(k.state.notice, /不要/, '应给出明确的忌口拦截提示');
    }
  }

  // 教学最后一关（第 2 关）通关后应给出「我看不到提示了 / 后面没有提示了，靠你自己看订单」过渡说明
  const kEnd = createKitchen({ rng: makeRng(25), initialLevel: TUTORIAL_LEVELS, unlockedIngredients: ALL_INGREDIENT_IDS });
  kEnd.state.customers = [];
  for (let i = 0; i < 3; i++) {
    const ord = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'], reward: 34 });
    const cust = kEnd.spawnCustomer(ord);
    kEnd.selectCustomer(cust.id);
    cookOrderToBoiling(kEnd, 0, ord);
    assert.equal(kEnd.servePot(0, cust.id).ok, true);
  }
  kEnd.state.timeLeft = 0.05;
  kEnd.tick(0.2);
  assert.equal(kEnd.state.phase, 'settlement');
  assert.equal(kEnd.state.settlement.passed, true);
  assert.equal(kEnd.state.settlement.tutorialJustEnded, true);
  assert.match(kEnd.state.settlement.transitionNotice, /我看不到提示了/);
  assert.match(kEnd.state.settlement.transitionNotice, /后面没有提示了，靠你自己看订单/);

  // 进入第 3 关（正式关），开局同样给出过渡说明
  const adv = kEnd.startNextLevel();
  assert.equal(adv.ok, true);
  assert.equal(kEnd.state.level, TUTORIAL_LEVELS + 1);
  assert.equal(kEnd.isTutorialLevel(), false);
  assert.match(kEnd.state.notice, /我看不到提示了/);
  assert.match(kEnd.state.notice, /后面没有提示了，靠你自己看订单/);
});

test('正式关（≥3关）无任何提示：同一忌口键恢复正常态可加料，加错判做错→只能丢垃圾桶+扣金币', () => {
  for (const avoidItem of ['cong', 'xiangcai', 'suansun', 'huasheng', 'muer']) {
    const k = createKitchen({ rng: makeRng(20), initialLevel: TUTORIAL_LEVELS + 1, unlockedIngredients: ALL_INGREDIENT_IDS });
    advanceToCookable(k);
    assert.equal(k.isTutorialLevel(), false);
    k.state.shiftStartCoins = 100;
    k.state.coins = 100;
    k.state.customers = [];
    const order = makeFixedOrder({ spice: 3, avoid: [avoidItem], extras: ['qingcai'] });
    const c = k.spawnCustomer(order);
    advanceToCookable(k);
    k.selectCustomer(c.id);

    // 正式关无任何按钮提示：忌口按钮恢复正常态、无待加高亮、辣油不提示目标勺数
    const status = k.getIngredientStatus(avoidItem, 0);
    assert.equal(status.isTutorial, false);
    assert.equal(status.avoided, true);
    assert.equal(status.avoidWarning, false, '正式关忌口按钮不得显示红叉警示');
    assert.equal(status.disabled, false, '正式关忌口按钮不得禁用');
    assert.equal(status.needed, false, '正式关不得显示待加提示');

    const extraStatus = k.getIngredientStatus('qingcai', 0);
    assert.equal(extraStatus.needed, false, '正式关加菜不得显示待加提示');

    const chiliStatus = k.getIngredientStatus('chili', 0);
    assert.equal(chiliStatus.showSpiceTarget, false, '正式关辣椒油不得提示目标勺数');
    assert.equal(chiliStatus.targetSpice, null);
    assert.equal(chiliStatus.spiceHint, '');

    // 正式关点击同一忌口键：可以加进去，且立即判错（spoiled）
    k.addWater(0);
    k.addNoodles(0);
    const bad = k.addIngredient(avoidItem, 0);
    assert.equal(bad.ok, false);
    assert.equal(bad.spoiled, true);
    assert.equal(bad.reason, 'avoided');
    assert.equal(k.state.pots[0].added.includes(avoidItem), true, '正式关点击忌口键必须实际加入锅中');
    assert.equal(k.state.pots[0].counts[avoidItem], 1);
    assert.equal(k.state.pots[0].stage, 'spoiled');

    // 错误餐不可强行交付给顾客，也不能开煮
    assert.equal(k.startCook(0).reason, 'spoiled_must_trash');
    assert.equal(k.servePot(0, c.id).reason, 'spoiled_must_trash');

    // 只能丢垃圾桶，并真实扣除金币
    const coinsBefore = k.state.coins;
    const trashed = k.trashPot(0);
    assert.equal(trashed.ok, true);
    assert.equal(trashed.loss, TRASH_LOSS);
    assert.equal(k.state.levelLoss, TRASH_LOSS);
    assert.equal(k.state.trashCount, 1);
    assert.equal(k.state.coins, coinsBefore - TRASH_LOSS);
    assert.equal(k.state.pots[0].stage, 'empty');
  }
});

test('做错即扣金币：丢垃圾桶、糊锅、顾客耐心耗尽离店全部扣金币且账本一致', () => {
  const k = createKitchen({ rng: makeRng(30), unlockedIngredients: ALL_INGREDIENT_IDS });
  k.state.shiftStartCoins = 100;
  k.state.coins = 100;
  k.state.customers = [];

  // 1. 先交付 1 碗确认加钱
  const order1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'] });
  const c1 = k.spawnCustomer(order1);
  k.selectCustomer(c1.id);
  cookOrderToBoiling(k, 0, order1);
  const res = k.servePot(0, c1.id);
  assert.equal(res.ok, true);
  assert.ok(res.earned >= 28);
  const coinsAfterServe = k.state.coins;

  // 2. 沸腾超窗糊锅 -> 扣 BURN_LOSS，且锅自动复位
  const order2 = makeFixedOrder({ spice: 2, avoid: ['xiangcai'], extras: ['zhujiao'] });
  const c2 = k.spawnCustomer(order2);
  k.selectCustomer(c2.id);
  cookOrderToBoiling(k, 0, order2);
  const boilWin = k.state.pots[0].boilWindow;
  for (let t = 0; t < boilWin + 0.3; t += 0.2) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'burnt');
  assert.equal(k.state.burntCount, 1);
  assert.equal(k.state.coins, coinsAfterServe - BURN_LOSS);
  assert.equal(k.servePot(0, c2.id).reason, 'burnt');
  for (let t = 0; t < BURNT_RESET_DELAY + 0.3; t += 0.2) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'empty');

  // 3. 加错菜丢垃圾桶 -> 扣 TRASH_LOSS
  k.selectCustomer(c2.id);
  k.addWater(0);
  k.addNoodles(0);
  for (const id of order2.baseRequired) k.addIngredient(id, 0);
  assert.equal(k.addIngredient('qingcai', 0).spoiled, true); // 没点青菜
  const beforeTrash = k.state.coins;
  assert.equal(k.trashPot(0).loss, TRASH_LOSS);
  assert.equal(k.state.coins, beforeTrash - TRASH_LOSS);

  // 先正常交付 c2 清零 consecutiveFails，避免第 3 次直接连错打烊
  k.selectCustomer(c2.id);
  cookOrderToBoiling(k, 0, order2);
  assert.equal(k.servePot(0, c2.id).ok, true);

  // 4. 顾客耐心耗尽气走 -> 扣 LEAVE_LOSS
  const cLeave = k.state.customers[0] || k.spawnCustomer(order1);
  advanceToCookable(k);
  assert.ok(cLeave);
  cLeave.patience = 0.1;
  const beforeLeave = k.state.coins;
  k.tick(0.2);
  assert.equal(k.state.angryLeaves, 1);
  assert.equal(k.state.coins, beforeLeave - LEAVE_LOSS);
  assert.equal(k.state.levelLoss, BURN_LOSS + TRASH_LOSS + LEAVE_LOSS);
  const leaveEntry = k.state.ledger.find((e) => e.type === 'leave');
  assert.equal(leaveEntry.amount, -LEAVE_LOSS);
});

test('经营失败（连续失误/损失超上限/未达标）出现重闯本关，无法跳过与靠买锅绕过，重闯复位金币与进度', () => {
  // 场景 A：正式关第 3 关，关初金币 ¥200、3 口锅；关内先赚 1 单再买第 4 口锅，随后连续失误 3 次触发经营失败
  const k = createKitchen({ rng: makeRng(66), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  k.state.coins = 200;
  k.state.shiftStartCoins = 200;
  k.state.potsUnlocked = 3;
  k.state.shiftStartPotsUnlocked = 3;
  k.state.pots[2].unlocked = true;

  // 关内先做成 1 单，再买第 4 口锅（-¥110）
  k.state.customers = [];
  const goodOrder = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'], reward: 34 });
  const cGood = k.spawnCustomer(goodOrder);
  k.selectCustomer(cGood.id);
  cookOrderToBoiling(k, 0, goodOrder);
  assert.equal(k.servePot(0, cGood.id).ok, true);
  assert.equal(k.buyPot().ok, true);
  assert.equal(k.state.potsUnlocked, 4);

  // 连续 3 次误加忌口丢垃圾桶触发经营失败
  for (let i = 0; i < MAX_CONSECUTIVE_FAILS; i++) {
    const ord = makeFixedOrder({ spice: 2, avoid: ['xiangcai'], extras: ['zhujiao'] });
    const cust = k.spawnCustomer(ord);
    advanceToCookable(k);
    k.selectCustomer(cust.id);
    k.addWater(0);
    k.addNoodles(0);
    assert.equal(k.addIngredient('xiangcai', 0).spoiled, true);
    k.trashPot(0);
  }

  assert.equal(k.state.phase, 'settlement');
  assert.equal(k.state.settlement.failed, true);
  assert.equal(k.state.settlement.failReason, 'too_many_fails');
  assert.equal(k.state.settlement.canRetry, true);
  assert.equal(k.state.settlement.canAdvance, false);
  assert.equal(k.state.settlement.canBuyPot, false);

  // 严禁跳过本关，也严禁靠买锅绕过！
  const skipNext = k.startNextLevel();
  assert.equal(skipNext.ok, false);
  assert.equal(skipNext.reason, 'level_failed_must_retry');
  assert.equal(k.state.level, 3);
  assert.equal(k.state.phase, 'settlement');

  const skipDirect = k.startLevel(4);
  assert.equal(skipDirect.ok, false);
  assert.equal(skipDirect.reason, 'level_failed_must_retry');
  assert.equal(k.state.level, 3);

  k.state.coins = 999; // 即使金币足够，失败结算页也禁止买锅绕过
  const buyBlocked = k.buyPot();
  assert.equal(buyBlocked.ok, false);
  assert.equal(buyBlocked.reason, 'level_failed_must_retry');

  // 云存档检查点停留在关卡开始值
  const snap = k.snapshot();
  assert.equal(snap.coins, 200);
  assert.equal(snap.potsUnlocked, 3);
  assert.equal(snap.level, 3);

  // 点击「重闯本关」：金币、锅数与本关进度全部严格复位到关卡开始值
  const retried = k.retryLevel();
  assert.equal(retried.ok, true);
  assert.equal(retried.level, 3);
  assert.equal(k.state.phase, 'playing');
  assert.equal(k.state.settlement, null);
  assert.equal(k.state.coins, 200, '重闯后金币必须复位到关卡开始值');
  assert.equal(k.state.potsUnlocked, 3, '重闯后锅数必须复位到关卡开始值（关内买锅回滚）');
  assert.equal(k.state.pots[3].unlocked, false);
  assert.equal(k.state.levelRevenue, 0);
  assert.equal(k.state.levelLoss, 0);
  assert.equal(k.state.servedCount, 0);
  assert.equal(k.state.failedCount, 0);
  assert.equal(k.state.consecutiveFails, 0);
  assert.equal(k.state.ledger.length, 0);
  assert.equal(k.state.timeLeft, k.state.duration);
  assert.equal(k.state.pots.every((p) => p.stage === 'empty'), true);
  assert.equal(k.state.customers.length, 1);
  advanceToCookable(k);
  assert.equal(k.addWater(0).ok, true);

  // 场景 B：非连续失误但本关损失达上限（第 3 关 maxLoss = 36）同样判经营失败
  const kLoss = createKitchen({ rng: makeRng(77), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  advanceToCookable(kLoss);
  kLoss.state.customers = [];
  for (let i = 0; i < 3; i++) {
    // 每失误 1 次就交付 1 单打断连错计数，测试纯损失上限触发
    const oBad = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'] });
    const cBad = kLoss.spawnCustomer(oBad);
    advanceToCookable(kLoss);
    kLoss.selectCustomer(cBad.id);
    kLoss.addWater(0);
    kLoss.addNoodles(0);
    kLoss.addIngredient('cong', 0);
    kLoss.trashPot(0);
    if (i < 2) {
      const oOk = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'] });
      const cOk = kLoss.spawnCustomer(oOk);
      kLoss.selectCustomer(cOk.id);
      cookOrderToBoiling(kLoss, 0, oOk);
      assert.equal(kLoss.servePot(0, cOk.id).ok, true);
    }
  }
  assert.equal(kLoss.state.phase, 'settlement');
  assert.equal(kLoss.state.settlement.failed, true);
  assert.equal(kLoss.state.settlement.failReason, 'loss_limit');

  // 场景 C：打烊时间到但未完成达标单数/净赚，判经营失败且无法跳过
  const kIdle = createKitchen({ rng: makeRng(88), initialLevel: 3 });
  advanceToCookable(kIdle);
  kIdle.state.timeLeft = 0.05;
  kIdle.tick(0.2);
  assert.equal(kIdle.state.phase, 'settlement');
  assert.equal(kIdle.state.settlement.failed, true);
  assert.equal(kIdle.state.settlement.failReason, 'target_not_met');
  assert.equal(kIdle.startNextLevel().reason, 'level_failed_must_retry');
});

test('顾客随机出现与排队上限、耐心耗尽离店、状态复位不死锁', () => {
  // 正式关（第3关）支持多客排队上限 MAX_QUEUE=3 与完整耐心倒计时离店（教学关按 BRIEF-v4 为 queueCap=1 串行）
  const k = createKitchen({ rng: makeRng(40), initialLevel: 3 });
  advanceToCookable(k);
  assert.equal(k.state.customers.length, 1);

  // 推进时间让顾客排队到上限，确认超过 MAX_QUEUE 不再来客
  for (let i = 0; i < 360; i++) k.tick(0.2);
  assert.ok(k.state.customers.length <= MAX_QUEUE);

  // 直接塞满队列后尝试 spawnCustomer 返回 null
  while (k.state.customers.length < MAX_QUEUE) k.spawnCustomer();
  assert.equal(k.state.customers.length, MAX_QUEUE);
  assert.equal(k.spawnCustomer(), null);

  // 推进足够久让首客耐心耗尽离店
  const firstId = k.state.customers[0].id;
  const maxP = k.state.customers[0].patience;
  for (let t = 0; t < maxP + 0.4; t += 0.2) k.tick(0.2);
  assert.ok(!k.state.customers.some((c) => c.id === firstId));
  assert.ok(k.state.angryLeaves >= 1);
  assert.ok(k.state.levelLoss >= LEAVE_LOSS);
});

test('关卡结算对账（收入-损失=净赚，与逐单累加一致）、结算买锅与进下一关不死锁', () => {
  const k = createKitchen({ rng: makeRng(50), unlockedIngredients: ALL_INGREDIENT_IDS });
  k.state.customers = [];

  // 做成 2 单（串行接单，兼容教学关 queueCap=1）+ 加错菜丢桶 1 次
  const o1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['zhujiao'], reward: 34 });
  const o2 = makeFixedOrder({ spice: 3, avoid: ['xiangcai'], extras: ['luosirou', 'yazhang'], reward: 44 });
  const c1 = k.spawnCustomer(o1);

  k.selectCustomer(c1.id);
  cookOrderToBoiling(k, 0, o1);
  const s1 = k.servePot(0, c1.id);
  assert.equal(s1.ok, true);

  const c2 = k.spawnCustomer(o2);
  k.selectCustomer(c2.id);
  cookOrderToBoiling(k, 0, o2);
  const s2 = k.servePot(0, c2.id);
  assert.equal(s2.ok, true);

  // 加错顾客没点的加菜并丢垃圾桶
  const o3 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['qingcai'] });
  const c3 = k.spawnCustomer(o3);
  advanceToCookable(k);
  k.selectCustomer(c3.id);
  k.addWater(0);
  k.addNoodles(0);
  for (const id of o3.baseRequired) k.addIngredient(id, 0);
  assert.equal(k.addIngredient('zhujiao', 0).spoiled, true);
  assert.equal(k.trashPot(0).loss, TRASH_LOSS);

  // 推进至营业时间结束触发结算
  k.state.timeLeft = 0.1;
  k.tick(0.2);
  assert.equal(k.state.phase, 'settlement');
  const set = k.state.settlement;
  assert.ok(set);
  assert.equal(set.passed, true);

  // 逐单累加对账断言
  const ledgerRevenue = k.state.ledger.filter((e) => e.type === 'serve').reduce((sum, e) => sum + e.amount, 0);
  const ledgerLoss = k.state.ledger
    .filter((e) => e.type === 'trash' || e.type === 'burn' || e.type === 'leave')
    .reduce((sum, e) => sum + Math.abs(e.amount), 0);
  assert.equal(set.revenue, ledgerRevenue);
  assert.equal(set.loss, ledgerLoss);
  assert.equal(set.revenue - set.loss, set.net);
  assert.equal(set.servedCount, 2);
  assert.equal(set.trashCount, 1);
  assert.equal(set.coins, set.net);

  // 结算页买第 2 口锅（¥45）
  assert.ok(set.coins >= POT_PRICES[1], '净赚应足够买第2口锅: ' + set.coins);
  const bought = k.buyPot();
  assert.equal(bought.ok, true);
  assert.equal(k.state.potsUnlocked, 2);
  assert.equal(k.state.settlement.potsUnlocked, 2);

  // 进入下一关，状态全部复位且首单立即可接
  const next = k.startNextLevel();
  assert.equal(next.ok, true);
  assert.equal(k.state.level, 2);
  assert.equal(k.state.phase, 'playing');
  assert.equal(k.state.levelRevenue, 0);
  assert.equal(k.state.levelLoss, 0);
  assert.equal(k.state.servedCount, 0);
  assert.equal(k.state.potsUnlocked, 2);
  assert.equal(k.state.pots.every((p) => p.stage === 'empty'), true);
  assert.equal(k.state.customers.length, 1);
  advanceToCookable(k);
  assert.equal(k.addWater(0).ok, true);
  assert.equal(k.addNoodles(0).ok, true);
});

test('配料目录完整覆盖柳州螺蛳粉核心配料与加菜', () => {
  const ids = new Set(INGREDIENTS.map((i) => i.id));
  for (const required of ['suansun', 'muer', 'fuzhu', 'huasheng', 'suandoujiao', 'luosirou', 'zhujiao', 'yazhang', 'qingcai', 'ludan', 'cong', 'xiangcai', 'chili']) {
    assert.ok(ids.has(required), '缺少配料: ' + required);
  }
});

test('第 1 关可加配料数 ===3 且无锁定碟，未解锁碟点击被拦截且显示价格', () => {
  const k = createKitchen({ rng: makeRng(101) });
  const unlocked = k.getUnlockedIngredients();
  assert.equal(unlocked.length, 3, '第 1 关开局可加配菜必须固定为 3 样，实际: ' + unlocked.length);
  assert.deepEqual(unlocked, INITIAL_UNLOCKED_INGREDIENTS);
  assert.deepEqual(unlocked, ['suansun', 'fuzhu', 'huasheng']);
  assert.deepEqual(k.getVisibleIngredients(1), ['suansun', 'fuzhu', 'huasheng'], '第 1 关配料区只展示 3 样已解锁基础配菜，无锁定碟');

  // 开局可加配料全部处于已解锁态
  for (const id of unlocked) {
    const st = k.getIngredientStatus(id, 0);
    assert.equal(st.unlocked, true);
    assert.equal(st.locked, false);
    assert.equal(st.unlockPrice, 0);
  }

  // 所有未解锁碟子处于锁定态、显示解锁价格，且无论锅在何阶段点击加料均被拦截
  assert.equal(LOCKED_INGREDIENTS.length, INGREDIENTS.length - unlocked.length);
  advanceToCookable(k);
  k.addWater(0);
  k.addNoodles(0);
  for (const item of LOCKED_INGREDIENTS) {
    const st = k.getIngredientStatus(item.id, 0);
    assert.equal(st.locked, true, item.id + ' 第1关开局必须是锁定态');
    assert.equal(st.unlocked, false);
    assert.equal(st.disabled, true);
    assert.ok(st.unlockPrice > 0, item.id + ' 必须显示大于 0 的解锁价格');
    assert.equal(st.canUnlock, false, '0 金币时应显示买不起');

    const addRes = k.addIngredient(item.id, 0);
    assert.equal(addRes.ok, false);
    assert.equal(addRes.locked, true);
    assert.equal(addRes.blocked, true);
    assert.equal(addRes.spoiled, false);
    assert.equal(addRes.reason, 'ingredient_locked');
    assert.equal(addRes.price, item.unlockPrice);
    assert.match(addRes.message, new RegExp('¥' + item.unlockPrice));
    assert.equal(k.state.pots[0].added.includes(item.id), false, '锁定碟绝不可加入锅中');
    assert.equal(k.state.pots[0].stage, 'seasoning', '点锁定碟不得报废砂锅');
  }
});

test('配料解锁：金币不足拦截、解锁扣钱且本关立即可用、永久保留与失败重闯回滚', () => {
  const k = createKitchen({ rng: makeRng(202) });
  const target = INGREDIENT_MAP.qingcai;
  assert.equal(k.isIngredientUnlocked('qingcai'), false);

  // 1. 金币不足拦截（0 金币 / 差 1 元）
  const fail0 = k.unlockIngredient('qingcai');
  assert.equal(fail0.ok, false);
  assert.equal(fail0.reason, 'insufficient_coins');
  assert.equal(fail0.price, target.unlockPrice);
  assert.equal(k.isIngredientUnlocked('qingcai'), false);
  assert.equal(k.state.coins, 0);

  k.state.shiftStartCoins = target.unlockPrice - 1;
  k.state.coins = target.unlockPrice - 1;
  const failShort = k.unlockIngredient('qingcai');
  assert.equal(failShort.ok, false);
  assert.equal(failShort.reason, 'insufficient_coins');
  assert.equal(k.state.coins, target.unlockPrice - 1);
  assert.equal(k.isIngredientUnlocked('qingcai'), false);

  // 2. 通过第 1 关真实做完 1 碗赚金币，应直接买得起入门配料（青菜 ¥25 / 木耳 ¥20 ≤ 基础价 ¥28）
  const kReal = createKitchen({ rng: makeRng(203) });
  const firstCustomer = kReal.state.customers[0];
  cookOrderToBoiling(kReal, 0, firstCustomer.order);
  const served = kReal.servePot(0, firstCustomer.id);
  assert.equal(served.ok, true);
  assert.ok(kReal.state.coins >= target.unlockPrice, '第1关出1单即应买得起入门配料: ' + kReal.state.coins);
  assert.equal(kReal.getIngredientStatus('qingcai', 0).canUnlock, true);

  // 3. 金币足够解锁：扣钱、立即可用（同一关内直接可加入锅）
  const coinsBefore = kReal.state.coins;
  const unlocked = kReal.unlockIngredient('qingcai');
  assert.equal(unlocked.ok, true);
  assert.equal(unlocked.price, target.unlockPrice);
  assert.equal(kReal.state.coins, coinsBefore - target.unlockPrice);
  assert.equal(kReal.isIngredientUnlocked('qingcai'), true);
  assert.equal(kReal.getIngredientStatus('qingcai', 0).locked, false);

  // 重复解锁拦截
  assert.equal(kReal.unlockIngredient('qingcai').reason, 'already_unlocked');

  // 本关内立即可点并完成含青菜的订单
  kReal.state.customers = [];
  const vegOrder = {
    spice: 0,
    avoid: ['fuzhu'],
    baseRequired: ['suansun', 'huasheng'],
    extras: ['qingcai'],
    garnishRequired: [],
    reward: BASE_PRICE + 6,
  };
  const cVeg = kReal.spawnCustomer(vegOrder);
  kReal.selectCustomer(cVeg.id);
  cookOrderToBoiling(kReal, 0, vegOrder);
  assert.equal(kReal.state.pots[0].added.includes('qingcai'), true, '解锁后本关应立即可加料');
  assert.equal(kReal.servePot(0, cVeg.id).ok, true);

  // 通关进入下一关后永久保留解锁状态，且云存档可恢复（等待第 3 单到场激活倒计时后打烊）
  for (let i = 0; i < 40 && (!kReal.state.timerVisible || kReal.state.stage !== 'cookable'); i++) kReal.tick(0.1);
  kReal.state.timeLeft = 0.05;
  kReal.tick(0.2);
  assert.equal(kReal.state.phase, 'settlement');
  assert.equal(kReal.state.settlement.passed, true);
  const snap = kReal.snapshot();
  assert.ok(snap.unlockedIngredients.includes('qingcai'));
  assert.equal(kReal.startNextLevel().ok, true);
  assert.equal(kReal.isIngredientUnlocked('qingcai'), true, '进入第 2 关后已解锁配料必须永久可用');

  const kRestored = createKitchen({ rng: makeRng(204) });
  kRestored.restore(snap);
  assert.equal(kRestored.isIngredientUnlocked('qingcai'), true, '云存档恢复必须保留已解锁配料');

  // 4. 本关内解锁后若本关经营失败，重闯时一并回滚金币与本关新解锁配料（防白嫖）
  const kFail = createKitchen({ rng: makeRng(205), initialLevel: 3 });
  advanceToCookable(kFail);
  kFail.state.shiftStartCoins = 100;
  kFail.state.coins = 100;
  assert.equal(kFail.unlockIngredient('ludan').ok, true);
  assert.equal(kFail.isIngredientUnlocked('ludan'), true);
  kFail.state.timeLeft = 0.05;
  kFail.tick(0.2);
  assert.equal(kFail.state.settlement.failed, true);
  assert.equal(kFail.unlockIngredient('qingcai').reason, 'level_failed_must_retry');
  assert.equal(kFail.retryLevel().ok, true);
  assert.equal(kFail.state.coins, 100);
  assert.equal(kFail.isIngredientUnlocked('ludan'), false);
});

test('订单生成器 200 单随机抽样零违规（绝不点出未解锁配料，且每单带非空 required 且 required+avoid>=3）', () => {
  const scenarios = [
    { name: '第1关开局3料', level: 1, extraUnlocked: [], maxAvoid: 1, maxExtras: 0, maxSpice: 0 },
    { name: '第2关仅3基础料', level: 2, extraUnlocked: [], maxAvoid: 1, maxExtras: 0, maxSpice: 0 },
    { name: '第2关解锁木耳+葱花+辣油', level: 2, extraUnlocked: ['muer', 'cong', 'chili'], maxAvoid: 1, maxExtras: 0, maxSpice: 2 },
    { name: '第3关部分解锁', level: 3, extraUnlocked: ['muer', 'chili', 'qingcai', 'zhujiao', 'xiangcai'], maxAvoid: 2, maxExtras: 2, maxSpice: 3 },
    { name: '第4关全解锁', level: 4, extraUnlocked: LOCKED_INGREDIENTS.map((i) => i.id), maxAvoid: 2, maxExtras: 2, maxSpice: 3 },
  ];

  for (const sc of scenarios) {
    const k = createKitchen({
      rng: makeRng(300 + sc.level * 17 + sc.extraUnlocked.length),
      initialLevel: sc.level,
      unlockedIngredients: sc.extraUnlocked,
    });
    const unlockedSet = new Set(k.getUnlockedIngredients());
    let violations = 0;

    for (let i = 0; i < 200; i++) {
      k.state.customers = [];
      const c = k.spawnCustomer();
      assert.ok(c, sc.name + ' 第 ' + i + ' 单生成失败');
      const o = c.order;

      // 断言每单带 required 数组且非空、required.length + avoid.length >= 3
      assert.ok(Array.isArray(o.required) && o.required.length > 0, `${sc.name} 第 ${i} 单 required 不能为空`);
      assert.ok(o.required.length + o.avoid.length >= 3, `${sc.name} 第 ${i} 单 required+avoid 不足 3`);

      // 断言所有订单引用配料均已解锁（未解锁 chili 时 spice 必须为 0）
      const referenced = [...o.required, ...o.baseRequired, ...o.extras, ...o.garnishRequired, ...o.avoid, ...(o.spice > 0 ? ['chili'] : [])];
      for (const id of referenced) {
        if (!unlockedSet.has(id)) violations += 1;
      }

      // 断言忌口与必加不冲突
      for (const av of o.avoid) {
        assert.equal(o.required.includes(av), false);
        assert.equal(o.baseRequired.includes(av), false);
        assert.equal(o.garnishRequired.includes(av), false);
      }

      // 断言难度曲线约束
      assert.ok(o.avoid.length <= sc.maxAvoid, `${sc.name} 忌口数超限: ${o.avoid.length} > ${sc.maxAvoid}`);
      assert.ok(o.extras.length <= sc.maxExtras, `${sc.name} 加菜数超限: ${o.extras.length} > ${sc.maxExtras}`);
      const minAllowedSpice = (sc.level === 1 || !unlockedSet.has('chili')) ? 0 : 1;
      assert.ok(o.spice >= minAllowedSpice && o.spice <= sc.maxSpice, `${sc.name} 辣度越界: ${o.spice} not in [${minAllowedSpice}, ${sc.maxSpice}]`);
    }

    assert.equal(violations, 0, `${sc.name} 200 单随机抽样出现未解锁配料违规: ${violations}`);
  }
});

test('关卡 1→N 可用配料集合单调不减，且全解锁+全买锅经济可负担', () => {
  // 场景 A：自然逐关推进 + 逐关赚币解锁，可用配料集合单调不减
  const k = createKitchen({ rng: makeRng(404) });
  const unlockPlan = [
    [],                                // L1：固定 3 样基础配菜，无锁定碟
    ['muer', 'cong', 'chili'],         // L2
    ['qingcai', 'ludan', 'xiangcai'],  // L3
    ['suandoujiao', 'luosirou'],       // L4
    ['yazhang', 'zhujiao'],            // L5
  ];

  let prevSet = new Set();
  for (let lvl = 1; lvl <= 5; lvl++) {
    for (const id of unlockPlan[lvl - 1]) {
      const price = INGREDIENT_MAP[id].unlockPrice;
      k.state.shiftStartCoins += price;
      k.state.coins += price;
      assert.equal(k.unlockIngredient(id).ok, true);
    }
    const curAvail = k.getAvailableIngredients();
    const curSet = new Set(curAvail);
    for (const prevId of prevSet) {
      assert.ok(curSet.has(prevId), `第 ${lvl} 关丢失了之前可用的配料: ${prevId}`);
    }
    assert.ok(curSet.size >= prevSet.size, `第 ${lvl} 关可用配料数回退`);
    prevSet = curSet;

    // 关卡难度池配置本身也单调不减
    if (lvl > 1) {
      const prevCfg = getLevelConfig(lvl - 1);
      const curCfg = getLevelConfig(lvl);
      assert.ok(curCfg.maxSpice >= prevCfg.maxSpice);
      assert.ok(curCfg.maxAvoid >= prevCfg.maxAvoid);
      assert.ok(curCfg.maxExtras >= prevCfg.maxExtras);
    }

    // 达标通关进入下一关
    if (lvl < 5) {
      const cfg = getLevelConfig(lvl);
      k.state.customers = [];
      for (let s = 0; s < cfg.targetServed + 1; s++) {
        const cust = k.spawnCustomer();
        k.selectCustomer(cust.id);
        cookOrderToBoiling(k, 0, cust.order);
        assert.equal(k.servePot(0, cust.id).ok, true);
      }
      k.state.timeLeft = 0.05;
      k.tick(0.2);
      assert.equal(k.state.settlement.passed, true);
      assert.equal(k.startNextLevel().ok, true);
      advanceToCookable(k);
    }
  }
  assert.equal(prevSet.size, INGREDIENTS.length, '推进至第 5 关时应已解锁全部 13 样配料');

  // 场景 B：经济模型可负担性断言（4 关累计保守收益覆盖 10 配料解锁 + 5 口新锅）
  const totalIngredientCost = LOCKED_INGREDIENTS.reduce((sum, i) => sum + i.unlockPrice, 0);
  const totalPotCost = POT_PRICES.reduce((sum, p) => sum + p, 0);
  const cheapestIngredient = Math.min(...LOCKED_INGREDIENTS.map((i) => i.unlockPrice));
  assert.ok(cheapestIngredient <= BASE_PRICE, '最便宜配料应在第 1 关首单后即可解锁');
  // 保守估计 4 关共出 26 单（L1:5, L2:6, L3:7, L4:8），均单 ¥38.5，扣 3 次失误 -¥36 => ¥965
  const conservativeFourLevelNet = 26 * 38.5 - 3 * TRASH_LOSS;
  assert.ok(
    conservativeFourLevelNet >= totalIngredientCost + totalPotCost,
    `4 关保守净收益 ¥${conservativeFourLevelNet} 应覆盖全配料(¥${totalIngredientCost})+全买锅(¥${totalPotCost})`
  );
});

test('BRIEF-v3/v6 第 1 关固定 3 配菜无锁定碟、后续分关新增可解锁项且价格亲民', () => {
  assert.equal(INITIAL_UNLOCKED_INGREDIENTS.length, 3,
    '第 1 关开局可加配菜必须固定为 3 样，实际: ' + INITIAL_UNLOCKED_INGREDIENTS.length);

  // 第 1 关无任何锁定碟；第 2~5 关分关上新每关 2-3 样
  assert.equal(getLevelNewLockables(1).length, 0, '第 1 关不得摆放锁定碟');
  for (const lvl of [2, 3, 4, 5]) {
    const newItems = getLevelNewLockables(lvl);
    assert.ok(newItems.length >= 2 && newItems.length <= 3,
      `第 ${lvl} 关新增可解锁项应为 2-3 样，实际: ${newItems.length}`);
  }

  // 第 1 关可见配料 = 3 已解锁 + 0 锁定碟
  const k = createKitchen({ rng: makeRng(501) });
  const visibleL1 = k.getVisibleIngredients(1);
  const lockedVisibleL1 = visibleL1.filter((id) => !k.isIngredientUnlocked(id));
  assert.equal(visibleL1.length, 3);
  assert.equal(lockedVisibleL1.length, 0, '第 1 关台面不得有锁定碟');

  // 第 2 关首批解锁项价格亲民（≤ 1 单基础收入 ¥28）
  for (const item of getLevelNewLockables(2)) {
    assert.ok(item.unlockPrice <= BASE_PRICE,
      `第 2 关首批解锁项 ${item.id} 价格 ¥${item.unlockPrice} 应 ≤ 1 单基础收入 ¥${BASE_PRICE}`);
  }
});

test('BRIEF-v3 第 1 关教学关：时限 ≥2×最优路径（最优路径 ≤ 时限×60%）、目标 2 单（5单串行教学）、分步引导、无失败惩罚', () => {
  const cfg1 = getLevelConfig(1);
  const optimalSec = estimateOptimalPathSeconds(cfg1, INITIAL_UNLOCKED_INGREDIENTS);
  assert.ok(optimalSec <= cfg1.duration * 0.6,
    `第 1 关最优路径 ${optimalSec}s 必须 ≤ 时限×60% (${cfg1.duration * 0.6}s)`);
  assert.ok(cfg1.duration >= optimalSec * 2,
    `第 1 关时限 ${cfg1.duration}s 必须 ≥ 2×最优路径 (${optimalSec * 2}s)`);
  assert.ok(cfg1.targetServed >= 2 && cfg1.targetServed <= 3,
    `第 1 关目标单数应为 2-3 单，实际: ${cfg1.targetServed}`);
  assert.equal(cfg1.autoOrderCap, 5, 'BRIEF-v4 串行教学序列应包含 5 单');
  assert.equal(cfg1.noFailPenalty, true, '第 1 关必须无失败惩罚');

  // 1. 验证第 1 关分步引导完整走通：加汤 → 加粉 → 按序加 3 样基础配菜 → 开火 → 沸腾 → 出餐
  const k = createKitchen({ rng: makeRng(502), initialLevel: 1 });
  advanceToCookable(k);
  k.state.customers = [];
  const ord = {
    spice: 0,
    avoid: [],
    required: ['suansun', 'fuzhu', 'huasheng'],
    baseRequired: ['suansun', 'fuzhu', 'huasheng'],
    extras: [],
    garnishRequired: [],
    reward: BASE_PRICE,
  };
  const c = k.spawnCustomer(ord);
  advanceToCookable(k);
  k.selectCustomer(c.id);

  assert.equal(k.getTutorialGuide().step, 'water');
  assert.equal(k.getTutorialGuide().targetId, 'water');
  assert.equal(k.addWater().ok, true);

  assert.equal(k.getTutorialGuide().step, 'noodles');
  assert.equal(k.getTutorialGuide().targetId, 'noodles');
  assert.equal(k.addNoodles().ok, true);

  for (const bId of ord.baseRequired) {
    const g = k.getTutorialGuide();
    assert.equal(g.step, 'base');
    assert.equal(g.targetType, 'ingredient');
    assert.equal(g.targetId, bId);
    assert.equal(k.addIngredient(bId).ok, true);
  }

  assert.equal(k.getTutorialGuide().step, 'cook');
  assert.equal(k.getTutorialGuide().targetId, 'cook');
  assert.equal(k.startCook().ok, true);

  assert.equal(k.getTutorialGuide().step, 'wait_boil');
  for (let i = 0; i < 30; i++) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'boiling');

  assert.equal(k.getTutorialGuide().step, 'serve');
  assert.equal(k.getTutorialGuide().targetId, 'bowl');
  assert.equal(k.servePot().ok, true);

  // 2. 验证第 1 关无失败惩罚：即使进入计时阶段后时间耗尽 0 单或多次失误也不会判经营失败
  const kNoFail = createKitchen({ rng: makeRng(503), initialLevel: 1 });
  advanceToCookable(kNoFail);
  kNoFail.state.timerVisible = true;
  kNoFail.state.timeLeft = 0.05;
  kNoFail.tick(0.2);
  assert.equal(kNoFail.state.phase, 'settlement');
  assert.equal(kNoFail.state.settlement.failed, false, '第 1 关教学关时间到 0 单也不应判失败惩罚');
  assert.equal(kNoFail.state.settlement.passed, true);
});

test('BRIEF-v3 点料自动派锅：连点汤水派两锅、米粉落唯一待粉锅、无匹配拦截、先点锅兜底与忌口校验', () => {
  // 正式关多客场景测试双锅自动派锅（购入第 2 口锅后）
  const k = createKitchen({ rng: makeRng(601), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  k.state.potsUnlocked = 2;
  k.state.shiftStartPotsUnlocked = 2;
  k.state.pots[1].unlocked = true;
  advanceToCookable(k);
  k.state.customers = [];
  const o1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['qingcai'] });
  const o2 = makeFixedOrder({ spice: 2, avoid: ['xiangcai'], extras: ['ludan'] });
  k.spawnCustomer(o1);
  k.spawnCustomer(o2);
  advanceToCookable(k);

  // 1. 不先点锅，连点两次「加汤水」：0 号空锅与 1 号空锅各加一次并设为当前锅
  const w1 = k.addWater();
  assert.equal(w1.ok, true);
  assert.equal(w1.potId, 0);
  assert.equal(w1.autoDispatched, true);
  assert.equal(k.state.selectedPotId, 0);
  assert.equal(k.state.pots[0].stage, 'broth');

  const w2 = k.addWater();
  assert.equal(w2.ok, true);
  assert.equal(w2.potId, 1);
  assert.equal(w2.autoDispatched, true);
  assert.equal(k.state.selectedPotId, 1);
  assert.equal(k.state.pots[1].stage, 'broth');

  // 无空锅时再点加汤水：被拦截，不覆写已有锅
  const w3 = k.addWater();
  assert.equal(w3.ok, false);
  assert.equal(w3.reason, 'no_matching_pot');

  // 2. 先给 0 号锅加米粉，此时仅 1 号锅处于 broth（唯一待加粉锅）
  assert.equal(k.addNoodles(0).ok, true);
  assert.equal(k.state.pots[0].stage, 'seasoning');
  assert.equal(k.state.pots[1].stage, 'broth');
  k.selectPot(0); // 故意停在 0 号锅，再不切锅直接点「加米粉」
  const nAuto = k.addNoodles();
  assert.equal(nAuto.ok, true);
  assert.equal(nAuto.potId, 1, '米粉必须自动落到唯一待加粉的 1 号锅');
  assert.equal(k.state.pots[1].stage, 'seasoning');

  // 所有锅都已加过粉时再点加米粉：拦截
  const nNone = k.addNoodles();
  assert.equal(nNone.ok, false);
  assert.equal(nNone.reason, 'no_matching_pot');

  // 3. 配料自动派锅：将两口锅都推至 extra 阶段（0 号要青菜，1 号要卤蛋）
  for (const b of o1.baseRequired) assert.equal(k.addIngredient(b, 0).ok, true);
  for (const b of o2.baseRequired) assert.equal(k.addIngredient(b, 1).ok, true);
  assert.equal(k.state.pots[0].subStep, 'extra');
  assert.equal(k.state.pots[1].subStep, 'extra');

  // 不切锅，直接点「卤蛋」自动落 1 号锅，直接点「青菜」自动落 0 号锅
  k.selectPot(0);
  const autoEgg = k.addIngredient('ludan');
  assert.equal(autoEgg.ok, true);
  assert.equal(autoEgg.potId, 1, '卤蛋应自动派往需要卤蛋的 1 号锅');
  const autoVeg = k.addIngredient('qingcai');
  assert.equal(autoVeg.ok, true);
  assert.equal(autoVeg.potId, 0, '青菜应自动派往需要青菜的 0 号锅');

  // 4. 保留「先点锅再点料」作为精确操作兜底（拥有 2 口锅时）
  const kPin = createKitchen({ rng: makeRng(602), unlockedIngredients: ALL_INGREDIENT_IDS });
  kPin.state.potsUnlocked = 2;
  kPin.state.shiftStartPotsUnlocked = 2;
  kPin.state.pots[1].unlocked = true;
  advanceToCookable(kPin);
  assert.equal(kPin.selectPot(1).ok, true);
  const pinnedWater = kPin.addWater();
  assert.equal(pinnedWater.ok, true);
  assert.equal(pinnedWater.potId, 1, '先点 1 号锅再点加汤水时，应优先落入 1 号锅');

  // 5. 自动派锅严格遵守正式关忌口校验（第 3 关点唯一锅的忌口仍判做错）
  const kFormal = createKitchen({ rng: makeRng(603), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  advanceToCookable(kFormal);
  kFormal.state.customers = [];
  const oAvoid = makeFixedOrder({ spice: 1, avoid: ['suansun'], extras: ['qingcai'] });
  kFormal.spawnCustomer(oAvoid);
  advanceToCookable(kFormal);
  assert.equal(kFormal.addWater().ok, true);
  assert.equal(kFormal.addNoodles().ok, true);
  const badRes = kFormal.addIngredient('suansun');
  assert.equal(badRes.ok, false);
  assert.equal(badRes.spoiled, true);
  assert.equal(badRes.reason, 'avoided');
});

test('BRIEF-v3 点料自动派锅随机压力测试：500 次零错配', () => {
  const rng = makeRng(20261213);
  const k = createKitchen({ rng, initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  advanceToCookable(k);
  k.state.potsUnlocked = MAX_POTS;
  k.state.shiftStartPotsUnlocked = MAX_POTS;
  for (let i = 0; i < MAX_POTS; i++) k.state.pots[i].unlocked = true;

  let mismatches = 0;
  let handled = 0;

  for (let trial = 0; trial < 500; trial++) {
    while (k.state.customers.length < 3) {
      if (!k.spawnCustomer()) break;
    }
    advanceToCookable(k);
    for (const c of k.state.customers) {
      if (c.entrance) c.entrance.stage = 'cookable';
    }
    // 防止压测中途超时/糊锅/顾客气走进入结算，专注检验 500 次自动派锅本身
    k.state.timeLeft = 60;
    for (const c of k.state.customers) c.patience = c.maxPatience;
    for (const p of k.state.pots) {
      if (p.stage === 'boiling') p.boilTimer = Math.max(p.boilTimer, 2.0);
    }

    const pots = k.state.pots;
    const emptyPot = pots.find((p) => p.stage === 'empty');
    const brothPot = pots.find((p) => p.stage === 'broth');
    const readyCookPot = pots.find((p) => p.stage === 'seasoning' && p.subStep === 'finish' &&
      p.order.garnishRequired.every((g) => p.added.includes(g)) && p.chiliSpoons === p.order.spice);
    const servableBoilingPot = pots.find((p) =>
      p.stage === 'boiling' && k.state.customers.some((c) =>
        p.chiliSpoons === c.order.spice &&
        c.order.baseRequired.every((b) => p.added.includes(b)) &&
        c.order.extras.every((e) => p.added.includes(e)) &&
        c.order.garnishRequired.every((g) => p.added.includes(g)) &&
        c.order.avoid.every((a) => !p.added.includes(a)) &&
        p.added.every((id) => INGREDIENT_MAP[id].group !== 'extra' || c.order.extras.includes(id))
      )
    );

    // 若某沸腾锅对应顾客已被其他锅提前交付，先清掉腾出空锅（避免无匹配死占）
    for (const p of pots) {
      if (p.stage === 'boiling' && p !== servableBoilingPot && !k.state.customers.some((c) => c.id === p.targetCustomerId)) {
        k.trashPot(p.id);
        k.state.consecutiveFails = 0;
        k.state.levelLoss = 0;
      }
    }

    const neededCandidates = [];
    for (const p of pots) {
      if (p.stage !== 'seasoning' || !p.order) continue;
      if (p.subStep === 'base') {
        const next = p.order.baseRequired.find((id) => !p.added.includes(id));
        if (next) neededCandidates.push({ id: next, expectedFirstPot: pots.find((q) => q.stage === 'seasoning' && q.subStep === 'base' && q.order.baseRequired.includes(next) && !q.added.includes(next)).id });
      } else if (p.subStep === 'extra') {
        const next = p.order.extras.find((id) => !p.added.includes(id));
        if (next) neededCandidates.push({ id: next, expectedFirstPot: pots.find((q) => q.stage === 'seasoning' && q.subStep === 'extra' && q.order.extras.includes(next) && !q.added.includes(next)).id });
      } else if (p.subStep === 'finish') {
        const nextG = p.order.garnishRequired.find((id) => !p.added.includes(id));
        if (nextG) neededCandidates.push({ id: nextG, expectedFirstPot: pots.find((q) => q.stage === 'seasoning' && q.subStep === 'finish' && q.order.garnishRequired.includes(nextG) && !q.added.includes(nextG)).id });
        else if (p.chiliSpoons < p.order.spice) neededCandidates.push({ id: 'chili', expectedFirstPot: pots.find((q) => q.stage === 'seasoning' && q.subStep === 'finish' && q.chiliSpoons < q.order.spice).id });
      }
    }

    // 重置显式锁锅标记，验证纯按锅号顺序自动派锅
    k.state.explicitPotSelected = false;
    const roll = rng();

    if (servableBoilingPot && roll < 0.35) {
      const res = k.servePot();
      if (!res.ok) mismatches++;
      handled++;
    } else if (readyCookPot && roll < 0.55) {
      const res = k.startCook();
      if (!res.ok || res.potId !== readyCookPot.id) mismatches++;
      handled++;
    } else if (neededCandidates.length > 0 && roll < 0.78) {
      const pick = neededCandidates[Math.floor(rng() * neededCandidates.length)];
      const res = k.addIngredient(pick.id);
      if (!res.ok || res.potId !== pick.expectedFirstPot) mismatches++;
      handled++;
    } else if (brothPot && roll < 0.88) {
      const res = k.addNoodles();
      if (!res.ok || res.potId !== brothPot.id) mismatches++;
      handled++;
    } else if (emptyPot) {
      const res = k.addWater();
      if (!res.ok || res.potId !== emptyPot.id) mismatches++;
      handled++;
    } else {
      const res = k.addWater();
      if (res.ok || res.reason !== 'no_matching_pot') mismatches++;
      handled++;
    }

    if (pots.some((p) => p.stage === 'cooking')) {
      k.tick(0.25);
    }
  }

  assert.equal(handled, 500, '必须完成 500 次自动派锅随机压测');
  assert.equal(mismatches, 0, '500 次随机自动派锅出现错配: ' + mismatches);
});

test('BRIEF-v4 放慢节奏延长时间：全关宽裕度（≤0.5/教学≤0.35）、耐心≥3×、来客间隔≥1.6×、时限≥150s/≥120s且单调递增难度', () => {
  const v3Durations = { 1: 90, 2: 80, 3: 80, 4: 85, 5: 85 };
  const jsonLevels = JSON.parse(readFileSync(new URL('../detail/assets/levels.json', import.meta.url), 'utf8')).levels;
  assert.equal(jsonLevels.length, DEFAULT_LEVELS.length, 'levels.json 关卡数应与 DEFAULT_LEVELS 一致');

  let prevCfg = null;
  for (let lvl = 1; lvl <= 6; lvl++) {
    const cfg = getLevelConfig(lvl);
    if (lvl <= jsonLevels.length) {
      assert.equal(jsonLevels[lvl - 1].duration, cfg.duration, `第 ${lvl} 关 levels.json 时限与 DEFAULT_LEVELS 不一致`);
      assert.equal(jsonLevels[lvl - 1].patience, cfg.patience, `第 ${lvl} 关 levels.json 耐心不一致`);
      assert.equal(jsonLevels[lvl - 1].spawnInterval, cfg.spawnInterval, `第 ${lvl} 关 levels.json 来客间隔不一致`);
      assert.equal(jsonLevels[lvl - 1].targetServed, cfg.targetServed, `第 ${lvl} 关 levels.json 目标单数不一致`);
    }

    // 1. 第 1 关时限 ≥ 150s 且目标 2 单；正式关时限 ≥ 旧值×1.6 且 ≥ 120s
    if (lvl === 1) {
      assert.ok(cfg.duration >= 150, `第 1 关时限 ${cfg.duration}s 必须 ≥ 150s`);
      assert.equal(cfg.targetServed, 2, `第 1 关目标单数必须为 2，实际: ${cfg.targetServed}`);
    } else {
      assert.ok(cfg.duration >= 120, `第 ${lvl} 关时限 ${cfg.duration}s 必须 ≥ 120s`);
      if (v3Durations[lvl]) {
        assert.ok(
          cfg.duration >= v3Durations[lvl] * 1.6,
          `第 ${lvl} 关时限 ${cfg.duration}s 必须 ≥ 旧值×1.6 (${v3Durations[lvl] * 1.6}s)`
        );
      }
    }

    // 2. 同时按「开局 5 料」与「截至本关全解锁最复杂配方」双重校验宽裕度
    const levelUnlockedIds = INGREDIENTS.filter((i) => (i.unlockLevel || 1) <= lvl).map((i) => i.id);
    for (const unlockedIds of [INITIAL_UNLOCKED_INGREDIENTS, levelUnlockedIds]) {
      const singleSec = estimateSingleOrderSeconds(cfg, unlockedIds);
      const totalOptimal = singleSec * cfg.targetServed;
      const maxRatio = cfg.tutorial ? 0.35 : 0.50;
      assert.ok(
        totalOptimal <= cfg.duration * maxRatio + 1e-6,
        `第 ${lvl} 关 最优路径×目标单数 (${totalOptimal.toFixed(2)}s) 超过 时限×${maxRatio} (${(cfg.duration * maxRatio).toFixed(2)}s)`
      );
      assert.ok(
        cfg.patience >= singleSec * 3.0 - 1e-6,
        `第 ${lvl} 关 顾客耐心 (${cfg.patience}s) 必须 ≥ 单份最优耗时×3.0 (${(singleSec * 3.0).toFixed(2)}s)`
      );
      assert.ok(
        cfg.spawnInterval >= singleSec * 1.6 - 1e-6,
        `第 ${lvl} 关 来客间隔 (${cfg.spawnInterval}s) 必须 ≥ 单份最优耗时×1.6 (${(singleSec * 1.6).toFixed(2)}s)`
      );
    }

    // 3. 难度仍单调递增：时限/耐心/来客间隔不得放宽回升，目标单数不得下降
    if (prevCfg) {
      assert.ok(cfg.duration <= prevCfg.duration, `第 ${lvl} 关时限 ${cfg.duration} 不得大于上一关 ${prevCfg.duration}`);
      assert.ok(cfg.patience <= prevCfg.patience, `第 ${lvl} 关耐心 ${cfg.patience} 不得回升高于上一关 ${prevCfg.patience}`);
      assert.ok(cfg.spawnInterval <= prevCfg.spawnInterval, `第 ${lvl} 关来客间隔 ${cfg.spawnInterval} 不得变大于上一关 ${prevCfg.spawnInterval}`);
      assert.ok(cfg.targetServed >= prevCfg.targetServed, `第 ${lvl} 关目标单数 ${cfg.targetServed} 不得低于上一关 ${prevCfg.targetServed}`);
    }
    prevCfg = cfg;
  }
});

test('BRIEF-v4 串行教学关：queueCap=1 300步任意时刻≤1客、5单固定3配菜渐进序列、无失败重闯', () => {
  const k = createKitchen({ rng: makeRng(4001), initialLevel: 1 });
  assert.equal(k.state.queueCap, 1, '教学关排队上限 queueCap 必须为 1');

  // 1. 随机跑 300 步断言任意时刻在场顾客 ≤ 1
  for (let step = 0; step < 300; step++) {
    k.tick(0.2);
    assert.ok(k.state.customers.length <= 1, `第 ${step} 步在场顾客超过 1 位: ${k.state.customers.length}`);
    if (step % 15 === 0) {
      // 尝试强制再来客也必须被 queueCap=1 拦截
      assert.equal(k.spawnCustomer(), null, '已有 1 位顾客时不得再生成第 2 位顾客');
    }
  }

  // 2. 完整跑通第 1~5 单串行教学序列，断言全 5 单只用固定 3 样基础配菜、不加辣、required+avoid>=3
  const kSeq = createKitchen({ rng: makeRng(4002), initialLevel: 1 });
  const observedOrders = [];
  for (let idx = 0; idx < 5; idx++) {
    // 推进至本单顾客到场
    for (let t = 0; t < 20 && kSeq.state.customers.length === 0; t++) kSeq.tick(0.1);
    assert.equal(kSeq.state.customers.length, 1, `第 ${idx + 1} 单应仅有 1 位顾客`);
    const cust = kSeq.state.customers[0];
    const o = cust.order;
    observedOrders.push(o);

    // 第 1 关全程固定 3 样已解锁基础配菜，无锁定碟、无辣度
    const activeSet = new Set(kSeq.getVisibleIngredients(1));
    assert.equal(activeSet.size, 3, `第 ${idx + 1} 单台面配菜必须固定为 3 样`);
    assert.equal(o.spice, 0, `第 ${idx + 1} 单不得加辣`);
    assert.deepEqual(o.extras, [], `第 ${idx + 1} 单不得出现其它加菜`);
    assert.ok(o.required.length > 0 && o.required.length + o.avoid.length >= 3);
    for (const id of [...o.required, ...o.avoid]) {
      assert.ok(activeSet.has(id), `第 ${idx + 1} 单引用了非第1关基础配菜: ${id}`);
    }

    cookOrderToBoiling(kSeq, 0, o);
    const served = kSeq.servePot(0, cust.id);
    assert.equal(served.ok, true, `第 ${idx + 1} 单交付失败`);
  }

  // 逐单核对 5 单教学序列：全加 → 少一样(不要腐竹) → 倒计时+不要酸笋 → 不要花生 → 限时全加收官
  assert.deepEqual(observedOrders[0].required, ['suansun', 'fuzhu', 'huasheng']);
  assert.deepEqual(observedOrders[0].avoid, []);
  assert.equal(observedOrders[0].timerEnabled, false);

  assert.deepEqual(observedOrders[1].required, ['suansun', 'huasheng']);
  assert.deepEqual(observedOrders[1].avoid, ['fuzhu']);
  assert.equal(observedOrders[1].timerEnabled, false);

  assert.deepEqual(observedOrders[2].required, ['fuzhu', 'huasheng']);
  assert.deepEqual(observedOrders[2].avoid, ['suansun']);
  assert.equal(observedOrders[2].timerEnabled, true);

  assert.deepEqual(observedOrders[3].required, ['suansun', 'fuzhu']);
  assert.deepEqual(observedOrders[3].avoid, ['huasheng']);
  assert.equal(observedOrders[3].timerEnabled, true);

  assert.deepEqual(observedOrders[4].required, ['suansun', 'fuzhu', 'huasheng']);
  assert.deepEqual(observedOrders[4].avoid, []);
  assert.equal(observedOrders[4].timerEnabled, true);

  // 5 单全部出完后顺利进入通关结算（无失败）
  kSeq.tick(0.1);
  assert.equal(kSeq.state.phase, 'settlement');
  assert.equal(kSeq.state.settlement.failed, false);
  assert.equal(kSeq.state.settlement.passed, true);

  // 3. 教学关多次做错（连续丢垃圾桶 4 次 + 损失超限）也不触发失败重闯
  const kMistake = createKitchen({ rng: makeRng(4003), initialLevel: 1 });
  advanceToCookable(kMistake);
  for (let i = 0; i < 4; i++) {
    kMistake.addWater(0);
    kMistake.trashPot(0);
  }
  assert.equal(kMistake.state.phase, 'playing', '教学关连续失误也不得触发失败重闯');
  kMistake.finishLevel('time_up');
  assert.equal(kMistake.state.settlement.failed, false);
  assert.equal(kMistake.state.settlement.canRetry, false);
});

test('BRIEF-v4 倒计时渐进引入：第1、2单隐藏不计时且300步无超时；第3单激活、时限≥单份×3、一次性提示只触发一次', () => {
  const k = createKitchen({ rng: makeRng(4010), initialLevel: 1 });
  const cfg1 = getLevelConfig(1);
  const singleSec = estimateSingleOrderSeconds(cfg1, INITIAL_UNLOCKED_INGREDIENTS);

  // 第 1 单：timerVisible === false，跑 300 步无任何超时事件且时间不扣、耐心不扣
  assert.equal(k.state.timerVisible, false);
  assert.equal(k.state.timerIntroShownCount, 0);
  const c1 = k.state.customers[0];
  const initTime = k.state.timeLeft;
  for (let step = 0; step < 300; step++) {
    k.tick(0.25);
    assert.equal(k.state.phase, 'playing');
    assert.equal(k.state.timeoutEvents.length, 0);
  }
  assert.equal(k.state.timeLeft, initTime, '第 1 单不计时时关卡倒计时不得减少');
  assert.equal(c1.patience, c1.maxPatience, '第 1 单不计时时顾客耐心不得减少');

  // 完成第 1 单 -> 迎来第 2 单：仍 timerVisible === false，再跑 300 步仍无超时
  cookOrderToBoiling(k, 0, c1.order);
  assert.equal(k.servePot(0, c1.id).ok, true);
  for (let t = 0; t < 20 && k.state.customers.length === 0; t++) k.tick(0.1);
  assert.equal(k.state.customers.length, 1);
  assert.equal(k.state.timerVisible, false, '第 2 单必须仍隐藏倒计时');
  assert.equal(k.state.timerIntroShownCount, 0);
  const c2 = k.state.customers[0];
  for (let step = 0; step < 300; step++) {
    k.tick(0.25);
    assert.equal(k.state.phase, 'playing');
    assert.equal(k.state.timeoutEvents.length, 0);
  }
  assert.equal(k.state.timeLeft, initTime, '第 2 单不计时时关卡倒计时不得减少');
  assert.equal(c2.patience, c2.maxPatience, '第 2 单不计时时顾客耐心不得减少');

  // 完成第 2 单 -> 迎来第 3 单：引入倒计时 + 一次性提示 + 首单计时时限 ≥ 单份×3
  cookOrderToBoiling(k, 0, c2.order);
  assert.equal(k.servePot(0, c2.id).ok, true);
  for (let t = 0; t < 20 && k.state.customers.length === 0; t++) k.tick(0.1);
  assert.equal(k.state.customers.length, 1);
  assert.equal(k.state.timerVisible, true, '第 3 单起必须开启并显示倒计时');
  assert.equal(k.state.timerIntroKey, TUTORIAL_TIMER_INTRO_KEY, '第 3 单必须设置一次性倒计时引导文案键');
  assert.ok(k.state.timerIntroText.includes('倒计时'), '第 3 单必须包含明确倒计时提示文案');
  assert.equal(k.state.timerIntroShownCount, 1, '一次性倒计时引导文案应恰好触发 1 次');
  assert.ok(
    k.state.firstTimedOrderLimit >= singleSec * 3.0,
    `第 3 单计时时限 ${k.state.firstTimedOrderLimit}s 必须 ≥ 单份最优耗时×3 (${(singleSec * 3).toFixed(2)}s)`
  );

  // 第 3 单演出结束后，计时真实生效（时间与耐心开始正常递减）
  const c3 = k.state.customers[0];
  advanceToCookable(k);
  k.tick(0.2);
  assert.ok(k.state.timeLeft < initTime, '第 3 单激活后关卡倒计时应开始递减');
  assert.ok(c3.patience < c3.maxPatience, '第 3 单激活后顾客耐心应开始递减');

  // 完成第 3 单 -> 迎来第 4 单：倒计时保持开启，一次性引导文案绝不再重复触发
  cookOrderToBoiling(k, 0, c3.order);
  assert.equal(k.servePot(0, c3.id).ok, true);
  for (let t = 0; t < 20 && k.state.customers.length === 0; t++) k.tick(0.1);
  assert.equal(k.state.timerVisible, true);
  assert.equal(k.state.timerIntroShownCount, 1, '一次性倒计时引导文案在第 4 单不得重复触发');
});

test('BRIEF-v4 教学引导绘制参数：气泡字号≥屏宽×0.06、对比度≥4.5:1、任意120ms抖动位移持续可见', () => {
  const layout = detailLayout(FALLBACK_DETAIL, { ingredientIds: ['suansun', 'muer', 'chili', 'huasheng', 'qingcai'] });
  const sampleGuides = [
    { step: 'water', targetRect: layout.actions.water, bubbleText: '点这里加汤水' },
    { step: 'noodles', targetRect: layout.actions.noodles, bubbleText: '点这里加米粉' },
    { step: 'base', targetRect: layout.ingredients[0], bubbleText: '点「酸笋」加料' },
    { step: 'cook', targetRect: layout.actions.cook, bubbleText: '点这里开火煮' },
    { step: 'wait_boil', targetRect: layout.pots[0], bubbleText: '猛火煮沸中稍等' },
    { step: 'serve', targetRect: layout.actions.bowl, bubbleText: '煮沸啦！点出餐碗' },
  ];

  // 1. 对比度断言 ≥ 4.5:1
  const ratio = contrastRatio(GUIDE_BUBBLE_STYLE.textColor, GUIDE_BUBBLE_STYLE.bgColor);
  assert.ok(ratio >= 4.5, `气泡文字与底色对比度 ${ratio}:1 必须 ≥ 4.5:1`);

  // 2. 每一步引导气泡字号 ≥ 屏宽 × 0.06（设计 720 宽、390 CSS 宽、360 CSS 宽三端均达标）
  const scale390 = 844 / 1560;
  const scale360 = 780 / 1560;
  for (const g of sampleGuides) {
    const bubble = computeGuideBubble(g, g.targetRect, layout.box, 720);
    assert.ok(bubble.fontSize >= 720 * 0.06, `${g.step} 气泡设计字号 ${bubble.fontSize} < 43.2`);
    assert.ok(bubble.fontSize * scale390 >= 390 * 0.06, `${g.step} 390px 屏下气泡字号 ${(bubble.fontSize * scale390).toFixed(1)} < 23.4`);
    assert.ok(bubble.fontSize * scale360 >= 360 * 0.06, `${g.step} 360px 屏下气泡字号 ${(bubble.fontSize * scale360).toFixed(1)} < 21.6`);
    assert.ok(bubble.contrast >= 4.5, `${g.step} 气泡对比度不足: ${bubble.contrast}`);
  }

  // 3. 连续 50 个随机/均匀相位，间隔 120ms 目标抖动/脉动位移始终显著（不掉到 0）
  for (let i = 0; i < 50; i++) {
    const t0 = i * 0.037;
    const a = getGuideWiggleTransform(t0);
    const b = getGuideWiggleTransform(t0 + 0.12);
    const dist = Math.hypot(b.tx - a.tx, b.ty - a.ty);
    assert.ok(dist >= 4.0, `相位 t=${t0.toFixed(3)} 间隔 120ms 抖动位移过小: ${dist.toFixed(2)}`);
  }
});

test('BRIEF-v5 状态机与开场介绍：初始阶段是 intro、禁止 intro 直跳 cookable、intro 只播一次、跳过按钮 ≥88×88 在安全区内', () => {
  assert.deepEqual(STAGES, ['intro', 'customer_walk_in', 'order_reveal', 'cookable']);
  assert.ok(INTRO_STEPS.length >= 3 && INTRO_STEPS.length <= 5, '开场介绍应包含身份交代与3-4条玩法要点');

  // 1. 初始阶段必须是 intro，不能直接跳到 cookable 或 order_reveal
  const k = createKitchen({ rng: makeRng(5001), initialLevel: 1 });
  assert.equal(k.state.stage, 'intro', '首次进入详情页初始阶段必须为 intro');
  assert.equal(k.state.introPlayCount, 1);
  assert.equal(k.state.introSeen, false);

  const directCookable = k.transitionStage('cookable');
  assert.equal(directCookable.ok, false, '禁止从 intro 直接跳到 cookable');
  assert.equal(directCookable.reason, 'invalid_stage_transition');
  assert.equal(k.state.stage, 'intro');

  const directReveal = k.transitionStage('order_reveal');
  assert.equal(directReveal.ok, false, '禁止从 intro 直接跳到 order_reveal');
  assert.equal(k.state.stage, 'intro');

  // intro 期间任何烹饪操作都返回拦截
  assert.equal(k.addWater().blocked, true);
  assert.equal(k.addNoodles().blocked, true);
  assert.equal(k.addIngredient('suansun').blocked, true);
  assert.equal(k.startCook().blocked, true);
  assert.equal(k.servePot().blocked, true);

  // 2. 跳过 intro 后进入 customer_walk_in（绝不直接进入 cookable）
  const skipped = k.skipIntro();
  assert.equal(skipped.ok, true);
  assert.equal(k.state.introSeen, true);
  assert.equal(k.state.stage, 'customer_walk_in', '跳过 intro 后必须进入 customer_walk_in，不得直接跳 cookable');

  // 3. 再次进入详情页（同实例重进 / 下一关 / 重闯 / 云存档恢复）不再播 intro
  const reenter = k.enterDetailScene();
  assert.equal(reenter.introPlayCount, 1, '再次进入详情页不得重播 intro');
  assert.notEqual(reenter.stage, 'intro');

  const snap = k.snapshot();
  assert.equal(snap.introSeen, true);
  const kRestored = createKitchen({ rng: makeRng(5002) });
  kRestored.restore(snap);
  assert.equal(kRestored.state.introSeen, true);
  assert.equal(kRestored.state.stage, 'customer_walk_in', '云档恢复 introSeen=true 后不再播 intro');
  kRestored.enterDetailScene();
  assert.notEqual(kRestored.state.stage, 'intro');

  // 4. 逐条点「下一步」看完 intro 同样进入 customer_walk_in
  const kWalkthrough = createKitchen({ rng: makeRng(5003), initialLevel: 1 });
  assert.equal(kWalkthrough.state.stage, 'intro');
  for (let i = 0; i < INTRO_STEPS.length - 1; i++) {
    const r = kWalkthrough.advanceIntro();
    assert.equal(r.ok, true);
    assert.equal(r.done, false);
    assert.equal(kWalkthrough.state.stage, 'intro');
  }
  const doneRes = kWalkthrough.advanceIntro();
  assert.equal(doneRes.ok, true);
  assert.equal(doneRes.done, true);
  assert.equal(kWalkthrough.state.stage, 'customer_walk_in');

  // 5. 跳过按钮命中区 ≥88×88 且在安全区内，气泡字号 ≥ 屏宽 0.06 且对比度 ≥ 4.5:1
  const lay = detailLayout(FALLBACK_DETAIL);
  assert.ok(lay.intro.skipBtn.w >= MIN_HIT && lay.intro.skipBtn.h >= MIN_HIT, '跳过按钮命中区必须 ≥ 88×88');
  assert.ok(rectInsideBox(lay.intro.skipBtn, FALLBACK_DETAIL), '跳过按钮必须严格落在 safeArea 内');
  assert.ok(GUIDE_BUBBLE_STYLE.introFontSize >= 720 * 0.06, '开场大字气泡字号必须 ≥ 屏宽×0.06');
  assert.ok(contrastRatio(GUIDE_BUBBLE_STYLE.textColor, GUIDE_BUBBLE_STYLE.bgColor) >= 4.5);
  assert.ok(SPOTLIGHT_STYLE.fullScreenScrimAlpha >= 0.7 && SPOTLIGHT_STYLE.minLumRatio >= 1.6);
});

test('BRIEF-v5 客人入店过场与订单分步 reveal：位移≥屏宽20%、时长≥0.6s、分步≥2且间隔≥150ms、期间操作全拦截且不耗计时', () => {
  const lay = detailLayout(FALLBACK_DETAIL);
  const designW = 720;

  // 1. 校验各关与各顺序客人的入店时长规则：第 1 关完整（0.8-1.5s），后续缩短但全部 ≥ 0.6s
  const l1First = getCustomerEntranceTiming(1, 1);
  const l1Second = getCustomerEntranceTiming(1, 2);
  const l3First = getCustomerEntranceTiming(3, 1);
  const l3Second = getCustomerEntranceTiming(3, 2);
  assert.ok(l1First.walkDuration >= 0.8 && l1First.walkDuration <= 1.5, '第1关首客入店时长应在 0.8-1.5s');
  assert.ok(l1Second.walkDuration >= 0.8 && l1Second.walkDuration <= 1.5, '第1关后续客人入店时长应在 0.8-1.5s');
  assert.ok(l3First.walkDuration >= 0.6 && l3First.walkDuration < l1First.walkDuration, '后续关卡可缩短但不得低于 0.6s');
  assert.ok(l3Second.walkDuration >= 0.6 && l3Second.walkDuration <= l3First.walkDuration, '后续关卡第2位客人可缩短且 ≥ 0.6s');
  for (const cfg of Object.values(PRESENTATION_CONFIG)) {
    assert.ok(cfg.walkDuration >= 0.6, '所有演出配置 walkDuration 必须 ≥ 0.6s');
    assert.ok(cfg.revealStepInterval >= 0.15, '所有演出配置 revealStepInterval 必须 ≥ 150ms');
  }

  // 2. 用带忌口 + 加菜的第 3 关完整验证：walk-in 位移/时长、分步 reveal、操作全拦截、计时零消耗
  const k = createKitchen({ rng: makeRng(5010), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  const initTime = k.state.timeLeft;
  assert.equal(k.state.stage, 'intro');
  k.tick(0.25);
  k.tick(0.25);
  assert.equal(k.state.timeLeft, initTime, 'intro 期间绝不可消耗倒计时');

  // 跳过 intro → 进入 customer_walk_in
  k.skipIntro();
  assert.equal(k.state.stage, 'customer_walk_in');
  const c = k.state.customers[0];
  const initPatience = c.patience;
  const poseStart = getCustomerDrawPose(c, lay.customers[0], designW);
  assert.ok(poseStart.x >= designW, `walk-in 起点应在屏外 (≥${designW})，实际 ${poseStart.x}`);

  // 模拟 walk-in 过程（步长 0.05s），确认时长 ≥ 0.6s、坐标持续向站位移动、期间操作全拦截、计时零消耗
  let walkElapsed = 0;
  let lastX = poseStart.x;
  let sawMidWalk = false;
  while (k.state.stage === 'customer_walk_in' && walkElapsed < 3.0) {
    k.tick(0.05);
    walkElapsed = +(walkElapsed + 0.05).toFixed(4);
    if (k.state.stage === 'customer_walk_in') {
      const curPose = getCustomerDrawPose(c, lay.customers[0], designW);
      assert.ok(curPose.x < lastX, 'walk-in 期间顾客坐标应持续向站位移动');
      lastX = curPose.x;
      sawMidWalk = true;
      // 期间全部操作拦截
      assert.equal(k.addWater().blocked, true);
      assert.equal(k.addNoodles().blocked, true);
      assert.equal(k.addIngredient('suansun').blocked, true);
      assert.equal(k.startCook().blocked, true);
      assert.equal(k.servePot().blocked, true);
      assert.equal(k.state.timeLeft, initTime, 'walk-in 期间绝不可消耗关卡倒计时');
      assert.equal(c.patience, initPatience, 'walk-in 期间绝不可消耗顾客耐心');
    }
  }
  assert.equal(sawMidWalk, true);
  assert.ok(walkElapsed >= 0.6, `walk-in 阶段实测时长 ${walkElapsed}s 必须 ≥ 0.6s`);
  assert.equal(k.state.stage, 'order_reveal', 'walk-in 完成后必须进入 order_reveal');

  const poseEnd = getCustomerDrawPose(c, lay.customers[0], designW);
  const horizDisp = Math.abs(poseStart.x - poseEnd.x);
  assert.ok(horizDisp >= designW * 0.20, `walk-in 水平位移 ${horizDisp.toFixed(1)} 必须 ≥ 屏宽20% (${designW * 0.20})`);
  // 所有 4 个客位均满足水平位移 ≥ 屏宽 20%
  for (const slot of lay.customers) {
    const p = getCustomerDrawPose(c, slot, designW);
    assert.ok(p.displacement >= designW * 0.20, `客位 ${slot.index} 水平位移不足屏宽20%`);
  }

  // 3. 模拟 order_reveal 分步揭示（步长 0.05s），验证每步间隔 ≥ 150ms、未完成时操作全拦截、计时零消耗
  let revealGuard = 0;
  let checkedBlockedMidReveal = false;
  while (k.state.stage === 'order_reveal' && revealGuard < 100) {
    k.tick(0.05);
    revealGuard++;
    if (k.state.stage === 'order_reveal') {
      assert.equal(k.addWater().blocked, true, 'reveal 未完成时 addWater 必须拦截');
      assert.equal(k.addNoodles().blocked, true, 'reveal 未完成时 addNoodles 必须拦截');
      assert.equal(k.addIngredient('suansun').blocked, true, 'reveal 未完成时 addIngredient 必须拦截');
      assert.equal(k.servePot().blocked, true, 'reveal 未完成时 servePot 必须拦截');
      assert.equal(k.state.timeLeft, initTime, 'order_reveal 期间绝不可消耗关卡倒计时');
      assert.equal(c.patience, initPatience, 'order_reveal 期间绝不可消耗顾客耐心');
      checkedBlockedMidReveal = true;
    }
  }
  assert.equal(checkedBlockedMidReveal, true);
  assert.equal(k.state.stage, 'cookable', 'order_reveal 完成后必须进入 cookable');
  assert.ok(c.entrance.revealSteps.length >= 2, '订单 reveal 必须 ≥ 2 步');
  assert.equal(c.entrance.revealTimestamps.length, c.entrance.revealSteps.length);
  for (let i = 1; i < c.entrance.revealTimestamps.length; i++) {
    const gap = +(c.entrance.revealTimestamps[i] - c.entrance.revealTimestamps[i - 1]).toFixed(4);
    assert.ok(gap >= 0.15 - 1e-6, `第 ${i} 步与第 ${i + 1} 步 reveal 间隔 ${gap}s 必须 ≥ 0.15s (150ms)`);
  }
  // 若订单含忌口，确认 revealSteps 中带有 redCross=true 标识与最后一句报单气泡
  if (c.order.avoid.length > 0) {
    assert.ok(c.entrance.revealSteps.some((s) => s.kind === 'avoid' && s.redCross === true), '忌口 reveal 项必须带红叉标记');
  }
  assert.equal(c.entrance.revealSteps[c.entrance.revealSteps.length - 1].kind, 'callout', '最后一步必须是报单气泡');

  // 进入 cookable 后操作放行且倒计时开始正常扣减
  assert.equal(k.addWater().ok, true, '进入 cookable 后 addWater 必须放行');
  k.tick(0.2);
  assert.ok(k.state.timeLeft < initTime, '进入 cookable 后正式关倒计时应开始正常扣减');
});

test('BRIEF-v6 核心规则验收：第1关pots.length===1、固定3配菜无锁定碟、每单required正面写明、随机200单零未解锁、净赚>=min(第二口锅价,首个解锁价)', () => {
  // 1. 第 1 关：pots.length === 1；可加配菜集合 === 3 且全部已解锁、无锁定碟、无辣度
  const k = createKitchen({ rng: makeRng(6001), initialLevel: 1 });
  const pots = k.getUnlockedPots();
  assert.equal(pots.length, 1, '第 1 关开局砂锅数量 pots.length 必须 === 1');
  assert.equal(k.state.potsUnlocked, 1);
  assert.equal(k.state.pots.filter((p) => !p.unlocked).length, MAX_POTS - 1, '其余 5 位必须为空槽/购买位');

  const visibleL1 = k.getVisibleIngredients(1);
  const unlockedL1 = k.getUnlockedIngredients();
  assert.equal(visibleL1.length, 3, '第 1 关可见配菜集合必须 === 3');
  assert.equal(unlockedL1.length, 3, '第 1 关已解锁配菜集合必须 === 3');
  assert.deepEqual(visibleL1, ['suansun', 'fuzhu', 'huasheng']);
  for (const id of visibleL1) {
    const st = k.getIngredientStatus(id, 0);
    assert.equal(st.unlocked, true, `${id} 必须已解锁`);
    assert.equal(st.locked, false, `第 1 关不得有锁定碟: ${id}`);
  }

  // 2. 订单数据与正面展示文案校验：全加写「三样都要」并列出三样；少一样写「要：酸笋、花生 / 不要：腐竹」
  const allThreeSpec = formatOrderSpec(TUTORIAL_ORDER_SEQUENCE[0]);
  assert.equal(allThreeSpec.headline, '三样都要');
  assert.equal(allThreeSpec.requiredText, '要：酸笋、腐竹、花生');
  assert.equal(allThreeSpec.avoidText, '');
  assert.match(buildOrderCalloutText(TUTORIAL_ORDER_SEQUENCE[0]), /三样都要.*酸笋、腐竹、花生/);
  const allSteps = buildOrderRevealSteps(TUTORIAL_ORDER_SEQUENCE[0]);
  assert.ok(allSteps.some((s) => s.text.includes('三样都要')));
  assert.ok(allSteps.some((s) => s.text.includes('酸笋、腐竹、花生')));

  const missingOneSpec = formatOrderSpec(TUTORIAL_ORDER_SEQUENCE[1]);
  assert.equal(missingOneSpec.requiredText, '要：酸笋、花生');
  assert.equal(missingOneSpec.avoidText, '不要：腐竹');
  assert.equal(missingOneSpec.fullText, '要：酸笋、花生 / 不要：腐竹');
  assert.match(buildOrderCalloutText(TUTORIAL_ORDER_SEQUENCE[1]), /要酸笋、花生.*不要腐竹/);
  const missSteps = buildOrderRevealSteps(TUTORIAL_ORDER_SEQUENCE[1]);
  assert.ok(missSteps.some((s) => s.kind === 'required' && s.text === '要：酸笋、花生'));
  assert.ok(missSteps.some((s) => s.kind === 'avoid' && s.redCross === true && s.text === '不要：腐竹'));

  // 3. 随机 200 单抽样（覆盖全关卡、不同解锁状态）：无未解锁配料、required 非空、required.length + avoid.length >= 3
  const sampleCases = [
    { level: 1, extra: [] },
    { level: 2, extra: [] },
    { level: 2, extra: ['muer'] },
    { level: 2, extra: ['muer', 'cong', 'chili'] },
    { level: 3, extra: ['muer', 'cong', 'chili', 'qingcai', 'ludan'] },
    { level: 5, extra: LOCKED_INGREDIENTS.map((i) => i.id) },
  ];
  for (const sc of sampleCases) {
    const ks = createKitchen({ rng: makeRng(6100 + sc.level * 31 + sc.extra.length), initialLevel: sc.level, unlockedIngredients: sc.extra });
    const unlockedSet = new Set(ks.getUnlockedIngredients());
    let sawFullAll = false;
    let sawAvoid = false;
    for (let i = 0; i < 200; i++) {
      ks.state.customers = [];
      const cust = ks.spawnCustomer();
      assert.ok(cust);
      const o = cust.order;
      assert.ok(Array.isArray(o.required) && o.required.length > 0, `L${sc.level} 第${i}单 required 不得为空`);
      assert.ok(Array.isArray(o.avoid), `L${sc.level} 第${i}单 avoid 必须为数组`);
      assert.ok(o.required.length + o.avoid.length >= 3, `L${sc.level} 第${i}单 required(${o.required.length})+avoid(${o.avoid.length}) 必须 >= 3`);
      if (o.avoid.length === 0) sawFullAll = true;
      else sawAvoid = true;

      for (const id of [...o.required, ...o.avoid]) {
        assert.ok(unlockedSet.has(id), `L${sc.level} 出现未解锁配料: ${id}`);
      }
      if (o.spice > 0) {
        assert.ok(unlockedSet.has('chili'), `L${sc.level} 未解锁辣椒油却点出 ${o.spice} 勺辣`);
      }

      // 渲染文案必须源自 required，正面列出每一味要加的配料
      const sp = formatOrderSpec(o);
      for (const id of o.required) {
        assert.ok(sp.requiredText.includes(INGREDIENT_MAP[id].name), `订单正面文案缺少必加配料: ${id}`);
      }
    }
    if (sc.level >= 2) {
      assert.equal(sawFullAll, true, `L${sc.level} 200 单应包含全加单`);
      assert.equal(sawAvoid, true, `L${sc.level} 200 单应包含忌口单`);
    }
  }

  // 4. 金币经济断言：真实打完第 1 关 5 单，净赚 >= min(第二口锅价, 首个解锁价)，且同时买得起第 2 口锅 + 首个新配菜
  const kEco = createKitchen({ rng: makeRng(6200), initialLevel: 1 });
  const secondPotPrice = POT_PRICES[1];
  const firstUnlockPrice = Math.min(...LOCKED_INGREDIENTS.map((i) => i.unlockPrice));
  assert.ok(secondPotPrice > 0, '第 2 口锅必须需要金币购买');
  assert.ok(firstUnlockPrice > 0, '首个新配菜必须需要金币解锁');

  for (let i = 0; i < 5; i++) {
    for (let t = 0; t < 20 && kEco.state.customers.length === 0; t++) kEco.tick(0.1);
    const cust = kEco.state.customers[0];
    cookOrderToBoiling(kEco, 0, cust.order);
    assert.equal(kEco.servePot(0, cust.id).ok, true);
  }
  kEco.tick(0.1);
  assert.equal(kEco.state.phase, 'settlement');
  assert.equal(kEco.state.settlement.passed, true);
  const netEarned = kEco.state.settlement.net;
  assert.ok(
    netEarned >= Math.min(secondPotPrice, firstUnlockPrice),
    `第 1 关净赚 ¥${netEarned} 必须 >= min(第二口锅价 ¥${secondPotPrice}, 首个解锁价 ¥${firstUnlockPrice})`
  );
  assert.ok(
    netEarned >= secondPotPrice + firstUnlockPrice,
    `第 1 关净赚 ¥${netEarned} 应足以同时买第 2 口锅(¥${secondPotPrice})和首个解锁配菜(¥${firstUnlockPrice})`
  );

  // 结算页真实买下第 2 口锅 + 解锁首个配菜（木耳）
  const buyPotRes = kEco.buyPot();
  assert.equal(buyPotRes.ok, true);
  assert.equal(kEco.getUnlockedPots().length, 2);
  const nextIng = kEco.state.settlement.nextIngredient;
  assert.ok(nextIng);
  const unlockRes = kEco.unlockIngredient(nextIng.id);
  assert.equal(unlockRes.ok, true);
  assert.equal(kEco.isIngredientUnlocked(nextIng.id), true);
});
