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
  estimateOptimalPathSeconds,
} from '../kitchen.js';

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

function cookOrderToBoiling(k, potId, order) {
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

test('开局 2 锅、上限 6 锅、买锅扣金币且金币不足时拦截', () => {
  const k = createKitchen({ rng: makeRng(1) });
  assert.equal(k.state.potsUnlocked, INITIAL_POTS);
  assert.equal(k.state.pots.filter((p) => p.unlocked).length, 2);
  assert.equal(k.state.coins, 0);

  // 金币不足拦截
  const failBuy = k.buyPot();
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.reason, 'insufficient_coins');
  assert.equal(k.state.potsUnlocked, 2);

  // 逐口买到上限 6 锅并核对扣钱
  for (let target = 3; target <= MAX_POTS; target++) {
    const price = POT_PRICES[target - 1];
    k.state.shiftStartCoins += price;
    k.state.coins += price;
    const before = k.state.coins;
    const res = k.buyPot();
    assert.equal(res.ok, true);
    assert.equal(res.price, price);
    assert.equal(k.state.potsUnlocked, target);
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
  k.state.customers = [];
  const order = makeFixedOrder({ spice: 2, avoid: ['cong'], extras: ['zhujiao'] });
  const c = k.spawnCustomer(order);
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
  kUnder.state.customers = [];
  const order2 = makeFixedOrder({ spice: 2, avoid: ['cong'], extras: ['yazhang'] });
  const cUnder = kUnder.spawnCustomer(order2);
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
      assert.equal(k.isTutorialLevel(), true);
      k.state.customers = [];
      const order = makeFixedOrder({ spice: 2, avoid: [avoidItem], extras: ['qingcai'] });
      const c = k.spawnCustomer(order);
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
    assert.equal(k.isTutorialLevel(), false);
    k.state.shiftStartCoins = 100;
    k.state.coins = 100;
    k.state.customers = [];
    const order = makeFixedOrder({ spice: 3, avoid: [avoidItem], extras: ['qingcai'] });
    const c = k.spawnCustomer(order);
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
  assert.equal(k.addWater(0).ok, true);

  // 场景 B：非连续失误但本关损失达上限（第 3 关 maxLoss = 36）同样判经营失败
  const kLoss = createKitchen({ rng: makeRng(77), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  kLoss.state.customers = [];
  for (let i = 0; i < 3; i++) {
    // 每失误 1 次就交付 1 单打断连错计数，测试纯损失上限触发
    const oBad = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'] });
    const cBad = kLoss.spawnCustomer(oBad);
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
  kIdle.state.timeLeft = 0.05;
  kIdle.tick(0.2);
  assert.equal(kIdle.state.phase, 'settlement');
  assert.equal(kIdle.state.settlement.failed, true);
  assert.equal(kIdle.state.settlement.failReason, 'target_not_met');
  assert.equal(kIdle.startNextLevel().reason, 'level_failed_must_retry');
});

test('顾客随机出现与排队上限、耐心耗尽离店、状态复位不死锁', () => {
  const k = createKitchen({ rng: makeRng(40) });
  assert.equal(k.state.customers.length, 1);

  // 推进时间让顾客排队到上限，确认超过 MAX_QUEUE 不再来客
  for (let i = 0; i < 120; i++) k.tick(0.2);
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

  // 做成 2 单 + 加错菜丢桶 1 次
  const o1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['zhujiao'], reward: 34 });
  const o2 = makeFixedOrder({ spice: 3, avoid: ['xiangcai'], extras: ['luosirou', 'yazhang'], reward: 44 });
  const c1 = k.spawnCustomer(o1);
  const c2 = k.spawnCustomer(o2);

  k.selectCustomer(c1.id);
  cookOrderToBoiling(k, 0, o1);
  const s1 = k.servePot(0, c1.id);
  assert.equal(s1.ok, true);

  k.selectCustomer(c2.id);
  cookOrderToBoiling(k, 1, o2);
  const s2 = k.servePot(1, c2.id);
  assert.equal(s2.ok, true);

  // 加错顾客没点的加菜并丢垃圾桶
  const o3 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['qingcai'] });
  const c3 = k.spawnCustomer(o3);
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

  // 结算页买第 3 口锅（¥60）
  assert.ok(set.coins >= POT_PRICES[2], '净赚应足够买第3口锅: ' + set.coins);
  const bought = k.buyPot();
  assert.equal(bought.ok, true);
  assert.equal(k.state.potsUnlocked, 3);
  assert.equal(k.state.settlement.potsUnlocked, 3);

  // 进入下一关，状态全部复位且首单立即可接
  const next = k.startNextLevel();
  assert.equal(next.ok, true);
  assert.equal(k.state.level, 2);
  assert.equal(k.state.phase, 'playing');
  assert.equal(k.state.levelRevenue, 0);
  assert.equal(k.state.levelLoss, 0);
  assert.equal(k.state.servedCount, 0);
  assert.equal(k.state.potsUnlocked, 3);
  assert.equal(k.state.pots.every((p) => p.stage === 'empty'), true);
  assert.equal(k.state.customers.length, 1);
  assert.equal(k.addWater(0).ok, true);
  assert.equal(k.addNoodles(0).ok, true);
});

