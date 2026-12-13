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
  BURNT_RESET_DELAY,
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
  // 推进时间至沸腾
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

test('忌口配料：「不要 X」时 X 处于警示禁用态，误加判该单失败且只能进垃圾桶扣损失', () => {
  for (const avoidItem of ['cong', 'xiangcai', 'suansun', 'huasheng', 'muer']) {
    const k = createKitchen({ rng: makeRng(20) });
    k.state.customers = [];
    const order = makeFixedOrder({ spice: 1, avoid: [avoidItem], extras: ['qingcai'] });
    const c = k.spawnCustomer(order);
    k.selectCustomer(c.id);

    // 确认配料按钮状态处于禁用/警示态
    const status = k.getIngredientStatus(avoidItem, 0);
    assert.equal(status.avoided, true, avoidItem + ' 应标记为忌口 avoided');

    k.addWater(0);
    k.addNoodles(0);
    const bad = k.addIngredient(avoidItem, 0);
    assert.equal(bad.ok, false);
    assert.equal(bad.spoiled, true);
    assert.equal(bad.reason, 'avoided');
    assert.equal(k.state.pots[0].stage, 'spoiled');

    // 错误餐不可强行交付给顾客，也不能开煮
    assert.equal(k.startCook(0).reason, 'spoiled_must_trash');
    assert.equal(k.servePot(0, c.id).reason, 'spoiled_must_trash');

    // 只能丢垃圾桶，并计入损失
    const trashed = k.trashPot(0);
    assert.equal(trashed.ok, true);
    assert.equal(trashed.loss, TRASH_LOSS);
    assert.equal(k.state.levelLoss, TRASH_LOSS);
    assert.equal(k.state.trashCount, 1);
    assert.equal(k.state.pots[0].stage, 'empty');
    assert.ok(k.state.coins >= 0, '金币不得为负');
  }
});

test('沸腾窗口：窗口内交付成功+金币；超窗糊锅失败，锅自动复位不死锁', () => {
  const k = createKitchen({ rng: makeRng(30) });
  k.state.customers = [];
  const order1 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['ludan'] });
  const c1 = k.spawnCustomer(order1);
  k.selectCustomer(c1.id);

  // 窗口内交付成功
  cookOrderToBoiling(k, 0, order1);
  const res = k.servePot(0, c1.id);
  assert.equal(res.ok, true);
  assert.ok(res.earned >= 28);
  assert.equal(k.state.pots[0].stage, 'empty');
  const coinsAfterServe = k.state.coins;

  // 超窗糊锅失败 + 自动复位
  const order2 = makeFixedOrder({ spice: 2, avoid: ['xiangcai'], extras: ['zhujiao'] });
  const c2 = k.spawnCustomer(order2);
  k.selectCustomer(c2.id);
  cookOrderToBoiling(k, 0, order2);
  const boilWin = k.state.pots[0].boilWindow;
  for (let t = 0; t < boilWin + 0.3; t += 0.2) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'burnt');
  assert.equal(k.state.burntCount, 1);
  assert.equal(k.state.levelLoss, BURN_LOSS);
  assert.equal(k.state.coins, Math.max(0, coinsAfterServe - BURN_LOSS));

  // 糊锅不能交付给顾客
  assert.equal(k.servePot(0, c2.id).reason, 'burnt');

  // 经过短暂复位时间后锅自动恢复 empty 可用
  for (let t = 0; t < BURNT_RESET_DELAY + 0.3; t += 0.2) k.tick(0.2);
  assert.equal(k.state.pots[0].stage, 'empty');
  assert.equal(k.addWater(0).ok, true);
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
});

test('关卡结算对账（收入-损失=净赚，与逐单累加一致）、结算买锅与进下一关不死锁', () => {
  const k = createKitchen({ rng: makeRng(50) });
  k.state.customers = [];

  // 做成 2 单 + 丢错餐 1 次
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

  // 故意加错忌口并丢垃圾桶
  const o3 = makeFixedOrder({ spice: 1, avoid: ['cong'], extras: ['qingcai'] });
  const c3 = k.spawnCustomer(o3);
  k.selectCustomer(c3.id);
  k.addWater(0);
  k.addNoodles(0);
  assert.equal(k.addIngredient('cong', 0).spoiled, true);
  assert.equal(k.trashPot(0).loss, TRASH_LOSS);

  // 推进至营业时间结束触发结算
  k.state.timeLeft = 0.1;
  k.tick(0.2);
  assert.equal(k.state.phase, 'settlement');
  const set = k.state.settlement;
  assert.ok(set);

  // 逐单累加对账断言
  const ledgerRevenue = k.state.ledger.filter((e) => e.type === 'serve').reduce((sum, e) => sum + e.amount, 0);
  const ledgerLoss = k.state.ledger.filter((e) => e.type === 'trash' || e.type === 'burn').reduce((sum, e) => sum + Math.abs(e.amount), 0);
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
