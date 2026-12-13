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
} from '../kitchen.js';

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
  const k = createKitchen({ rng: makeRng(2) });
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
    const k = createKitchen({ rng: makeRng(10 + spice) });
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
  const kUnder = createKitchen({ rng: makeRng(99) });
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
      const k = createKitchen({ rng: makeRng(20 + tutorialLvl), initialLevel: tutorialLvl });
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
  const kEnd = createKitchen({ rng: makeRng(25), initialLevel: TUTORIAL_LEVELS });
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
    const k = createKitchen({ rng: makeRng(20), initialLevel: TUTORIAL_LEVELS + 1 });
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
  const k = createKitchen({ rng: makeRng(30) });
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
  const k = createKitchen({ rng: makeRng(66), initialLevel: 3 });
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
  const kLoss = createKitchen({ rng: makeRng(77), initialLevel: 3 });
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
  const k = createKitchen({ rng: makeRng(50) });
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