test('配料目录完整覆盖柳州螺蛳粉核心配料与加菜', () => {
  const ids = new Set(INGREDIENTS.map((i) => i.id));
  for (const required of ['suansun', 'muer', 'fuzhu', 'huasheng', 'suandoujiao', 'luosirou', 'zhujiao', 'yazhang', 'qingcai', 'ludan', 'cong', 'xiangcai', 'chili']) {
    assert.ok(ids.has(required), '缺少配料: ' + required);
  }
});

test('第 1 关可加配料数 ≤6 且无锁定碟可加，未解锁碟点击被拦截且显示价格', () => {
  const k = createKitchen({ rng: makeRng(101) });
  const unlocked = k.getUnlockedIngredients();
  assert.ok(unlocked.length <= 6 && unlocked.length >= 5, '第 1 关开局可加配料应为 5-6 样，实际: ' + unlocked.length);
  assert.deepEqual(unlocked, INITIAL_UNLOCKED_INGREDIENTS);

  // 开局可加配料全部处于已解锁态
  for (const id of unlocked) {
    const st = k.getIngredientStatus(id, 0);
    assert.equal(st.unlocked, true);
    assert.equal(st.locked, false);
    assert.equal(st.unlockPrice, 0);
  }

  // 所有未解锁碟子处于锁定态、显示解锁价格，且无论锅在何阶段点击加料均被拦截
  assert.equal(LOCKED_INGREDIENTS.length, INGREDIENTS.length - unlocked.length);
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

  // 2. 通过第 1 关真实做完 1 碗赚金币，应直接买得起最便宜配料（青菜 ¥25 ≤ 基础价 ¥28）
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
    spice: 1,
    avoid: ['cong'],
    baseRequired: ['suansun', 'muer', 'fuzhu'],
    extras: ['qingcai'],
    garnishRequired: [],
    reward: BASE_PRICE + 6,
  };
  const cVeg = kReal.spawnCustomer(vegOrder);
  kReal.selectCustomer(cVeg.id);
  cookOrderToBoiling(kReal, 0, vegOrder);
  assert.equal(kReal.state.pots[0].added.includes('qingcai'), true, '解锁后本关应立即可加料');
  assert.equal(kReal.servePot(0, cVeg.id).ok, true);

  // 通关进入下一关后永久保留解锁状态，且云存档可恢复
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

test('订单生成器 200 单随机抽样零违规（绝不点出未解锁配料，且前两关保持低难度组合）', () => {
  const scenarios = [
    { name: '第1关开局6料', level: 1, extraUnlocked: [], maxAvoid: 1, maxExtras: 0, maxSpice: 2 },
    { name: '第1关解锁青菜+香菜', level: 1, extraUnlocked: ['qingcai', 'xiangcai'], maxAvoid: 1, maxExtras: 1, maxSpice: 2 },
    { name: '第2关解锁酸豆角+螺蛳肉+卤蛋', level: 2, extraUnlocked: ['suandoujiao', 'luosirou', 'ludan'], maxAvoid: 1, maxExtras: 1, maxSpice: 2 },
    { name: '第3关部分解锁', level: 3, extraUnlocked: ['qingcai', 'zhujiao', 'xiangcai'], maxAvoid: 2, maxExtras: 2, maxSpice: 3 },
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

      // 断言所有订单引用配料均已解锁
      const referenced = [...o.baseRequired, ...o.extras, ...o.garnishRequired, ...o.avoid, 'chili'];
      for (const id of referenced) {
        if (!unlockedSet.has(id)) violations += 1;
      }

      // 断言忌口与必加不冲突
      for (const av of o.avoid) {
        assert.equal(o.baseRequired.includes(av), false);
        assert.equal(o.garnishRequired.includes(av), false);
      }

      // 断言难度曲线约束
      assert.ok(o.avoid.length <= sc.maxAvoid, `${sc.name} 忌口数超限: ${o.avoid.length} > ${sc.maxAvoid}`);
      assert.ok(o.extras.length <= sc.maxExtras, `${sc.name} 加菜数超限: ${o.extras.length} > ${sc.maxExtras}`);
      assert.ok(o.spice >= 1 && o.spice <= sc.maxSpice, `${sc.name} 辣度越界: ${o.spice} not in [1, ${sc.maxSpice}]`);
    }

    assert.equal(violations, 0, `${sc.name} 200 单随机抽样出现未解锁配料违规: ${violations}`);
  }
});

test('关卡 1→N 可用配料集合单调不减，且全解锁+全买锅经济可负担', () => {
  // 场景 A：自然逐关推进 + 逐关赚币解锁，可用配料集合单调不减
  const k = createKitchen({ rng: makeRng(404) });
  const unlockPlan = [
    ['huasheng', 'qingcai'],    // L1
    ['ludan', 'xiangcai'],      // L2
    ['suandoujiao', 'luosirou'], // L3
    ['yazhang', 'zhujiao'],     // L4
    [],                         // L5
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
    }
  }
  assert.equal(prevSet.size, INGREDIENTS.length, '推进至第 5 关时应已解锁全部 13 样配料');

  // 场景 B：经济模型可负担性断言（4 关累计保守收益覆盖 7 配料解锁 + 4 口新锅）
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

test('BRIEF-v3 第 1 关可加配料 ≤5、前 3 关每关新增可解锁项 ≤2 且价格亲民', () => {
  assert.ok(INITIAL_UNLOCKED_INGREDIENTS.length >= 4 && INITIAL_UNLOCKED_INGREDIENTS.length <= 5,
    '第 1 关开局可加配料应为 4-5 样，实际: ' + INITIAL_UNLOCKED_INGREDIENTS.length);

  for (const lvl of [1, 2, 3]) {
    const newItems = getLevelNewLockables(lvl);
    assert.ok(newItems.length >= 1 && newItems.length <= 2,
      `第 ${lvl} 关新增可解锁项应为 1-2 样，实际: ${newItems.length}`);
  }

  // 第 1 关可见配料 = 5 已解锁 + 2 可解锁 = 7 碟，不会摆一堆锁
  const k = createKitchen({ rng: makeRng(501) });
  const visibleL1 = k.getVisibleIngredients(1);
  const lockedVisibleL1 = visibleL1.filter((id) => !k.isIngredientUnlocked(id));
  assert.equal(lockedVisibleL1.length, 2, '第 1 关台面锁定碟应不超过 2 个');
  for (const id of lockedVisibleL1) {
    assert.ok(INGREDIENT_MAP[id].unlockPrice <= BASE_PRICE,
      `第 1 关解锁项 ${id} 价格 ¥${INGREDIENT_MAP[id].unlockPrice} 应 ≤ 1 单基础收入 ¥${BASE_PRICE}`);
  }
});

test('BRIEF-v3 第 1 关教学关：时限 ≥2×最优路径（最优路径 ≤ 时限×60%）、单 2-3 单、分步引导、无失败惩罚', () => {
  const cfg1 = getLevelConfig(1);
  const optimalSec = estimateOptimalPathSeconds(cfg1, INITIAL_UNLOCKED_INGREDIENTS);
  assert.ok(optimalSec <= cfg1.duration * 0.6,
    `第 1 关最优路径 ${optimalSec}s 必须 ≤ 时限×60% (${cfg1.duration * 0.6}s)`);
  assert.ok(cfg1.duration >= optimalSec * 2,
    `第 1 关时限 ${cfg1.duration}s 必须 ≥ 2×最优路径 (${optimalSec * 2}s)`);
  assert.ok(cfg1.autoOrderCap >= 2 && cfg1.autoOrderCap <= 3,
    `第 1 关教学单数应为 2-3 单，实际: ${cfg1.autoOrderCap}`);
  assert.equal(cfg1.noFailPenalty, true, '第 1 关必须无失败惩罚');

  // 1. 验证第 1 关分步引导完整走通：加汤 → 加粉 → 按序配料 → 辣油 → 开火 → 沸腾 → 出餐
  const k = createKitchen({ rng: makeRng(502), initialLevel: 1 });
  k.state.customers = [];
  const ord = {
    spice: 1,
    avoid: ['cong'],
    baseRequired: ['suansun', 'muer', 'fuzhu'],
    extras: [],
    garnishRequired: [],
    reward: BASE_PRICE,
  };
  const c = k.spawnCustomer(ord);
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

  assert.equal(k.getTutorialGuide().step, 'chili');
  assert.equal(k.getTutorialGuide().targetId, 'chili');
  assert.equal(k.addIngredient('chili').ok, true);

  assert.equal(k.getTutorialGuide().step, 'cook');
  assert.equal(k.getTutorialGuide().targetId, 'cook');
  assert.equal(k.startCook().ok, true);

  assert.equal(k.getTutorialGuide().step, 'wait_boil');
  for (let i = 0; i < 25; i++) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'boiling');

  assert.equal(k.getTutorialGuide().step, 'serve');
  assert.equal(k.getTutorialGuide().targetId, 'bowl');
  assert.equal(k.servePot().ok, true);

  // 2. 验证第 1 关无失败惩罚：即使 0 出餐时间耗尽或多次失误也不会判经营失败
  const kNoFail = createKitchen({ rng: makeRng(503), initialLevel: 1 });
  kNoFail.state.timeLeft = 0.05;
  kNoFail.tick(0.2);
  assert.equal(kNoFail.state.phase, 'settlement');
  assert.equal(kNoFail.state.settlement.failed, false, '第 1 关教学关时间到 0 单也不应判失败惩罚');
  assert.equal(kNoFail.state.settlement.passed, true);
});

test('BRIEF-v3 点料自动派锅：连点汤水派两锅、米粉落唯一待粉锅、无匹配拦截、先点锅兜底与忌口校验', () => {
  const k = createKitchen({ rng: makeRng(601), unlockedIngredients: ALL_INGREDIENT_IDS });
  k.state.customers = [];
  const o1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['qingcai'] });
  const o2 = makeFixedOrder({ spice: 2, avoid: ['xiangcai'], extras: ['ludan'] });
  k.spawnCustomer(o1);
  k.spawnCustomer(o2);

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

  // 4. 保留「先点锅再点料」作为精确操作兜底
  const kPin = createKitchen({ rng: makeRng(602), unlockedIngredients: ALL_INGREDIENT_IDS });
  assert.equal(kPin.selectPot(1).ok, true);
  const pinnedWater = kPin.addWater();
  assert.equal(pinnedWater.ok, true);
  assert.equal(pinnedWater.potId, 1, '先点 1 号锅再点加汤水时，应优先落入 1 号锅');

  // 5. 自动派锅严格遵守正式关忌口校验（第 3 关点唯一锅的忌口仍判做错）
  const kFormal = createKitchen({ rng: makeRng(603), initialLevel: 3, unlockedIngredients: ALL_INGREDIENT_IDS });
  kFormal.state.customers = [];
  const oAvoid = makeFixedOrder({ spice: 1, avoid: ['suansun'], extras: ['qingcai'] });
  kFormal.spawnCustomer(oAvoid);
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
  k.state.potsUnlocked = MAX_POTS;
  k.state.shiftStartPotsUnlocked = MAX_POTS;
  for (let i = 0; i < MAX_POTS; i++) k.state.pots[i].unlocked = true;

  let mismatches = 0;
  let handled = 0;

  for (let trial = 0; trial < 500; trial++) {
    while (k.state.customers.length < 3) {
      if (!k.spawnCustomer()) break;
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
