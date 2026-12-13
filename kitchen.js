// 《螺蛳粉小店》核心玩法引擎（纯规则、无 DOM/Canvas 依赖，支持注入 rng 做确定性单测）。

export const INITIAL_POTS = 1;
export const MAX_POTS = 6;
export const MAX_QUEUE = 3;
export const POT_PRICES = [0, 45, 75, 115, 165, 220];
export const BASE_PRICE = 28;
export const EXTRA_BONUS = 6;
export const SPEED_BONUS = 4;
export const TRASH_LOSS = 12;
export const BURN_LOSS = 12;
export const LEAVE_LOSS = 10;
export const BURNT_RESET_DELAY = 1.2;
export const MAX_CONSECUTIVE_FAILS = 3;
export const TUTORIAL_LEVELS = 2;
export const TUTORIAL_END_NOTICE = '教学关结束：我看不到提示了！后面没有提示了，靠你自己看订单';
export const TUTORIAL_TIMER_INTRO_KEY = 'tutorial_timer_intro';
export const TUTORIAL_TIMER_INTRO_TEXT = '从现在开始有倒计时了！要在限定时间内把这碗做完';
export const TUTORIAL_STARTER_INGREDIENT = 'suansun';
export const TUTORIAL_UNLOCK_SEQUENCE = ['muer', 'cong', 'chili', 'qingcai', 'ludan'];

// BRIEF-v5 先演再玩状态机：intro → customer_walk_in → order_reveal → cookable
export const STAGES = ['intro', 'customer_walk_in', 'order_reveal', 'cookable'];
export const STAGE_TRANSITIONS = {
  intro: ['customer_walk_in'],
  customer_walk_in: ['order_reveal'],
  order_reveal: ['cookable'],
  cookable: ['customer_walk_in'],
};

// 开场介绍（首次进详情页只播一次，大字高对比气泡，可跳过或逐条下一步）
export const INTRO_STEPS = [
  {
    id: 'identity',
    badge: '欢迎开张 · 柳州螺蛳粉小店',
    lines: ['你是这家螺蛳粉店的主厨！', '1 口砂锅 + 3 样基础配菜开张'],
    visual: 'storefront',
    cta: '下一步',
  },
  {
    id: 'flow',
    badge: '玩法要点 1 / 3',
    lines: ['加汤水 → 加米粉 → 按单加料', '开火猛煮，沸腾前出餐！'],
    visual: 'flow',
    cta: '下一步',
  },
  {
    id: 'order_rules',
    badge: '玩法要点 2 / 3',
    lines: ['订单正面写清「要哪些」和「不要」', '三样都要或少一样，一眼看明！'],
    visual: 'rules',
    cta: '下一步',
  },
  {
    id: 'trash_and_pace',
    badge: '玩法要点 3 / 3',
    lines: ['赚了金币买新锅、解锁新配菜', '前两单不计时，放心慢慢练！'],
    visual: 'trash',
    cta: '开始营业',
  },
];

// 客人入店与分步报单演出时长参数（第1关完整演出；后续关卡/第2位起适度缩短，绝不跳过）
export const PRESENTATION_CONFIG = {
  level1First: {
    walkDuration: 1.10,
    greetDelay: 0.18,
    revealStepInterval: 0.24,
    calloutHold: 0.45,
  },
  level1Next: {
    walkDuration: 0.95,
    greetDelay: 0.15,
    revealStepInterval: 0.22,
    calloutHold: 0.40,
  },
  laterLevelFirst: {
    walkDuration: 0.85,
    greetDelay: 0.12,
    revealStepInterval: 0.18,
    calloutHold: 0.30,
  },
  laterLevelNext: {
    walkDuration: 0.65,
    greetDelay: 0.08,
    revealStepInterval: 0.16,
    calloutHold: 0.22,
  },
};

export function getCustomerEntranceTiming(level, seqInLevel = 1) {
  if (level === 1) {
    return seqInLevel <= 1 ? PRESENTATION_CONFIG.level1First : PRESENTATION_CONFIG.level1Next;
  }
  return seqInLevel <= 1 ? PRESENTATION_CONFIG.laterLevelFirst : PRESENTATION_CONFIG.laterLevelNext;
}

export function normalizeOrder(order) {
  if (!order) return order;
  const baseRequired = Array.isArray(order.baseRequired) ? [...order.baseRequired] : [];
  const extras = Array.isArray(order.extras) ? [...order.extras] : [];
  const garnishRequired = Array.isArray(order.garnishRequired) ? [...order.garnishRequired] : [];
  const avoid = Array.isArray(order.avoid) ? [...order.avoid] : [];
  const required = Array.isArray(order.required) && order.required.length > 0
    ? [...order.required]
    : Array.from(new Set([...baseRequired, ...extras, ...garnishRequired]));
  return {
    ...order,
    baseRequired,
    extras,
    garnishRequired,
    avoid,
    required,
    spice: order.spice ?? 0,
  };
}

// 依据订单的 required + avoid 正面生成「要哪些 / 不要哪些」文案（全关卡全配料通用）
export function formatOrderSpec(rawOrder) {
  const order = normalizeOrder(rawOrder);
  if (!order) {
    return {
      required: [],
      requiredNames: [],
      avoid: [],
      avoidNames: [],
      isAll: true,
      isThreeAll: false,
      headline: '招牌螺蛳粉',
      requiredText: '要：酸笋、腐竹、花生',
      avoidText: '',
      fullText: '三样都要（酸笋、腐竹、花生）',
      spiceText: '',
    };
  }
  const required = order.required || [];
  const requiredNames = required.map((id) => INGREDIENT_MAP[id]?.name || id);
  const avoid = order.avoid || [];
  const avoidNames = avoid.map((id) => INGREDIENT_MAP[id]?.name || id);
  const isAll = avoid.length === 0;
  const isThreeAll = isAll && required.length === 3 && (order.extras || []).length === 0;
  const headline = isThreeAll
    ? '三样都要'
    : isAll
      ? '全部都要'
      : ('要：' + requiredNames.join('、'));
  const requiredText = '要：' + requiredNames.join('、');
  const avoidText = avoidNames.length > 0 ? ('不要：' + avoidNames.join('、')) : '';
  const fullText = isThreeAll
    ? ('三样都要（' + requiredNames.join('、') + '）')
    : isAll
      ? ('全部都要（' + requiredNames.join('、') + '）')
      : (requiredText + ' / ' + avoidText);
  const spiceText = order.spice > 0 ? (SPICE_SHORT[order.spice] || (order.spice + '勺辣')) : '';
  return {
    required,
    requiredNames,
    avoid,
    avoidNames,
    isAll,
    isThreeAll,
    headline,
    requiredText,
    avoidText,
    fullText,
    spiceText,
  };
}

export function buildOrderCalloutText(rawOrder) {
  const order = normalizeOrder(rawOrder);
  if (!order) return '老板，来碗招牌螺蛳粉！';
  const spec = formatOrderSpec(order);
  const spiceWords = { 0: '不加辣', 1: '微辣', 2: '中辣', 3: '重辣' };
  const parts = [];
  if (order.spice > 0) {
    parts.push('老板，来碗' + (spiceWords[order.spice] || (order.spice + '勺辣')) + '螺蛳粉');
  } else {
    parts.push('老板，来碗螺蛳粉');
  }
  if (spec.isThreeAll) {
    parts.push('三样都要（' + spec.requiredNames.join('、') + '）');
  } else if (spec.isAll) {
    parts.push('全部都要（' + spec.requiredNames.join('、') + '）');
  } else {
    parts.push('要' + spec.requiredNames.join('、'));
    parts.push('不要' + spec.avoidNames.join('、'));
  }
  return parts.join('，') + '！';
}

// 订单分步 reveal 列表：正面先出「要哪些（三样都要 / 要：X、Y）」→ 忌口（红叉）→ 辣度（若已解锁）→ 最后报单口语气泡（任意订单 ≥ 2 步）
export function buildOrderRevealSteps(rawOrder) {
  const order = normalizeOrder(rawOrder);
  if (!order) {
    return [
      { kind: 'main', text: '三样都要', redCross: false },
      { kind: 'callout', text: '老板，来碗螺蛳粉！', redCross: false },
    ];
  }
  const spec = formatOrderSpec(order);
  const steps = [];

  // 第 1 步：正面列出「要加什么」
  if (spec.isAll) {
    steps.push({
      kind: 'main',
      text: spec.isThreeAll ? '三样都要' : '全部都要',
      requiredIds: [...spec.required],
      redCross: false,
    });
    steps.push({
      kind: 'required',
      text: spec.requiredText,
      requiredIds: [...spec.required],
      redCross: false,
    });
  } else {
    steps.push({
      kind: 'required',
      text: spec.requiredText,
      requiredIds: [...spec.required],
      redCross: false,
    });
    for (const avoidId of spec.avoid) {
      const name = INGREDIENT_MAP[avoidId]?.name || avoidId;
      steps.push({
        kind: 'avoid',
        itemId: avoidId,
        text: '不要：' + name,
        redCross: true,
      });
    }
  }

  // 若本单带辣度（后续关卡解锁辣椒油后）
  if (order.spice > 0) {
    steps.push({
      kind: 'spice',
      text: spec.spiceText,
      spice: order.spice,
      redCross: false,
    });
  }

  // 最后一句：顾客报单口语气泡
  steps.push({
    kind: 'callout',
    text: buildOrderCalloutText(order),
    redCross: false,
  });

  return steps;
}

// 第 1 关串行教学 5 单渐进序列：只用固定 3 样基础配菜（酸笋/腐竹/花生）、不加辣、无其它料，
// 依次演练「三样都要」→「少一样（不要腐竹）」→「第3单引入倒计时+不要酸笋」→「不要花生」→「三样都要冲刺」
export const TUTORIAL_ORDER_SEQUENCE = [
  {
    orderNumber: 1,
    lessonKey: 'all_three_basic',
    lessonIntro: '第1单：三样都要（酸笋、腐竹、花生），加汤→加粉→三样全加→开火→出餐，不计时慢慢来',
    required: ['suansun', 'fuzhu', 'huasheng'],
    baseRequired: ['suansun', 'fuzhu', 'huasheng'],
    garnishRequired: [],
    extras: [],
    avoid: [],
    spice: 0,
    reward: BASE_PRICE,
    timerEnabled: false,
  },
  {
    orderNumber: 2,
    lessonKey: 'avoid_fuzhu',
    lessonIntro: '第2单：要：酸笋、花生 / 不要：腐竹（腐竹已红叉禁加），仍不计时',
    required: ['suansun', 'huasheng'],
    baseRequired: ['suansun', 'huasheng'],
    garnishRequired: [],
    extras: [],
    avoid: ['fuzhu'],
    spice: 0,
    reward: BASE_PRICE,
    timerEnabled: false,
  },
  {
    orderNumber: 3,
    lessonKey: 'avoid_suansun_timer',
    lessonIntro: '第3单：要：腐竹、花生 / 不要：酸笋，且从现在开始有倒计时了！',
    required: ['fuzhu', 'huasheng'],
    baseRequired: ['fuzhu', 'huasheng'],
    garnishRequired: [],
    extras: [],
    avoid: ['suansun'],
    spice: 0,
    reward: BASE_PRICE,
    timerEnabled: true,
    timerIntroKey: TUTORIAL_TIMER_INTRO_KEY,
  },
  {
    orderNumber: 4,
    lessonKey: 'avoid_huasheng',
    lessonIntro: '第4单：要：酸笋、腐竹 / 不要：花生（注意倒计时）',
    required: ['suansun', 'fuzhu'],
    baseRequired: ['suansun', 'fuzhu'],
    garnishRequired: [],
    extras: [],
    avoid: ['huasheng'],
    spice: 0,
    reward: BASE_PRICE,
    timerEnabled: true,
  },
  {
    orderNumber: 5,
    lessonKey: 'all_three_timed',
    lessonIntro: '第5单：三样都要（酸笋、腐竹、花生）收官！打完即可买第2口锅或解锁新配菜',
    required: ['suansun', 'fuzhu', 'huasheng'],
    baseRequired: ['suansun', 'fuzhu', 'huasheng'],
    garnishRequired: [],
    extras: [],
    avoid: [],
    spice: 0,
    reward: BASE_PRICE,
    timerEnabled: true,
  },
];

export const SPICE_LABELS = {
  1: '微辣(1勺)',
  2: '中辣(2勺)',
  3: '重辣(3勺)',
};

export const SPICE_SHORT = {
  1: '微辣 1勺',
  2: '中辣 2勺',
  3: '重辣 3勺',
};

// 依据柳州螺蛳粉行业标准整理的配料目录（分组：base 必配 / extra 加菜 / finish 佐料与辣油）
// BRIEF-v6：开局第 1 关只固定 3 样基础配菜（酸笋 / 腐竹 / 花生，全部免费已解锁、均可忌口），不加辣度、无锁定碟；
// 其余 10 样（含木耳、葱花、辣椒油及各加菜）从第 2 关起随关卡逐步上新，用赚到的金币永久解锁
export const UNLOCK_FLAVOR_BONUS = 3;

export const INGREDIENTS = [
  // 开局固定 3 样基础配菜（第 1 关专属，全部免费已解锁且均可忌口）
  { id: 'suansun', name: '酸笋', group: 'base', unit: '1勺', avoidable: true, unlockPrice: 0, unlockLevel: 1, color: '#e5c158', accent: '#9e7419' },
  { id: 'fuzhu', name: '腐竹', group: 'base', unit: '1把', avoidable: true, unlockPrice: 0, unlockLevel: 1, color: '#f3c669', accent: '#b87a1e' },
  { id: 'huasheng', name: '花生', group: 'base', unit: '1勺', avoidable: true, unlockPrice: 0, unlockLevel: 1, color: '#d48d53', accent: '#8c4b1e' },
  // 进阶必配底料（赚了钱再解锁）
  { id: 'muer', name: '木耳', group: 'base', unit: '1勺', avoidable: true, unlockPrice: 20, unlockLevel: 2, flavorBonus: UNLOCK_FLAVOR_BONUS, color: '#3b3330', accent: '#6d5f59' },
  { id: 'suandoujiao', name: '酸豆角', group: 'base', unit: '1勺', avoidable: false, unlockPrice: 35, unlockLevel: 4, flavorBonus: UNLOCK_FLAVOR_BONUS, color: '#7ea147', accent: '#486320' },
  // 点单加菜
  { id: 'qingcai', name: '青菜', group: 'extra', unit: '1把', avoidable: false, unlockPrice: 25, unlockLevel: 3, extraBonus: 6, color: '#4ea854', accent: '#236629' },
  { id: 'ludan', name: '卤蛋', group: 'extra', unit: '1颗', avoidable: false, unlockPrice: 28, unlockLevel: 3, extraBonus: 6, color: '#b86d37', accent: '#6b3714' },
  { id: 'luosirou', name: '螺蛳肉', group: 'extra', unit: '1勺', avoidable: false, unlockPrice: 40, unlockLevel: 4, extraBonus: 8, color: '#7b5842', accent: '#462e20' },
  { id: 'yazhang', name: '鸭掌', group: 'extra', unit: '1只', avoidable: false, unlockPrice: 48, unlockLevel: 5, extraBonus: 10, color: '#d98a4e', accent: '#8e4a18' },
  { id: 'zhujiao', name: '猪脚', group: 'extra', unit: '1只', avoidable: false, unlockPrice: 55, unlockLevel: 5, extraBonus: 12, color: '#c86a3a', accent: '#7c3312' },
  // 佐料与辣油（第 2 关起解锁）
  { id: 'cong', name: '葱花', group: 'finish', unit: '1撮', avoidable: true, unlockPrice: 22, unlockLevel: 2, flavorBonus: 2, color: '#53b85b', accent: '#1e6e26' },
  { id: 'xiangcai', name: '香菜', group: 'finish', unit: '1撮', avoidable: true, unlockPrice: 30, unlockLevel: 3, flavorBonus: UNLOCK_FLAVOR_BONUS, color: '#2fa872', accent: '#125c3b' },
  { id: 'chili', name: '辣椒油', group: 'finish', unit: '1勺', avoidable: false, isChili: true, unlockPrice: 25, unlockLevel: 2, color: '#e03526', accent: '#8f1208' },
];

export const INGREDIENT_MAP = Object.fromEntries(INGREDIENTS.map((item) => [item.id, item]));
export const BASE_INGREDIENTS = INGREDIENTS.filter((i) => i.group === 'base');
export const EXTRA_INGREDIENTS = INGREDIENTS.filter((i) => i.group === 'extra');
export const FINISH_INGREDIENTS = INGREDIENTS.filter((i) => i.group === 'finish');
export const INITIAL_UNLOCKED_INGREDIENTS = INGREDIENTS.filter((i) => i.unlockPrice === 0).map((i) => i.id);
export const LOCKED_INGREDIENTS = INGREDIENTS.filter((i) => i.unlockPrice > 0);

export function getLevelNewLockables(level) {
  return LOCKED_INGREDIENTS.filter((i) => i.unlockLevel === level);
}

export const DEFAULT_LEVELS = [
  {
    level: 1,
    title: '街角初开张',
    tutorial: true,
    noFailPenalty: true,
    queueCap: 1,
    autoOrderCap: 5,
    duration: 180,
    spawnInterval: 28.0,
    patience: 75,
    cookDuration: 4.5,
    boilWindow: 10.0,
    minSpice: 0,
    maxSpice: 0,
    maxExtras: 0,
    basePool: ['suansun', 'fuzhu', 'huasheng'],
    avoidPool: ['suansun', 'fuzhu', 'huasheng'],
    maxAvoid: 1,
    maxLoss: 48,
    targetServed: 2,
    minNetCoins: 20,
  },
  {
    level: 2,
    title: '午市初开火',
    tutorial: true,
    noFailPenalty: true,
    queueCap: 1,
    duration: 160,
    spawnInterval: 26.0,
    patience: 62,
    cookDuration: 4.3,
    boilWindow: 8.5,
    minSpice: 1,
    maxSpice: 2,
    maxExtras: 1,
    basePool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'suandoujiao'],
    avoidPool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'cong', 'xiangcai'],
    maxAvoid: 1,
    maxLoss: 48,
    targetServed: 3,
    minNetCoins: 30,
  },
  {
    level: 3,
    title: '夜市爆单潮',
    tutorial: false,
    noFailPenalty: false,
    queueCap: MAX_QUEUE,
    duration: 155,
    spawnInterval: 25.0,
    patience: 54,
    cookDuration: 4.0,
    boilWindow: 7.2,
    minSpice: 1,
    maxSpice: 3,
    maxExtras: 2,
    basePool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'suandoujiao'],
    avoidPool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'cong', 'xiangcai'],
    maxAvoid: 2,
    maxLoss: 36,
    targetServed: 4,
    minNetCoins: 40,
  },
  {
    level: 4,
    title: '柳州老字号',
    tutorial: false,
    noFailPenalty: false,
    queueCap: MAX_QUEUE,
    duration: 150,
    spawnInterval: 24.0,
    patience: 49,
    cookDuration: 3.8,
    boilWindow: 6.4,
    minSpice: 1,
    maxSpice: 3,
    maxExtras: 2,
    basePool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'suandoujiao'],
    avoidPool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'cong', 'xiangcai'],
    maxAvoid: 2,
    maxLoss: 36,
    targetServed: 5,
    minNetCoins: 50,
  },
  {
    level: 5,
    title: '柳州金牌店',
    tutorial: false,
    noFailPenalty: false,
    queueCap: MAX_QUEUE,
    duration: 145,
    spawnInterval: 23.0,
    patience: 45,
    cookDuration: 3.5,
    boilWindow: 5.8,
    minSpice: 1,
    maxSpice: 3,
    maxExtras: 2,
    basePool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'suandoujiao'],
    avoidPool: ['suansun', 'fuzhu', 'huasheng', 'muer', 'cong', 'xiangcai'],
    maxAvoid: 2,
    maxLoss: 36,
    targetServed: 5,
    minNetCoins: 65,
  },
];

// 单份最优制作耗时估算（秒）：单次点击 0.65s + 订单读单/切换缓冲 1.5s + 煮制时长 cookDuration
export function estimateSingleOrderSeconds(cfg, unlockedIds = INITIAL_UNLOCKED_INGREDIENTS) {
  const unlockedSet = new Set(unlockedIds);
  const baseCount = (cfg.basePool || []).filter((id) => unlockedSet.has(id)).length;
  const garnishCount = ['cong', 'xiangcai'].filter((id) => unlockedSet.has(id)).length;
  const extraAvailable = EXTRA_INGREDIENTS.filter((i) => unlockedSet.has(i.id)).length;
  const avgAvoid = cfg.maxAvoid > 0 ? Math.min(cfg.maxAvoid, 1) : 0;
  const avgExtras = extraAvailable > 0 ? Math.min(cfg.maxExtras || 0, extraAvailable) : 0;
  const avgSpice = unlockedSet.has('chili') && (cfg.maxSpice ?? 0) > 0
    ? (((cfg.minSpice ?? 1) + (cfg.maxSpice ?? 2)) / 2)
    : 0;
  const tapsPerOrder =
    1 + // water
    1 + // noodles
    Math.max(1, baseCount + garnishCount - avgAvoid) +
    avgExtras +
    avgSpice +
    1 + // cook
    1; // serve
  return +(tapsPerOrder * 0.65 + (cfg.cookDuration || 4.0) + 1.5).toFixed(2);
}

// 按单锅串行完成本关目标单数的最优路径总耗时（秒）
export function estimateOptimalPathSeconds(cfg, unlockedIds = INITIAL_UNLOCKED_INGREDIENTS) {
  const perOrderSeconds = estimateSingleOrderSeconds(cfg, unlockedIds);
  const orderCount = cfg.targetServed || 2;
  return +(perOrderSeconds * orderCount).toFixed(1);
}

const PATRON_NAMES = ['阿明', '阿珍', '阿强', '小红', '阿婆', '小宇', '芳姐', '大勇'];
const PATRON_COLORS = ['#f08c54', '#e0667b', '#5b9bd5', '#76b569', '#a67cc7', '#e5a93c'];

export function isTutorialLevelNumber(level) {
  return level <= TUTORIAL_LEVELS;
}

function createPot(index, unlocked) {
  return {
    id: index,
    unlocked,
    stage: 'empty', // empty | broth | seasoning | cooking | boiling | burnt | spoiled
    subStep: 'base', // base | extra | finish
    targetCustomerId: null,
    order: null,
    added: [],
    counts: {},
    chiliSpoons: 0,
    cookTimer: 0,
    cookDuration: 4.2,
    boilTimer: 0,
    boilWindow: 6.0,
    burntResetTimer: 0,
    spoilReason: null,
    spoiledItem: null,
    flashTimer: 0,
    lastAddedId: null,
  };
}

function resetPot(pot) {
  pot.stage = 'empty';
  pot.subStep = 'base';
  pot.targetCustomerId = null;
  pot.order = null;
  pot.added = [];
  pot.counts = {};
  pot.chiliSpoons = 0;
  pot.cookTimer = 0;
  pot.boilTimer = 0;
  pot.burntResetTimer = 0;
  pot.spoilReason = null;
  pot.spoiledItem = null;
  pot.lastAddedId = null;
}

export function matchesOrder(pot, order) {
  if (!pot || !order) return false;
  if (pot.stage === 'spoiled' || pot.stage === 'burnt') return false;
  for (const avoidId of order.avoid) {
    if (pot.added.includes(avoidId)) return false;
  }
  if (pot.chiliSpoons !== order.spice) return false;
  for (const req of order.baseRequired) {
    if (!pot.added.includes(req)) return false;
  }
  for (const req of order.extras) {
    if (!pot.added.includes(req)) return false;
  }
  for (const req of order.garnishRequired) {
    if (!pot.added.includes(req)) return false;
  }
  for (const id of pot.added) {
    const info = INGREDIENT_MAP[id];
    if (info && info.group === 'extra' && !order.extras.includes(id)) return false;
  }
  return true;
}

export function getLevelConfig(level, customLevels) {
  const list = Array.isArray(customLevels) && customLevels.length ? customLevels : DEFAULT_LEVELS;
  if (level <= list.length) {
    const base = list[Math.max(0, level - 1)];
    return {
      minSpice: 1,
      maxSpice: isTutorialLevelNumber(level) ? 2 : 3,
      maxLoss: isTutorialLevelNumber(level) ? 48 : 36,
      targetServed: Math.min(4, 1 + level),
      minNetCoins: 10 + level * 10,
      noFailPenalty: isTutorialLevelNumber(level),
      queueCap: isTutorialLevelNumber(level) ? 1 : MAX_QUEUE,
      ...base,
      tutorial: typeof base.tutorial === 'boolean' ? base.tutorial : isTutorialLevelNumber(level),
    };
  }
  const last = list[list.length - 1];
  const extraLvl = level - list.length;
  return {
    ...last,
    level,
    tutorial: false,
    noFailPenalty: false,
    queueCap: MAX_QUEUE,
    title: '柳州金牌店·第' + level + '关',
    minSpice: last.minSpice ?? 1,
    maxSpice: last.maxSpice ?? 3,
    duration: Math.max(138, last.duration - extraLvl * 2),
    spawnInterval: Math.max(22.5, +(last.spawnInterval - extraLvl * 0.2).toFixed(2)),
    patience: Math.max(43, last.patience - extraLvl),
    cookDuration: Math.max(3.2, +(last.cookDuration - extraLvl * 0.1).toFixed(2)),
    boilWindow: Math.max(5.0, +(last.boilWindow - extraLvl * 0.2).toFixed(2)),
    maxLoss: last.maxLoss ?? 36,
    targetServed: last.targetServed ?? 5,
    minNetCoins: (last.minNetCoins ?? 65) + extraLvl * 10,
  };
}

export function createKitchen(options = {}) {
  const rng = typeof options.rng === 'function' ? options.rng : Math.random;
  let levels = options.levels || DEFAULT_LEVELS;
  const extraInitUnlocked = Array.isArray(options.unlockedIngredients)
    ? options.unlockedIngredients.filter((id) => Boolean(INGREDIENT_MAP[id]))
    : [];
  const initialUnlocked = Array.from(
    new Set([
      ...INITIAL_UNLOCKED_INGREDIENTS,
      ...extraInitUnlocked,
    ])
  );

  const state = {
    phase: 'playing', // playing | settlement
    stage: options.introSeen ? 'customer_walk_in' : 'intro', // intro | customer_walk_in | order_reveal | cookable
    introSeen: Boolean(options.introSeen),
    introStep: 0,
    introPlayCount: 0,
    stageHistory: [],
    levelCustomerSeq: 0,
    activeEntranceCustomerId: null,
    level: 1,
    levelTitle: '',
    isTutorial: true,
    noFailPenalty: true,
    queueCap: 1,
    autoOrderCap: 5,
    autoSpawnedCount: 0,
    maxLoss: 48,
    targetServed: 2,
    minNetCoins: 20,
    coins: 0,
    shiftStartCoins: 0,
    shiftStartPotsUnlocked: INITIAL_POTS,
    shiftSpentOnPots: 0,
    unlockedIngredients: [...initialUnlocked],
    shiftStartUnlockedIngredients: [...initialUnlocked],
    shiftSpentOnIngredients: 0,
    tutorialActiveIngredients: [...initialUnlocked],
    tutorialUnlockedHistory: [],
    lastTutorialUnlock: null,
    tutorialOrderNumber: 1,
    timerVisible: false,
    timerIntroKey: null,
    timerIntroText: '',
    timerIntroShownCount: 0,
    timerIntroBannerTimer: 0,
    firstTimedOrderLimit: null,
    timeoutEvents: [],
    bestRevenue: 0,
    potsUnlocked: INITIAL_POTS,
    pots: Array.from({ length: MAX_POTS }, (_, i) => createPot(i, i < INITIAL_POTS)),
    selectedPotId: 0,
    explicitPotSelected: false,
    customers: [],
    selectedCustomerId: null,
    nextCustomerId: 1,
    timeLeft: 180,
    duration: 180,
    spawnTimer: 0,
    levelRevenue: 0,
    levelLoss: 0,
    servedCount: 0,
    trashCount: 0,
    burntCount: 0,
    angryLeaves: 0,
    failedCount: 0,
    consecutiveFails: 0,
    ledger: [], // 逐单明细：{ type: 'serve'|'trash'|'burn'|'leave', amount, customerId, potId }
    settlement: null,
    notice: '选中1号锅，按顺序：加汤水 → 加米粉 → 配料 → 开火煮',
    noticeTone: 'info', // info | good | warn | bad
    noticeTimer: 0,
    blockedIngredientId: null,
    blockedFlashTimer: 0,
    transitionBanner: '',
    transitionBannerTimer: 0,
    popups: [], // { text, color, potId, t }
  };

  function setNotice(text, tone = 'info', duration = 2.6) {
    state.notice = text;
    state.noticeTone = tone;
    state.noticeTimer = duration;
  }

  function pushPopup(text, color, potId = state.selectedPotId) {
    if (state.popups.length >= 16) state.popups.shift();
    state.popups.push({ text, color, potId, t: 0 });
  }

  function recomputeCoins() {
    state.coins = Math.max(
      0,
      state.shiftStartCoins +
        state.levelRevenue -
        state.levelLoss -
        state.shiftSpentOnPots -
        state.shiftSpentOnIngredients
    );
  }

  function isIngredientUnlocked(ingredientId) {
    return state.unlockedIngredients.includes(ingredientId);
  }

  function getUnlockedIngredients() {
    return [...state.unlockedIngredients];
  }

  function getAvailableIngredients() {
    return INGREDIENTS.filter((i) => state.unlockedIngredients.includes(i.id)).map((i) => i.id);
  }

  function getUnlockedPots() {
    return state.pots.filter((p) => p.unlocked);
  }

  function getNextShopIngredient() {
    const locked = LOCKED_INGREDIENTS
      .filter((i) => !state.unlockedIngredients.includes(i.id))
      .sort((a, b) => (a.unlockLevel - b.unlockLevel) || (a.unlockPrice - b.unlockPrice));
    const item = locked[0] || null;
    return item ? { id: item.id, name: item.name, unlockPrice: item.unlockPrice, unlockLevel: item.unlockLevel } : null;
  }

  function getVisibleIngredients(level = state.level) {
    // 第 1 关只展示固定 3 样基础配菜（无锁定碟）；第 2 关起展示已解锁配菜 + unlockLevel <= level 的待解锁配菜
    return INGREDIENTS.filter(
      (i) => state.unlockedIngredients.includes(i.id) || (i.unlockLevel || 1) <= level
    ).map((i) => i.id);
  }

  function getTutorialUnlockedIngredients() {
    return [...state.unlockedIngredients];
  }

  function createTutorialOrder(orderIndex) {
    const idx = Math.max(0, Math.min(TUTORIAL_ORDER_SEQUENCE.length - 1, orderIndex));
    const tpl = TUTORIAL_ORDER_SEQUENCE[idx];
    return normalizeOrder({
      orderNumber: tpl.orderNumber,
      lessonKey: tpl.lessonKey,
      lessonIntro: tpl.lessonIntro,
      timerEnabled: tpl.timerEnabled,
      timerIntroKey: tpl.timerIntroKey || null,
      spice: tpl.spice,
      avoid: [...tpl.avoid],
      required: [...tpl.required],
      baseRequired: [...tpl.baseRequired],
      extras: [...tpl.extras],
      garnishRequired: [...tpl.garnishRequired],
      reward: tpl.reward,
    });
  }

  function unlockNextTutorialIngredient(order = null) {
    const preferred = order?.unlocksOnComplete || TUTORIAL_UNLOCK_SEQUENCE[state.tutorialUnlockedHistory.length];
    let targetId = preferred && !state.tutorialActiveIngredients.includes(preferred) ? preferred : null;
    if (!targetId) {
      targetId = TUTORIAL_UNLOCK_SEQUENCE.find((id) => !state.tutorialActiveIngredients.includes(id))
        || INGREDIENTS.map((i) => i.id).find((id) => !state.tutorialActiveIngredients.includes(id))
        || null;
    }
    if (!targetId) return null;
    state.tutorialActiveIngredients.push(targetId);
    state.tutorialUnlockedHistory.push(targetId);
    if (!state.unlockedIngredients.includes(targetId)) {
      state.unlockedIngredients.push(targetId);
    }
    const item = INGREDIENT_MAP[targetId];
    state.lastTutorialUnlock = item ? { id: item.id, name: item.name } : null;
    return state.lastTutorialUnlock;
  }

  function currentConfig() {
    return getLevelConfig(state.level, levels);
  }

  function isTutorialLevel() {
    return Boolean(state.isTutorial);
  }

  function nextPotPrice() {
    if (state.potsUnlocked >= MAX_POTS) return null;
    return POT_PRICES[state.potsUnlocked];
  }

  function createOrder(cfg) {
    const unlockedSet = new Set(state.unlockedIngredients);
    const hasChili = unlockedSet.has('chili') && (cfg.maxSpice ?? 0) > 0;
    let spice = 0;
    if (hasChili) {
      const minSpice = Math.max(1, cfg.minSpice ?? 1);
      const maxSpice = Math.min(3, Math.max(minSpice, cfg.maxSpice ?? 3));
      const spiceRange = maxSpice - minSpice + 1;
      spice = minSpice + (Math.floor(rng() * spiceRange) % spiceRange);
    }

    const eligibleBase = (cfg.basePool || []).filter((id) => unlockedSet.has(id));
    const eligibleGarnish = ['cong', 'xiangcai'].filter((id) => unlockedSet.has(id));
    const eligibleAvoid = (cfg.avoidPool || []).filter((id) => unlockedSet.has(id));
    const totalNonExtra = eligibleBase.length + eligibleGarnish.length;
    const maxSafeAvoid = Math.max(0, Math.min(cfg.maxAvoid ?? 0, eligibleAvoid.length, totalNonExtra - 1));

    let avoidCount = 0;
    if (maxSafeAvoid > 0) {
      const roll = rng();
      if (roll < 0.30) {
        avoidCount = 0; // 约 30% 全加单（正面列清全部要加的配料）
      } else if (maxSafeAvoid >= 2 && roll >= 0.72) {
        avoidCount = 2;
      } else {
        avoidCount = 1;
      }
    }
    const avoid = [];
    const pool = [...eligibleAvoid];
    for (let i = 0; i < avoidCount && pool.length; i++) {
      const idx = Math.floor(rng() * pool.length) % pool.length;
      avoid.push(pool.splice(idx, 1)[0]);
    }

    const baseRequired = eligibleBase.filter((id) => !avoid.includes(id));
    const garnishRequired = eligibleGarnish.filter((id) => !avoid.includes(id));

    const eligibleExtras = EXTRA_INGREDIENTS.map((i) => i.id).filter((id) => unlockedSet.has(id));
    const extraCount =
      eligibleExtras.length === 0 || (cfg.maxExtras ?? 0) <= 0
        ? 0
        : cfg.maxExtras >= 2 && eligibleExtras.length >= 2 && rng() < 0.45
          ? 2
          : 1;
    const extraPool = [...eligibleExtras];
    const extras = [];
    for (let i = 0; i < extraCount && extraPool.length; i++) {
      const idx = Math.floor(rng() * extraPool.length) % extraPool.length;
      extras.push(extraPool.splice(idx, 1)[0]);
    }

    const required = Array.from(new Set([...baseRequired, ...extras, ...garnishRequired]));

    const extrasReward = extras.reduce((sum, id) => sum + (INGREDIENT_MAP[id]?.extraBonus ?? EXTRA_BONUS), 0);
    const flavorReward =
      (baseRequired.includes('muer') ? (INGREDIENT_MAP.muer.flavorBonus || 0) : 0) +
      (baseRequired.includes('suandoujiao') ? (INGREDIENT_MAP.suandoujiao.flavorBonus || 0) : 0) +
      (garnishRequired.includes('cong') ? (INGREDIENT_MAP.cong.flavorBonus || 0) : 0) +
      (garnishRequired.includes('xiangcai') ? (INGREDIENT_MAP.xiangcai.flavorBonus || 0) : 0);
    const spiceBonus = spice > 1 ? (spice - 1) * 2 : 0;
    const reward = BASE_PRICE + extrasReward + flavorReward + spiceBonus;
    return normalizeOrder({
      spice,
      avoid,
      required,
      baseRequired,
      extras,
      garnishRequired,
      reward,
    });
  }

  function spawnCustomer(customOrder = null) {
    if (state.phase !== 'playing') return null;
    const cap = state.queueCap || MAX_QUEUE;
    if (state.customers.length >= cap) return null;
    const cfg = currentConfig();
    const id = state.nextCustomerId++;
    const isL1Tutorial = state.level === 1 && state.isTutorial;
    let order = customOrder ? normalizeOrder(customOrder) : null;
    if (!order) {
      order = isL1Tutorial
        ? createTutorialOrder(state.servedCount)
        : createOrder(cfg);
    }
    if (isL1Tutorial) {
      const orderNum = customOrder
        ? (state.servedCount + 1)
        : (order.orderNumber || state.servedCount + 1);
      state.tutorialOrderNumber = orderNum;
      const shouldEnableTimer = orderNum >= 3 || Boolean(order.timerEnabled);
      if (shouldEnableTimer) {
        state.timerVisible = true;
        if (state.timerIntroShownCount === 0) {
          state.timerIntroShownCount = 1;
          state.timerIntroKey = TUTORIAL_TIMER_INTRO_KEY;
          state.timerIntroText = TUTORIAL_TIMER_INTRO_TEXT;
          state.timerIntroBannerTimer = 6.5;
          state.firstTimedOrderLimit = cfg.patience;
          setNotice(TUTORIAL_TIMER_INTRO_TEXT, 'warn', 6.5);
        }
      } else {
        state.timerVisible = false;
      }
    }
    const seq = ++state.levelCustomerSeq;
    const timing = getCustomerEntranceTiming(state.level, seq);
    const revealSteps = buildOrderRevealSteps(order);
    const isQueuedInIntro = state.stage === 'intro';
    const customer = {
      id,
      name: PATRON_NAMES[(id - 1) % PATRON_NAMES.length],
      avatarColor: PATRON_COLORS[(id - 1) % PATRON_COLORS.length],
      patience: cfg.patience,
      maxPatience: cfg.patience,
      order,
      entrance: {
        stage: isQueuedInIntro ? 'pending' : 'customer_walk_in',
        walkDuration: timing.walkDuration,
        walkElapsed: 0,
        walkProgress: 0,
        greetDelay: timing.greetDelay,
        revealStepInterval: timing.revealStepInterval,
        calloutHold: timing.calloutHold,
        revealElapsed: 0,
        revealSteps,
        revealStep: 0,
        revealTimestamps: [],
        calloutText: buildOrderCalloutText(order),
        calloutVisible: false,
        calloutElapsed: 0,
      },
    };
    state.customers.push(customer);
    if (state.selectedCustomerId === null) state.selectedCustomerId = customer.id;

    // 当队列从无就绪客人迎来新客人（包含第 1-2 关全部单及每关首位客人）时，主状态机进入 customer_walk_in
    const hasCookableCustomer = state.customers.some((c) => c.id !== customer.id && c.entrance?.stage === 'cookable');
    const hasActivePot = state.pots.some((p) => p.unlocked && p.stage !== 'empty');
    if (state.stage === 'cookable' && (state.queueCap === 1 || (!hasCookableCustomer && !hasActivePot))) {
      state.activeEntranceCustomerId = customer.id;
      transitionStage('customer_walk_in');
    } else if ((state.stage === 'customer_walk_in' || state.stage === 'order_reveal') && !getCustomer(state.activeEntranceCustomerId)) {
      state.activeEntranceCustomerId = customer.id;
      state.stage = 'customer_walk_in';
    } else if (state.stage === 'intro' && !getCustomer(state.activeEntranceCustomerId)) {
      state.activeEntranceCustomerId = customer.id;
    }
    return customer;
  }

  function transitionStage(nextStage) {
    if (!STAGES.includes(nextStage)) {
      return { ok: false, blocked: true, reason: 'unknown_stage', from: state.stage, to: nextStage };
    }
    const allowed = STAGE_TRANSITIONS[state.stage] || [];
    if (!allowed.includes(nextStage)) {
      return {
        ok: false,
        blocked: true,
        reason: 'invalid_stage_transition',
        from: state.stage,
        to: nextStage,
      };
    }
    state.stage = nextStage;
    if (state.stageHistory.length >= 64) state.stageHistory.shift();
    state.stageHistory.push(nextStage);

    if (nextStage === 'customer_walk_in') {
      for (const c of state.customers) {
        if (c.entrance && c.entrance.stage === 'pending') {
          c.entrance.stage = 'customer_walk_in';
          c.entrance.walkElapsed = 0;
          c.entrance.walkProgress = 0;
        }
      }
      const target = getCustomer(state.activeEntranceCustomerId) || state.customers.find((c) => c.entrance && c.entrance.stage !== 'cookable') || state.customers[0];
      if (target && target.entrance) {
        state.activeEntranceCustomerId = target.id;
        setNotice('新客人「' + target.name + '」走进店里了，先听听客人要什么…', 'info', 2.6);
      }
    } else if (nextStage === 'order_reveal') {
      const target = getCustomer(state.activeEntranceCustomerId) || state.customers[0];
      if (target && target.entrance) {
        target.entrance.stage = 'order_reveal';
        target.entrance.walkProgress = 1;
        target.entrance.revealElapsed = 0;
        setNotice(target.name + ' 正在点单，先听听客人要什么！', 'info', 2.6);
      }
    } else if (nextStage === 'cookable') {
      const target = getCustomer(state.activeEntranceCustomerId);
      if (target && target.entrance) {
        target.entrance.stage = 'cookable';
        target.entrance.walkProgress = 1;
        target.entrance.revealStep = target.entrance.revealSteps.length;
        target.entrance.calloutVisible = true;
      }
      state.activeEntranceCustomerId = null;
      if (state.noticeTone === 'warn' && state.notice.includes('先听听客人')) {
        state.noticeTimer = 0;
        state.noticeTone = 'info';
      }
    }
    return { ok: true, stage: state.stage };
  }

  function advanceIntro() {
    if (state.stage !== 'intro') {
      return { ok: false, reason: 'not_in_intro', stage: state.stage };
    }
    if (state.introStep < INTRO_STEPS.length - 1) {
      state.introStep += 1;
      return { ok: true, introStep: state.introStep, done: false, stage: state.stage };
    }
    state.introSeen = true;
    const res = transitionStage('customer_walk_in');
    return { ok: res.ok, introStep: state.introStep, done: true, stage: state.stage };
  }

  function skipIntro() {
    if (state.stage !== 'intro') {
      return { ok: false, reason: 'not_in_intro', stage: state.stage };
    }
    state.introSeen = true;
    state.introStep = INTRO_STEPS.length - 1;
    const res = transitionStage('customer_walk_in');
    return { ok: res.ok, skipped: true, stage: state.stage };
  }

  function enterDetailScene() {
    if (!state.introSeen && state.stage !== 'intro' && state.phase === 'playing') {
      state.stage = 'intro';
      state.introStep = 0;
      state.introPlayCount += 1;
      state.stageHistory.push('intro');
    }
    return {
      stage: state.stage,
      introSeen: state.introSeen,
      introPlayCount: state.introPlayCount,
    };
  }

  function canCook() {
    return state.phase === 'playing' && state.stage === 'cookable';
  }

  function checkCookable(actionName) {
    if (state.phase !== 'playing') return { ok: false, blocked: true, reason: 'not_playing' };
    if (state.stage !== 'cookable') {
      const msg = state.stage === 'intro'
        ? '请先看完主厨开场介绍（或点跳过）！'
        : '先听听客人要什么！';
      setNotice(msg, 'warn', 2.2);
      return {
        ok: false,
        blocked: true,
        reason: 'stage_blocked',
        stage: state.stage,
        action: actionName,
        message: msg,
      };
    }
    return null;
  }

  function getCustomer(customerId) {
    return state.customers.find((c) => c.id === customerId) || null;
  }

  function getActiveOrder(potId = state.selectedPotId) {
    const pot = state.pots[potId];
    if (pot && pot.order) return pot.order;
    const focused = getCustomer(state.selectedCustomerId) || state.customers[0];
    return focused ? focused.order : null;
  }

  function resetLevelRuntime(cfg, noticeText, noticeTone = 'info', noticeDuration = 3.2) {
    state.phase = 'playing';
    state.levelTitle = cfg.title;
    state.isTutorial = Boolean(cfg.tutorial);
    state.noFailPenalty = Boolean(cfg.noFailPenalty);
    state.queueCap = cfg.queueCap || (cfg.tutorial ? 1 : MAX_QUEUE);
    state.autoOrderCap = cfg.autoOrderCap || 0;
    state.autoSpawnedCount = 0;
    state.maxLoss = cfg.maxLoss;
    state.targetServed = cfg.targetServed;
    state.minNetCoins = cfg.minNetCoins;
    state.shiftStartCoins = state.coins;
    state.shiftStartPotsUnlocked = state.potsUnlocked;
    state.shiftSpentOnPots = 0;
    state.shiftStartUnlockedIngredients = [...state.unlockedIngredients];
    state.shiftSpentOnIngredients = 0;
    state.tutorialActiveIngredients = [...state.unlockedIngredients];
    state.tutorialUnlockedHistory = [];
    state.lastTutorialUnlock = null;
    state.tutorialOrderNumber = 1;
    state.timerVisible = !(state.level === 1 && state.isTutorial);
    state.timerIntroKey = null;
    state.timerIntroText = '';
    state.timerIntroShownCount = 0;
    state.timerIntroBannerTimer = 0;
    state.firstTimedOrderLimit = null;
    state.timeoutEvents = [];
    state.levelRevenue = 0;
    state.levelLoss = 0;
    state.servedCount = 0;
    state.trashCount = 0;
    state.burntCount = 0;
    state.angryLeaves = 0;
    state.failedCount = 0;
    state.consecutiveFails = 0;
    state.ledger = [];
    state.settlement = null;
    state.duration = cfg.duration;
    state.timeLeft = cfg.duration;
    state.spawnTimer = cfg.spawnInterval * 0.65;
    state.customers = [];
    state.selectedCustomerId = null;
    state.nextCustomerId = 1;
    state.levelCustomerSeq = 0;
    state.activeEntranceCustomerId = null;
    state.blockedIngredientId = null;
    state.blockedFlashTimer = 0;
    state.popups = [];
    for (let i = 0; i < MAX_POTS; i++) {
      state.pots[i].unlocked = i < state.potsUnlocked;
      resetPot(state.pots[i]);
    }
    state.selectedPotId = 0;
    state.explicitPotSelected = false;
    if (!state.introSeen) {
      state.stage = 'intro';
      state.introStep = 0;
      state.introPlayCount += 1;
      state.stageHistory = ['intro'];
    } else {
      state.stage = 'customer_walk_in';
      state.stageHistory = ['customer_walk_in'];
    }
    spawnCustomer();
    state.autoSpawnedCount = 1;
    setNotice(noticeText, noticeTone, noticeDuration);
  }

  function startLevel(levelNumber = state.level) {
    const targetLevel = Math.max(1, levelNumber);
    // 经营失败处于失败结算页时，严禁通过 startLevel 跳过本关
    if (state.phase === 'settlement' && state.settlement?.failed && targetLevel !== state.level) {
      setNotice('本关经营失败，必须点「重闯本关」，不能跳过！', 'bad', 3.2);
      return { ok: false, reason: 'level_failed_must_retry', level: state.level };
    }
    const prevLevel = state.level;
    state.level = targetLevel;
    const cfg = currentConfig();
    const justLeftTutorial = prevLevel <= TUTORIAL_LEVELS && targetLevel === TUTORIAL_LEVELS + 1;
    if (justLeftTutorial) {
      state.transitionBanner = TUTORIAL_END_NOTICE;
      state.transitionBannerTimer = 6.0;
      resetLevelRuntime(cfg, TUTORIAL_END_NOTICE, 'warn', 6.0);
    } else if (!cfg.tutorial) {
      state.transitionBanner = '';
      state.transitionBannerTimer = 0;
      resetLevelRuntime(
        cfg,
        '第' + state.level + '关（正式关·无提示）：请仔细核对顾客订单忌口与辣度！',
        'warn',
        3.6
      );
    } else {
      state.transitionBanner = '';
      state.transitionBannerTimer = 0;
      resetLevelRuntime(
        cfg,
        state.level === 1
          ? TUTORIAL_ORDER_SEQUENCE[0].lessonIntro
          : ('第' + state.level + '关（教学关）：忌口已红叉禁加，辣油已标目标勺数！'),
        'info',
        3.6
      );
    }
    return { ok: true, level: state.level, isTutorial: state.isTutorial };
  }

  function checkImmediateFailure() {
    if (state.phase !== 'playing') return false;
    if (state.noFailPenalty) return false;
    if (state.consecutiveFails >= MAX_CONSECUTIVE_FAILS) {
      finishLevel('too_many_fails');
      return true;
    }
    if (state.levelLoss >= state.maxLoss) {
      finishLevel('loss_limit');
      return true;
    }
    return false;
  }

  function finishLevel(endReason = 'time_up') {
    if (state.phase === 'settlement') return state.settlement;
    recomputeCoins();
    state.phase = 'settlement';
    const net = state.levelRevenue - state.levelLoss;
    const totalAttempts = state.servedCount + state.failedCount;
    const accuracy = totalAttempts === 0 ? 100 : Math.round((state.servedCount / totalAttempts) * 100);

    let failed = false;
    let failReason = null;
    if (!state.noFailPenalty) {
      if (endReason === 'too_many_fails') {
        failed = true;
        failReason = 'too_many_fails';
      } else if (endReason === 'loss_limit') {
        failed = true;
        failReason = 'loss_limit';
      } else if (state.levelLoss >= state.maxLoss) {
        failed = true;
        failReason = 'loss_limit';
      } else if (state.servedCount < state.targetServed || net < state.minNetCoins) {
        failed = true;
        failReason = 'target_not_met';
      }
    }

    if (!failed && state.levelRevenue > state.bestRevenue) {
      state.bestRevenue = state.levelRevenue;
    }

    const tutorialJustEnded = !failed && state.isTutorial && state.level === TUTORIAL_LEVELS;
    const transitionNotice = tutorialJustEnded ? TUTORIAL_END_NOTICE : '';

    state.settlement = {
      level: state.level,
      title: state.levelTitle,
      isTutorial: state.isTutorial,
      endReason,
      failed,
      passed: !failed,
      failReason,
      canRetry: failed,
      canAdvance: !failed,
      canBuyPot: !failed,
      tutorialJustEnded,
      transitionNotice,
      shiftStartCoins: state.shiftStartCoins,
      shiftStartPotsUnlocked: state.shiftStartPotsUnlocked,
      spentOnPots: state.shiftSpentOnPots,
      spentOnIngredients: state.shiftSpentOnIngredients,
      unlockedCount: state.unlockedIngredients.length,
      totalIngredients: INGREDIENTS.length,
      maxLoss: state.maxLoss,
      targetServed: state.targetServed,
      minNetCoins: state.minNetCoins,
      revenue: state.levelRevenue,
      loss: state.levelLoss,
      net,
      servedCount: state.servedCount,
      trashCount: state.trashCount,
      burntCount: state.burntCount,
      angryLeaves: state.angryLeaves,
      failedCount: state.failedCount,
      accuracy,
      coins: state.coins,
      potsUnlocked: state.potsUnlocked,
      nextPotPrice: nextPotPrice(),
      nextIngredient: getNextShopIngredient(),
    };

    if (failed) {
      const reasonText =
        failReason === 'too_many_fails'
          ? '连续失误 ' + MAX_CONSECUTIVE_FAILS + ' 次'
          : failReason === 'loss_limit'
            ? '本关失误损失达到上限 ¥' + state.maxLoss
            : '未达本关经营目标（需 ≥' + state.targetServed + '单 且净赚 ≥¥' + state.minNetCoins + '）';
      setNotice('经营失败（' + reasonText + '）！请点「重闯本关」', 'bad', 5);
    } else if (tutorialJustEnded) {
      setNotice(TUTORIAL_END_NOTICE, 'warn', 6);
    } else {
      setNotice('第' + state.level + '关通关！净赚 ¥' + net, 'good', 4);
    }
    return state.settlement;
  }

  function retryLevel() {
    if (state.phase !== 'settlement' || !state.settlement?.failed) {
      return { ok: false, reason: 'not_in_failed_settlement' };
    }
    // 严格复位金币、砂锅数量与本关内新解锁配料至本关开始值（杜绝买锅/解锁绕过或带走亏空）
    state.coins = state.shiftStartCoins;
    state.potsUnlocked = state.shiftStartPotsUnlocked;
    state.unlockedIngredients = [...state.shiftStartUnlockedIngredients];
    const cfg = currentConfig();
    state.transitionBanner = '';
    state.transitionBannerTimer = 0;
    resetLevelRuntime(
      cfg,
      '已重闯第' + state.level + '关！金币与进度已复位至开局 ¥' + state.coins,
      'info',
      3.5
    );
    return {
      ok: true,
      level: state.level,
      coins: state.coins,
      potsUnlocked: state.potsUnlocked,
    };
  }

  function startNextLevel() {
    if (state.phase !== 'settlement') return { ok: false, reason: 'not_in_settlement' };
    if (state.settlement?.failed) {
      setNotice('本关经营失败，不能跳过！请点「重闯本关」', 'bad', 3.2);
      return { ok: false, reason: 'level_failed_must_retry', level: state.level };
    }
    return startLevel(state.level + 1);
  }

  function selectPot(potId) {
    const pot = state.pots[potId];
    if (!pot) return { ok: false, reason: 'invalid_pot' };
    if (!pot.unlocked) return { ok: false, reason: 'pot_locked' };
    state.selectedPotId = potId;
    state.explicitPotSelected = true;
    if (pot.targetCustomerId && getCustomer(pot.targetCustomerId)) {
      state.selectedCustomerId = pot.targetCustomerId;
    }
    return { ok: true, potId };
  }

  function selectCustomer(customerId) {
    const c = getCustomer(customerId);
    if (!c) return { ok: false, reason: 'invalid_customer' };
    state.selectedCustomerId = customerId;
    return { ok: true, customerId };
  }

  function buyPot() {
    if (state.phase === 'settlement' && state.settlement?.failed) {
      setNotice('经营失败无法靠买锅绕过，请先重闯本关！', 'bad', 3);
      return { ok: false, reason: 'level_failed_must_retry', potsUnlocked: state.potsUnlocked };
    }
    if (state.potsUnlocked >= MAX_POTS) {
      setNotice('已拥有全部 6 口砂锅！', 'info');
      return { ok: false, reason: 'max_pots', potsUnlocked: state.potsUnlocked };
    }
    const price = POT_PRICES[state.potsUnlocked];
    if (state.coins < price) {
      setNotice('金币不足！买第' + (state.potsUnlocked + 1) + '口锅需 ¥' + price, 'warn');
      return { ok: false, reason: 'insufficient_coins', price, coins: state.coins };
    }
    const potIndex = state.potsUnlocked;
    if (state.phase === 'playing') {
      state.shiftSpentOnPots += price;
      recomputeCoins();
    } else {
      state.coins -= price;
    }
    state.potsUnlocked += 1;
    state.pots[potIndex].unlocked = true;
    resetPot(state.pots[potIndex]);
    if (state.settlement) {
      state.settlement.coins = state.coins;
      state.settlement.potsUnlocked = state.potsUnlocked;
      state.settlement.nextPotPrice = nextPotPrice();
    }
    pushPopup('解锁' + (potIndex + 1) + '号锅!', '#ffd166', potIndex);
    setNotice('购入第 ' + state.potsUnlocked + ' 口砂锅 (-¥' + price + ')', 'good');
    return { ok: true, potIndex, price, potsUnlocked: state.potsUnlocked, coins: state.coins };
  }

  function unlockIngredient(ingredientId) {
    const item = INGREDIENT_MAP[ingredientId];
    if (!item) return { ok: false, reason: 'unknown_ingredient' };
    if (state.phase === 'settlement' && state.settlement?.failed) {
      setNotice('经营失败无法解锁配料，请先重闯本关！', 'bad', 3);
      return { ok: false, reason: 'level_failed_must_retry', item: ingredientId };
    }
    if (isIngredientUnlocked(ingredientId)) {
      return { ok: false, reason: 'already_unlocked', item: ingredientId, coins: state.coins };
    }
    const price = item.unlockPrice || 0;
    if (state.coins < price) {
      state.blockedIngredientId = ingredientId;
      state.blockedFlashTimer = 0.45;
      const msg = '金币不足！解锁「' + item.name + '」需 ¥' + price + '（当前 ¥' + state.coins + '）';
      setNotice(msg, 'warn', 2.8);
      return {
        ok: false,
        blocked: true,
        locked: true,
        reason: 'insufficient_coins',
        item: ingredientId,
        price,
        coins: state.coins,
        message: msg,
      };
    }
    if (state.phase === 'playing') {
      state.shiftSpentOnIngredients += price;
      recomputeCoins();
    } else {
      state.coins -= price;
    }
    state.unlockedIngredients.push(ingredientId);
    if (!state.tutorialActiveIngredients.includes(ingredientId)) {
      state.tutorialActiveIngredients.push(ingredientId);
    }
    if (state.settlement) {
      state.settlement.coins = state.coins;
      state.settlement.unlockedCount = state.unlockedIngredients.length;
      state.settlement.nextIngredient = getNextShopIngredient();
    }
    pushPopup('解锁' + item.name + '!', '#ffd166', state.selectedPotId);
    setNotice('已解锁「' + item.name + '」(-¥' + price + ')，本关立即可点！', 'good', 3.0);
    return {
      ok: true,
      item: ingredientId,
      price,
      coins: state.coins,
      unlockedIngredients: [...state.unlockedIngredients],
    };
  }

  function orderedUnlockedPots() {
    const unlocked = state.pots.filter((p) => p.unlocked);
    if (state.explicitPotSelected) {
      const pinned = state.pots[state.selectedPotId];
      if (pinned && pinned.unlocked) {
        return [pinned, ...unlocked.filter((p) => p.id !== pinned.id)];
      }
    }
    return unlocked;
  }

  function potNeedsIngredientNow(pot, ingredientId) {
    if (!pot || !pot.unlocked || pot.stage !== 'seasoning' || !pot.order) return false;
    const item = INGREDIENT_MAP[ingredientId];
    if (!item || pot.order.avoid.includes(ingredientId)) return false;
    if (pot.subStep === 'base') {
      return item.group === 'base' && pot.order.baseRequired.includes(ingredientId) && !pot.added.includes(ingredientId);
    }
    if (pot.subStep === 'extra') {
      return item.group === 'extra' && pot.order.extras.includes(ingredientId) && !pot.added.includes(ingredientId);
    }
    if (pot.subStep === 'finish') {
      if (ingredientId === 'chili') return pot.chiliSpoons < pot.order.spice;
      return item.group === 'finish' && pot.order.garnishRequired.includes(ingredientId) && !pot.added.includes(ingredientId);
    }
    return false;
  }

  function potReadyToCook(pot) {
    if (!pot || !pot.unlocked || pot.stage !== 'seasoning' || pot.subStep !== 'finish' || !pot.order) return false;
    return (
      pot.order.garnishRequired.every((g) => pot.added.includes(g)) &&
      pot.chiliSpoons === pot.order.spice
    );
  }

  function findAutoPot(action, ingredientId = null) {
    const pots = orderedUnlockedPots();
    const cur = state.pots[state.selectedPotId];
    const withSelectedFirst = cur && cur.unlocked
      ? [cur, ...pots.filter((p) => p.id !== cur.id)]
      : pots;

    if (action === 'water') {
      const target = pots.find((p) => p.stage === 'empty') || null;
      return { pot: target, tier: target ? 'exact' : 'none' };
    }
    if (action === 'noodles') {
      const target = pots.find((p) => p.stage === 'broth') || null;
      return { pot: target, tier: target ? 'exact' : 'none' };
    }
    if (action === 'ingredient') {
      const exact = pots.find((p) => potNeedsIngredientNow(p, ingredientId)) || null;
      if (exact) return { pot: exact, tier: 'exact' };
      const seasoning = withSelectedFirst.find((p) => p.stage === 'seasoning') || null;
      if (seasoning) return { pot: seasoning, tier: 'active_seasoning' };
      return { pot: null, tier: 'none' };
    }
    if (action === 'cook') {
      const ready = pots.find((p) => potReadyToCook(p)) || null;
      if (ready) return { pot: ready, tier: 'exact' };
      const seasoning = withSelectedFirst.find((p) => p.stage === 'seasoning') || null;
      if (seasoning) return { pot: seasoning, tier: 'active_seasoning' };
      return { pot: null, tier: 'none' };
    }
    if (action === 'serve') {
      const matchBoiling = withSelectedFirst.find(
        (p) => p.stage === 'boiling' && state.customers.some((c) => matchesOrder(p, c.order))
      ) || null;
      if (matchBoiling) return { pot: matchBoiling, tier: 'exact' };
      const boiling = withSelectedFirst.find((p) => p.stage === 'boiling') || null;
      if (boiling) return { pot: boiling, tier: 'exact' };
      return { pot: cur && cur.unlocked ? cur : (pots[0] || null), tier: 'fallback' };
    }
    if (action === 'trash') {
      const bad = withSelectedFirst.find((p) => p.stage === 'spoiled' || p.stage === 'burnt') || null;
      if (bad) return { pot: bad, tier: 'exact' };
      return { pot: cur && cur.unlocked ? cur : (pots[0] || null), tier: 'fallback' };
    }
    return { pot: null, tier: 'none' };
  }

  function pickCustomerForNewPot() {
    const busyIds = new Set(
      state.pots
        .filter((p) => p.unlocked && p.stage !== 'empty' && p.stage !== 'spoiled' && p.stage !== 'burnt' && p.targetCustomerId)
        .map((p) => p.targetCustomerId)
    );
    const readyCustomers = state.customers.filter((c) => !c.entrance || c.entrance.stage === 'cookable');
    const pool = readyCustomers.length > 0 ? readyCustomers : state.customers;
    const selected = getCustomer(state.selectedCustomerId);
    if (selected && pool.includes(selected) && !busyIds.has(selected.id)) return selected;
    const unbound = pool.find((c) => !busyIds.has(c.id));
    if (unbound) return unbound;
    return (selected && pool.includes(selected) ? selected : null) || pool[0] || spawnCustomer();
  }

  function getPotOrFail(potId) {
    if (state.phase !== 'playing') return { error: { ok: false, reason: 'not_playing' } };
    const id = potId === undefined ? state.selectedPotId : potId;
    const pot = state.pots[id];
    if (!pot || !pot.unlocked) return { error: { ok: false, reason: 'pot_unavailable' } };
    return { pot };
  }

  function addWater(potId) {
    const blocked = checkCookable('addWater');
    if (blocked) return blocked;
    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('water');
      if (!found.pot) {
        setNotice('没有空锅可加汤水了！请先完成或清理已有砂锅', 'warn');
        return { ok: false, reason: 'no_matching_pot', action: 'water', expected: 'empty' };
      }
      pot = found.pot;
      if (state.explicitPotSelected && pot.id !== state.selectedPotId) state.explicitPotSelected = false;
      state.selectedPotId = pot.id;
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }
    if (pot.stage === 'spoiled') {
      setNotice('这锅做错了，只能丢进垃圾桶！', 'bad');
      return { ok: false, reason: 'spoiled_must_trash' };
    }
    if (pot.stage !== 'empty') {
      setNotice('这口锅已经加过汤水了', 'warn');
      return { ok: false, reason: 'order_blocked', expected: pot.stage };
    }
    const customer = autoMode
      ? pickCustomerForNewPot()
      : (getCustomer(state.selectedCustomerId) || state.customers[0] || spawnCustomer());
    pot.stage = 'broth';
    pot.subStep = 'base';
    pot.targetCustomerId = customer ? customer.id : null;
    if (customer) state.selectedCustomerId = customer.id;
    pot.order = customer ? normalizeOrder({
      spice: customer.order.spice,
      avoid: [...customer.order.avoid],
      required: [...(customer.order.required || [])],
      baseRequired: [...customer.order.baseRequired],
      extras: [...customer.order.extras],
      garnishRequired: [...customer.order.garnishRequired],
      reward: customer.order.reward,
    }) : createOrder(currentConfig());
    pot.flashTimer = 0.25;
    pushPopup('+螺蛳汤', '#f4c97a', pot.id);
    setNotice((pot.id + 1) + '号锅已加螺蛳汤！下一步：点「加米粉」', 'info');
    return { ok: true, potId: pot.id, autoDispatched: autoMode, stage: pot.stage, targetCustomerId: pot.targetCustomerId };
  }

  function addNoodles(potId) {
    const blocked = checkCookable('addNoodles');
    if (blocked) return blocked;
    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('noodles');
      if (!found.pot) {
        setNotice('没有待加米粉的锅，请先点「加汤水」！', 'warn');
        return { ok: false, reason: 'no_matching_pot', action: 'noodles', expected: 'water' };
      }
      pot = found.pot;
      if (state.explicitPotSelected && pot.id !== state.selectedPotId) state.explicitPotSelected = false;
      state.selectedPotId = pot.id;
      if (pot.targetCustomerId && getCustomer(pot.targetCustomerId)) {
        state.selectedCustomerId = pot.targetCustomerId;
      }
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }
    if (pot.stage === 'spoiled') {
      setNotice('这锅做错了，只能丢进垃圾桶！', 'bad');
      return { ok: false, reason: 'spoiled_must_trash' };
    }
    if (pot.stage === 'empty') {
      setNotice('顺序不对！请先点「加汤水」', 'warn');
      return { ok: false, reason: 'order_blocked', expected: 'water' };
    }
    if (pot.stage !== 'broth') {
      setNotice('已经加过米粉了，按顺序加配料吧', 'warn');
      return { ok: false, reason: 'order_blocked', expected: pot.stage };
    }
    pot.stage = 'seasoning';
    pot.subStep = pot.order.baseRequired.length > 0 ? 'base' : (pot.order.extras.length > 0 ? 'extra' : 'finish');
    pot.flashTimer = 0.25;
    pushPopup('+米粉', '#fff6e0', pot.id);
    setNotice(
      isTutorialLevel()
        ? ((pot.id + 1) + '号锅已加米粉！按顺序加「必配底料」（红叉忌口已禁加）')
        : ((pot.id + 1) + '号锅已加米粉！请对照订单加入必配底料'),
      'info'
    );
    return { ok: true, potId: pot.id, autoDispatched: autoMode, stage: pot.stage, subStep: pot.subStep };
  }

  function addIngredient(ingredientId, potId) {
    const blocked = checkCookable('addIngredient');
    if (blocked) return blocked;
    const item = INGREDIENT_MAP[ingredientId];
    if (!item) return { ok: false, reason: 'unknown_ingredient' };

    if (!isIngredientUnlocked(ingredientId)) {
      state.blockedIngredientId = ingredientId;
      state.blockedFlashTimer = 0.45;
      const msg = '「' + item.name + '」未解锁！需 ¥' + item.unlockPrice + ' 金币解锁';
      setNotice(msg, 'warn', 2.8);
      return {
        ok: false,
        blocked: true,
        locked: true,
        spoiled: false,
        reason: 'ingredient_locked',
        item: ingredientId,
        price: item.unlockPrice,
        coins: state.coins,
        message: msg,
      };
    }

    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('ingredient', ingredientId);
      if (!found.pot) {
        const activeOrder = getActiveOrder(state.selectedPotId);
        if (isTutorialLevel() && activeOrder && activeOrder.avoid.includes(ingredientId)) {
          state.blockedIngredientId = ingredientId;
          state.blockedFlashTimer = 0.45;
          pushPopup('顾客不要' + item.name + '!', '#ff6b6b', state.selectedPotId);
          const msg = '教学提示：顾客不要「' + item.name + '」，按钮已禁用未加料！';
          setNotice(msg, 'warn', 3.0);
          return {
            ok: false,
            blocked: true,
            tutorialProtected: true,
            spoiled: false,
            reason: 'tutorial_avoid_blocked',
            item: ingredientId,
            message: msg,
          };
        }
        setNotice('当前没有待加「' + item.name + '」的砂锅，请先加汤水与米粉！', 'warn');
        return {
          ok: false,
          reason: 'no_matching_pot',
          action: 'ingredient',
          item: ingredientId,
          expected: 'seasoning',
        };
      }
      pot = found.pot;
      if (state.explicitPotSelected && pot.id !== state.selectedPotId) state.explicitPotSelected = false;
      state.selectedPotId = pot.id;
      if (pot.targetCustomerId && getCustomer(pot.targetCustomerId)) {
        state.selectedCustomerId = pot.targetCustomerId;
      }
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }

    if (pot.stage === 'spoiled') {
      setNotice('做错的餐只能扔进垃圾桶！', 'bad');
      return { ok: false, reason: 'spoiled_must_trash' };
    }

    // 教学关硬规则：订单要求「不要 X」时，X 按钮为禁用+红叉警示态，点击不能加料，并给出明确提示
    const activeOrder = pot.order || getActiveOrder(pot.id);
    if (isTutorialLevel() && activeOrder && activeOrder.avoid.includes(ingredientId)) {
      state.blockedIngredientId = ingredientId;
      state.blockedFlashTimer = 0.45;
      pushPopup('顾客不要' + item.name + '!', '#ff6b6b', pot.id);
      const msg = '教学提示：顾客不要「' + item.name + '」，按钮已禁用未加料！';
      setNotice(msg, 'warn', 3.0);
      return {
        ok: false,
        blocked: true,
        tutorialProtected: true,
        spoiled: false,
        reason: 'tutorial_avoid_blocked',
        item: ingredientId,
        message: msg,
      };
    }

    if (pot.stage === 'empty') {
      setNotice('跳步拦截！请先「加汤水」再「加米粉」', 'warn');
      return { ok: false, reason: 'order_blocked', expected: 'water' };
    }
    if (pot.stage === 'broth') {
      setNotice('跳步拦截！请先「加米粉」再加配料', 'warn');
      return { ok: false, reason: 'order_blocked', expected: 'noodles' };
    }
    if (pot.stage !== 'seasoning') {
      setNotice('锅正在煮制或已出锅，无法再加料', 'warn');
      return { ok: false, reason: 'already_cooking', stage: pot.stage };
    }

    // 正式关忌口判定：无警示、点了就加、加了就是做错 -> 只能丢垃圾桶 + 扣金币
    if (pot.order.avoid.includes(ingredientId)) {
      pot.added.push(ingredientId);
      pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
      pot.lastAddedId = ingredientId;
      pot.stage = 'spoiled';
      pot.spoilReason = 'avoided';
      pot.spoiledItem = ingredientId;
      pot.flashTimer = 0.4;
      pushPopup('忌口误加 ' + item.name + '!', '#ff4d4f', pot.id);
      setNotice('误加忌口「' + item.name + '」！该锅报废，请丢进垃圾桶(-¥' + TRASH_LOSS + ')', 'bad', 3.5);
      return { ok: false, spoiled: true, reason: 'avoided', item: ingredientId };
    }

    // 顺序卡控：base -> extra -> finish
    if (pot.subStep === 'base') {
      if (item.group !== 'base') {
        setNotice('顺序不对！请先加完「必配底料」', 'warn');
        return { ok: false, reason: 'order_blocked', expected: 'base' };
      }
      if (pot.added.includes(ingredientId)) {
        setNotice(item.name + ' 已经加过了', 'info');
        return { ok: false, reason: 'already_added', item: ingredientId };
      }
      pot.added.push(ingredientId);
      pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
      pot.lastAddedId = ingredientId;
      pot.flashTimer = 0.2;
      pushPopup('+' + item.name, '#ffe399', pot.id);
      const baseDone = pot.order.baseRequired.every((req) => pot.added.includes(req));
      if (baseDone) {
        pot.subStep = pot.order.extras.length > 0 ? 'extra' : 'finish';
        if (pot.subStep === 'extra') {
          setNotice('必配齐了！接着加顾客点的「加菜」', 'good');
        } else if (pot.order.garnishRequired.length === 0 && pot.order.spice === 0) {
          setNotice('配料完成！点「开火煮」开始熬煮', 'good');
        } else {
          setNotice('必配齐了！加佐料与辣椒油', 'good');
        }
      }
      return { ok: true, potId: pot.id, autoDispatched: autoMode, item: ingredientId, count: pot.counts[ingredientId], subStep: pot.subStep };
    }

    if (pot.subStep === 'extra') {
      if (item.group === 'finish') {
        setNotice('顺序不对！请先加顾客点的配菜', 'warn');
        return { ok: false, potId: pot.id, reason: 'order_blocked', expected: 'extra' };
      }
      if (item.group === 'base') {
        if (pot.added.includes(ingredientId)) return { ok: false, potId: pot.id, reason: 'already_added', item: ingredientId };
        pot.added.push(ingredientId);
        pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
        pot.lastAddedId = ingredientId;
        pushPopup('+' + item.name, '#ffe399', pot.id);
        return { ok: true, potId: pot.id, autoDispatched: autoMode, item: ingredientId, count: pot.counts[ingredientId], subStep: pot.subStep };
      }
      if (!pot.order.extras.includes(ingredientId)) {
        pot.added.push(ingredientId);
        pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
        pot.lastAddedId = ingredientId;
        pot.stage = 'spoiled';
        pot.spoilReason = 'wrong_extra';
        pot.spoiledItem = ingredientId;
        pot.flashTimer = 0.4;
        pushPopup('加错 ' + item.name + '!', '#ff4d4f', pot.id);
        setNotice('顾客没点「' + item.name + '」！做错了，请丢进垃圾桶(-¥' + TRASH_LOSS + ')', 'bad', 3.5);
        return { ok: false, potId: pot.id, spoiled: true, reason: 'wrong_extra', item: ingredientId };
      }
      if (pot.added.includes(ingredientId)) {
        setNotice(item.name + ' 已经加过了', 'info');
        return { ok: false, potId: pot.id, reason: 'already_added', item: ingredientId };
      }
      pot.added.push(ingredientId);
      pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
      pot.lastAddedId = ingredientId;
      pot.flashTimer = 0.2;
      pushPopup('+' + item.name, '#ffbe76', pot.id);
      const extraDone = pot.order.extras.every((req) => pot.added.includes(req));
      if (extraDone) {
        pot.subStep = 'finish';
        setNotice(
          isTutorialLevel()
            ? '加菜齐了！加佐料和 ' + SPICE_SHORT[pot.order.spice] + '，然后点「开火煮」'
            : '加菜齐了！请对照订单加佐料和辣椒油，再点「开火煮」',
          'good'
        );
      }
      return { ok: true, potId: pot.id, autoDispatched: autoMode, item: ingredientId, count: pot.counts[ingredientId], subStep: pot.subStep };
    }

    // subStep === 'finish'
    if (ingredientId === 'chili') {
      if (pot.order.spice === 0 && isTutorialLevel()) {
        state.blockedIngredientId = 'chili';
        state.blockedFlashTimer = 0.45;
        const msg = '教学提示：这一碗不加辣，无需点「辣椒油」！';
        setNotice(msg, 'warn', 2.8);
        return { ok: false, potId: pot.id, blocked: true, tutorialProtected: true, spoiled: false, reason: 'tutorial_no_spice_blocked', message: msg };
      }
      pot.chiliSpoons += 1;
      pot.counts.chili = pot.chiliSpoons;
      pot.lastAddedId = 'chili';
      pot.flashTimer = 0.22;
      if (pot.chiliSpoons > pot.order.spice) {
        pot.stage = 'spoiled';
        pot.spoilReason = 'wrong_spice';
        pot.spoiledItem = 'chili';
        pushPopup('辣过头(' + pot.chiliSpoons + '勺)!', '#ff4d4f', pot.id);
        setNotice('辣度超标！订单要' + SPICE_SHORT[pot.order.spice] + '，只能丢进垃圾桶(-¥' + TRASH_LOSS + ')', 'bad', 3.5);
        return { ok: false, potId: pot.id, spoiled: true, reason: 'wrong_spice', spoons: pot.chiliSpoons, expected: pot.order.spice };
      }
      pushPopup(
        isTutorialLevel() ? ('辣油 ' + pot.chiliSpoons + '/' + pot.order.spice + '勺') : ('辣油 +' + pot.chiliSpoons + '勺'),
        '#ff6b57',
        pot.id
      );
      if (isTutorialLevel() && pot.chiliSpoons === pot.order.spice && pot.order.garnishRequired.every((g) => pot.added.includes(g))) {
        setNotice('配料完成！点「开火煮」开始熬煮', 'good');
      }
      return { ok: true, potId: pot.id, autoDispatched: autoMode, item: 'chili', chiliSpoons: pot.chiliSpoons, expected: pot.order.spice };
    }

    if (item.group === 'finish') {
      if (pot.added.includes(ingredientId)) {
        setNotice(item.name + ' 已经加过了', 'info');
        return { ok: false, potId: pot.id, reason: 'already_added', item: ingredientId };
      }
      pot.added.push(ingredientId);
      pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
      pot.lastAddedId = ingredientId;
      pot.flashTimer = 0.2;
      pushPopup('+' + item.name, '#7bed9f', pot.id);
      if (isTutorialLevel() && pot.chiliSpoons === pot.order.spice && pot.order.garnishRequired.every((g) => pot.added.includes(g))) {
        setNotice('配料完成！点「开火煮」开始熬煮', 'good');
      }
      return { ok: true, potId: pot.id, autoDispatched: autoMode, item: ingredientId, count: pot.counts[ingredientId], subStep: pot.subStep };
    }

    if (item.group === 'extra' && !pot.order.extras.includes(ingredientId)) {
      pot.added.push(ingredientId);
      pot.counts[ingredientId] = (pot.counts[ingredientId] || 0) + 1;
      pot.stage = 'spoiled';
      pot.spoilReason = 'wrong_extra';
      pot.spoiledItem = ingredientId;
      pushPopup('加错 ' + item.name + '!', '#ff4d4f', pot.id);
      setNotice('多加了不需要的「' + item.name + '」！只能丢进垃圾桶(-¥' + TRASH_LOSS + ')', 'bad', 3.5);
      return { ok: false, potId: pot.id, spoiled: true, reason: 'wrong_extra', item: ingredientId };
    }

    return { ok: false, potId: pot.id, reason: 'already_added', item: ingredientId };
  }

  function startCook(potId) {
    const blocked = checkCookable('startCook');
    if (blocked) return blocked;
    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('cook');
      if (!found.pot) {
        setNotice('没有备好料的砂锅可开煮！请先加汤、加粉、加配料', 'warn');
        return { ok: false, reason: 'no_matching_pot', action: 'cook', expected: 'seasoning' };
      }
      pot = found.pot;
      if (state.explicitPotSelected && pot.id !== state.selectedPotId) state.explicitPotSelected = false;
      state.selectedPotId = pot.id;
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }
    if (pot.stage === 'spoiled') {
      setNotice('这锅做错了，不能煮，请丢进垃圾桶！', 'bad');
      return { ok: false, reason: 'spoiled_must_trash' };
    }
    if (pot.stage !== 'seasoning') {
      const expected = pot.stage === 'empty' ? 'water' : pot.stage === 'broth' ? 'noodles' : pot.stage;
      setNotice(pot.stage === 'empty' ? '请先加汤水和米粉！' : '请先加米粉和配料！', 'warn');
      return { ok: false, reason: 'order_blocked', expected };
    }
    if (pot.subStep !== 'finish') {
      setNotice(pot.subStep === 'base' ? '还有必配底料没加完！' : '还有顾客点的加菜没加！', 'warn');
      return { ok: false, reason: 'order_blocked', expected: pot.subStep };
    }
    const missingGarnish = pot.order.garnishRequired.filter((g) => !pot.added.includes(g));
    if (missingGarnish.length > 0) {
      const names = missingGarnish.map((g) => INGREDIENT_MAP[g].name).join('、');
      setNotice(isTutorialLevel() ? ('还缺佐料：' + names) : '还有必加佐料没放！请对照订单', 'warn');
      return { ok: false, reason: 'order_blocked', expected: 'garnish', missing: missingGarnish };
    }
    if (pot.order.spice > 0 && pot.chiliSpoons === 0) {
      setNotice(
        isTutorialLevel() ? ('请先加辣椒油（' + SPICE_SHORT[pot.order.spice] + '）！') : '请先加辣椒油再开煮！',
        'warn'
      );
      return { ok: false, reason: 'order_blocked', expected: 'chili' };
    }
    if (pot.chiliSpoons !== pot.order.spice) {
      pot.stage = 'spoiled';
      pot.spoilReason = 'wrong_spice';
      pot.spoiledItem = 'chili';
      pushPopup('辣度不对!', '#ff4d4f', pot.id);
      setNotice('辣度错了！订单要' + pot.order.spice + '勺，你加了' + pot.chiliSpoons + '勺，请丢垃圾桶', 'bad', 3.5);
      return { ok: false, spoiled: true, reason: 'wrong_spice', spoons: pot.chiliSpoons, expected: pot.order.spice };
    }
    const cfg = currentConfig();
    pot.stage = 'cooking';
    pot.cookTimer = 0;
    pot.cookDuration = cfg.cookDuration;
    pot.boilWindow = cfg.boilWindow;
    pot.boilTimer = cfg.boilWindow;
    pushPopup('开火猛煮!', '#ff9f43', pot.id);
    setNotice((pot.id + 1) + '号锅开煮！沸腾后趁热交付', 'info');
    return { ok: true, potId: pot.id, autoDispatched: autoMode, cookDuration: pot.cookDuration, boilWindow: pot.boilWindow };
  }

  function servePot(potId, customerId = null) {
    const blocked = checkCookable('servePot');
    if (blocked) return blocked;
    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('serve');
      if (!found.pot) return { ok: false, reason: 'pot_unavailable' };
      pot = found.pot;
      state.selectedPotId = pot.id;
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }
    if (pot.stage === 'spoiled') {
      setNotice('做错的餐不能卖给顾客！只能扔进垃圾桶', 'bad');
      return { ok: false, reason: 'spoiled_must_trash' };
    }
    if (pot.stage === 'burnt') {
      setNotice('糊锅了不能卖！等清理或丢垃圾桶', 'bad');
      return { ok: false, reason: 'burnt' };
    }
    if (pot.stage !== 'boiling') {
      setNotice(pot.stage === 'cooking' ? '还没煮沸，再等一下！' : '还没煮熟，不能交付', 'warn');
      return { ok: false, reason: 'not_boiling', stage: pot.stage };
    }

    let customer = null;
    if (customerId !== null) {
      customer = getCustomer(customerId);
    } else {
      const bound = getCustomer(pot.targetCustomerId);
      if (bound && matchesOrder(pot, bound.order)) {
        customer = bound;
      } else {
        customer = state.customers.find((c) => matchesOrder(pot, c.order)) || bound || state.customers[0] || null;
      }
    }

    if (!customer) {
      setNotice('当前没有等待的顾客，可先丢垃圾桶清理', 'warn');
      return { ok: false, reason: 'no_customer' };
    }
    if (!matchesOrder(pot, customer.order)) {
      setNotice('口味与' + customer.name + '的订单不符！不能强行交付', 'bad');
      return { ok: false, reason: 'order_mismatch', customerId: customer.id };
    }

    const speedBonus = customer.patience >= customer.maxPatience * 0.6 ? SPEED_BONUS : 0;
    const earned = customer.order.reward + speedBonus;
    state.levelRevenue += earned;
    state.servedCount += 1;
    state.consecutiveFails = 0;
    state.ledger.push({ type: 'serve', amount: earned, customerId: customer.id, potId: pot.id });
    recomputeCoins();

    state.customers = state.customers.filter((c) => c.id !== customer.id);
    resetPot(pot);
    if (state.selectedCustomerId === customer.id) {
      state.selectedCustomerId = state.customers[0] ? state.customers[0].id : null;
    }
    if (state.customers.length === 0) {
      state.spawnTimer = Math.min(state.spawnTimer, 0.7);
    }

    let tutorialUnlocked = null;
    if (state.level === 1 && state.isTutorial) {
      // BRIEF-v6：第 1 关严格固定 3 样基础配菜（酸笋/腐竹/花生），不中途自动解锁其它料；
      // 玩家赚到金币后再自行选择买第 2/3 口锅与解锁新配菜。
      // 第 1、2 单不计时结束后立即切离「不计时」态，避免第 3 单到场前间隙 HUD 残留不计时字样；
      // 一次性倒计时引入文案仍严格在第 3 单到场瞬间触发一次。
      if (state.servedCount >= 2 && !state.timerVisible) {
        state.timerVisible = true;
      }
    }

    pushPopup('+¥' + earned + (speedBonus ? ' 闪电出餐!' : ''), '#2ed573', pot.id);
    if (tutorialUnlocked) {
      pushPopup('解锁' + tutorialUnlocked.name + '!', '#ffd166', pot.id);
      setNotice('交付给 ' + customer.name + ' 成功！+¥' + earned + ' · 解锁新配料「' + tutorialUnlocked.name + '」', 'good', 3.5);
    } else {
      setNotice('交付给 ' + customer.name + ' 成功！+¥' + earned, 'good');
    }
    return {
      ok: true,
      earned,
      speedBonus,
      customerId: customer.id,
      coins: state.coins,
      tutorialUnlocked,
    };
  }

  function trashPot(potId) {
    const blocked = checkCookable('trashPot');
    if (blocked) return blocked;
    const autoMode = potId === undefined || potId === null;
    let pot = null;
    if (autoMode) {
      const found = findAutoPot('trash');
      if (!found.pot) return { ok: false, reason: 'pot_unavailable' };
      pot = found.pot;
      state.selectedPotId = pot.id;
    } else {
      const res = getPotOrFail(potId);
      if (res.error) return res.error;
      pot = res.pot;
    }
    if (pot.stage === 'empty') {
      setNotice('这口锅本来就是空的', 'info');
      return { ok: false, reason: 'already_empty' };
    }
    if (pot.stage === 'burnt') {
      resetPot(pot);
      pushPopup('清理糊锅', '#a4b0be', pot.id);
      setNotice('已清理糊锅，可重新开煮', 'info');
      return { ok: true, loss: 0, clearedBurnt: true, coins: state.coins };
    }
    state.trashCount += 1;
    state.failedCount += 1;
    state.consecutiveFails += 1;
    state.levelLoss += TRASH_LOSS;
    state.ledger.push({ type: 'trash', amount: -TRASH_LOSS, potId: pot.id, reason: pot.spoilReason || 'discard' });
    recomputeCoins();
    resetPot(pot);
    pushPopup('丢垃圾桶 -¥' + TRASH_LOSS, '#ff6b81', pot.id);
    setNotice('已丢进垃圾桶，扣除金币 ¥' + TRASH_LOSS + '（累计损失 ¥' + state.levelLoss + '/¥' + state.maxLoss + '）', 'warn');
    checkImmediateFailure();
    return { ok: true, loss: TRASH_LOSS, coins: state.coins, failed: Boolean(state.settlement?.failed) };
  }

  function advanceCustomerEntrance(customer, dt) {
    const ent = customer?.entrance;
    if (!ent || ent.stage === 'cookable' || ent.stage === 'pending') return;
    if (ent.stage === 'customer_walk_in') {
      ent.walkElapsed = +(ent.walkElapsed + dt).toFixed(4);
      ent.walkProgress = Math.min(1, ent.walkElapsed / Math.max(0.05, ent.walkDuration));
      if (ent.walkProgress >= 1) {
        ent.stage = 'order_reveal';
        ent.revealElapsed = 0;
        if (state.stage === 'customer_walk_in' && state.activeEntranceCustomerId === customer.id) {
          transitionStage('order_reveal');
        }
      }
      return;
    }
    if (ent.stage === 'order_reveal') {
      ent.revealElapsed = +(ent.revealElapsed + dt).toFixed(4);
      if (ent.revealStep < ent.revealSteps.length) {
        const prevStamp = ent.revealTimestamps.length > 0
          ? ent.revealTimestamps[ent.revealTimestamps.length - 1]
          : null;
        const nextDue = prevStamp === null ? ent.greetDelay : (prevStamp + ent.revealStepInterval);
        if (ent.revealElapsed + 1e-6 >= nextDue) {
          const stepObj = ent.revealSteps[ent.revealStep];
          ent.revealTimestamps.push(ent.revealElapsed);
          ent.revealStep += 1;
          if (stepObj && stepObj.kind === 'callout') {
            ent.calloutVisible = true;
            ent.calloutElapsed = 0;
          }
        }
      } else {
        ent.calloutElapsed = +(ent.calloutElapsed + dt).toFixed(4);
        if (ent.calloutElapsed + 1e-6 >= ent.calloutHold) {
          ent.stage = 'cookable';
          if (state.stage === 'order_reveal' && state.activeEntranceCustomerId === customer.id) {
            transitionStage('cookable');
          }
        }
      }
    }
  }

  function tick(rawDt) {
    const dt = Math.max(0, Math.min(0.25, rawDt));
    if (state.noticeTimer > 0) state.noticeTimer = Math.max(0, state.noticeTimer - dt);
    if (state.blockedFlashTimer > 0) {
      state.blockedFlashTimer = Math.max(0, state.blockedFlashTimer - dt);
      if (state.blockedFlashTimer === 0) state.blockedIngredientId = null;
    }
    if (state.transitionBannerTimer > 0) {
      state.transitionBannerTimer = Math.max(0, state.transitionBannerTimer - dt);
    }
    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].t += dt;
      if (state.popups[i].t >= 1.1) state.popups.splice(i, 1);
    }

    if (state.phase !== 'playing') return;

    // 演出阶段（intro / customer_walk_in / order_reveal）绝不消耗任何倒计时与顾客耐心
    if (state.stage === 'intro') return;

    for (const c of state.customers) {
      advanceCustomerEntrance(c, dt);
    }

    if (state.stage !== 'cookable') return;

    if (state.timerIntroBannerTimer > 0) {
      state.timerIntroBannerTimer = Math.max(0, state.timerIntroBannerTimer - dt);
    }

    // 倒计时渐进引入：教学关第 1、2 单不计时也不触发超时；第 3 单起及正式关正常倒计时
    if (state.timerVisible) {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
    }

    // 更新砂锅煮制 / 沸腾黄金窗口 / 糊锅复位
    for (const pot of state.pots) {
      if (pot.flashTimer > 0) pot.flashTimer = Math.max(0, pot.flashTimer - dt);
      if (!pot.unlocked) continue;
      if (pot.stage === 'cooking') {
        pot.cookTimer += dt;
        if (pot.cookTimer >= pot.cookDuration) {
          pot.stage = 'boiling';
          pot.boilTimer = pot.boilWindow;
          pushPopup('沸腾了! 快出锅!', '#ffd166', pot.id);
          setNotice((pot.id + 1) + '号锅沸腾了！趁热交付给顾客！', 'good');
        }
      } else if (pot.stage === 'boiling') {
        pot.boilTimer -= dt;
        if (pot.boilTimer <= 0) {
          pot.stage = 'burnt';
          pot.boilTimer = 0;
          pot.burntResetTimer = BURNT_RESET_DELAY;
          state.burntCount += 1;
          state.failedCount += 1;
          state.consecutiveFails += 1;
          state.levelLoss += BURN_LOSS;
          state.ledger.push({ type: 'burn', amount: -BURN_LOSS, potId: pot.id });
          recomputeCoins();
          pushPopup('糊锅了! -¥' + BURN_LOSS, '#ff4757', pot.id);
          setNotice((pot.id + 1) + '号锅煮过头糊锅了！扣除金币 ¥' + BURN_LOSS, 'bad', 3);
        }
      } else if (pot.stage === 'burnt') {
        pot.burntResetTimer -= dt;
        if (pot.burntResetTimer <= 0) {
          resetPot(pot);
        }
      }
    }

    // 更新顾客耐心与超时离店（未引入倒计时的教学单、或尚未完成入店演出的客人不扣耐心）
    if (state.timerVisible) {
      for (let i = state.customers.length - 1; i >= 0; i--) {
        const c = state.customers[i];
        if (c.entrance && c.entrance.stage !== 'cookable') continue;
        c.patience -= dt;
        if (c.patience <= 0) {
          state.customers.splice(i, 1);
          state.angryLeaves += 1;
          state.failedCount += 1;
          state.consecutiveFails += 1;
          state.levelLoss += LEAVE_LOSS;
          state.ledger.push({ type: 'leave', amount: -LEAVE_LOSS, customerId: c.id });
          state.timeoutEvents.push({
            type: 'customer_timeout',
            level: state.level,
            orderNumber: c.order?.orderNumber || state.servedCount + 1,
            customerId: c.id,
          });
          recomputeCoins();
          pushPopup(c.name + '气走 -¥' + LEAVE_LOSS, '#ff4757', state.selectedPotId);
          setNotice(c.name + ' 等不及气走了！扣除金币 ¥' + LEAVE_LOSS, 'bad', 3);
          if (state.selectedCustomerId === c.id) {
            state.selectedCustomerId = state.customers[0] ? state.customers[0].id : null;
          }
          if (state.customers.length === 0) {
            state.spawnTimer = Math.min(state.spawnTimer, 0.8);
          }
        }
      }
    }

    // 顾客来客（教学关 queueCap === 1 串行：上一位离店/出餐后下一位才来；正式关多客排队）
    const cfg = currentConfig();
    const cap = state.queueCap || MAX_QUEUE;
    const isL1Tutorial = state.level === 1 && state.isTutorial;
    const underCap = isL1Tutorial
      ? state.servedCount < (state.autoOrderCap || TUTORIAL_ORDER_SEQUENCE.length)
      : (!state.autoOrderCap || state.autoSpawnedCount < state.autoOrderCap);
    if (state.customers.length < cap && underCap) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        if (spawnCustomer()) state.autoSpawnedCount += 1;
        state.spawnTimer = cfg.spawnInterval * (0.85 + rng() * 0.3);
      }
    }

    // 结束条件：连续失误达上限 OR 损失超上限 OR 第1关教学单全部出完 OR 营业时间到
    if (checkImmediateFailure()) return;
    if (
      state.autoOrderCap > 0 &&
      state.servedCount >= state.autoOrderCap &&
      state.customers.length === 0 &&
      state.pots.every((p) => !p.unlocked || p.stage === 'empty')
    ) {
      finishLevel('tutorial_complete');
      return;
    }
    if (state.timerVisible && state.timeLeft <= 0) {
      state.timeoutEvents.push({
        type: 'level_timeout',
        level: state.level,
        orderNumber: state.tutorialOrderNumber,
      });
      finishLevel('time_up');
    }
  }

  // 第 1 关教学关分步引导（每步聚光高亮实物 + 大字气泡短句 + 持续轻微抖动；演出期隐藏）
  function getTutorialGuide() {
    if (state.phase !== 'playing' || state.stage !== 'cookable' || !state.isTutorial || state.level !== 1) return null;
    const orderNum = state.tutorialOrderNumber || (state.servedCount + 1);
    const unlocked = state.pots.filter((p) => p.unlocked);
    const boiling = unlocked.find((p) => p.stage === 'boiling');
    if (boiling) {
      return {
        step: 'serve',
        stepNumber: 6,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'bowl',
        potId: boiling.id,
        bubbleText: '煮沸啦！点出餐碗',
        hint: '第6步：' + (boiling.id + 1) + '号锅沸腾了！点「出餐碗」趁热出餐',
      };
    }
    const spoiled = unlocked.find((p) => p.stage === 'spoiled');
    if (spoiled) {
      return {
        step: 'trash',
        stepNumber: 0,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'trash',
        potId: spoiled.id,
        bubbleText: '点垃圾桶清理重做',
        hint: '提示：做错的餐请点「垃圾桶」清理后重做（教学关无失败惩罚）',
      };
    }
    const busyIds = new Set(
      unlocked
        .filter((p) => p.stage !== 'empty' && p.stage !== 'spoiled' && p.stage !== 'burnt' && p.targetCustomerId)
        .map((p) => p.targetCustomerId)
    );
    const hasUnboundCustomer = state.customers.some((c) => !busyIds.has(c.id));
    const pot = unlocked.find((p) => p.id === state.selectedPotId && (p.stage === 'seasoning' || p.stage === 'broth'))
      || unlocked.find((p) => p.stage === 'seasoning')
      || unlocked.find((p) => p.stage === 'broth')
      || (hasUnboundCustomer ? unlocked.find((p) => p.stage === 'empty') : null);
    if (!pot) {
      const cooking = unlocked.find((p) => p.stage === 'cooking');
      if (cooking) {
        return {
          step: 'wait_boil',
          stepNumber: 5,
          orderNumber: orderNum,
          targetType: 'pot',
          targetId: cooking.id,
          potId: cooking.id,
          bubbleText: '猛火煮沸中稍等',
          hint: '正在猛火熬煮 ' + (cooking.id + 1) + ' 号锅，稍等沸腾即可出餐！',
        };
      }
      if (state.customers.length === 0) return null;
      const fallbackEmpty = unlocked.find((p) => p.stage === 'empty');
      if (!fallbackEmpty) return null;
      return {
        step: 'water',
        stepNumber: 1,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'water',
        potId: fallbackEmpty.id,
        bubbleText: '点这里加汤水',
        hint: '第1步：直接点下方「加汤水」，自动加进 ' + (fallbackEmpty.id + 1) + ' 号空锅',
      };
    }

    if (pot.stage === 'empty') {
      return {
        step: 'water',
        stepNumber: 1,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'water',
        potId: pot.id,
        bubbleText: '点这里加汤水',
        hint: '第1步：直接点下方「加汤水」，自动加进 ' + (pot.id + 1) + ' 号空锅',
      };
    }
    if (pot.stage === 'broth') {
      return {
        step: 'noodles',
        stepNumber: 2,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'noodles',
        potId: pot.id,
        bubbleText: '点这里加米粉',
        hint: '第2步：点下方「加米粉」，自动放进 ' + (pot.id + 1) + ' 号锅',
      };
    }
    if (pot.stage === 'seasoning' && pot.order) {
      if (pot.subStep === 'base') {
        const nextBase = pot.order.baseRequired.find((id) => !pot.added.includes(id));
        if (nextBase) {
          const name = INGREDIENT_MAP[nextBase].name;
          return {
            step: 'base',
            stepNumber: 3,
            orderNumber: orderNum,
            targetType: 'ingredient',
            targetId: nextBase,
            potId: pot.id,
            bubbleText: '点「' + name + '」加料',
            hint: pot.order.avoid.length > 0
              ? ('第3步：点上方「' + name + '」加底料（红叉忌口不要点）')
              : ('第3步：点上方「' + name + '」碟加基础底料'),
          };
        }
      }
      if (pot.subStep === 'extra') {
        const nextExtra = pot.order.extras.find((id) => !pot.added.includes(id));
        if (nextExtra) {
          const name = INGREDIENT_MAP[nextExtra].name;
          return {
            step: 'extra',
            stepNumber: 3,
            orderNumber: orderNum,
            targetType: 'ingredient',
            targetId: nextExtra,
            potId: pot.id,
            bubbleText: '点加菜「' + name + '」',
            hint: '第3步：点上方「' + name + '」碟加顾客点的配菜',
          };
        }
      }
      const nextGarnish = pot.order.garnishRequired.find((id) => !pot.added.includes(id));
      if (nextGarnish) {
        const name = INGREDIENT_MAP[nextGarnish].name;
        return {
          step: 'finish',
          stepNumber: 4,
          orderNumber: orderNum,
          targetType: 'ingredient',
          targetId: nextGarnish,
          potId: pot.id,
          bubbleText: '点「' + name + '」加佐料',
          hint: '第4步：点上方「' + name + '」碟加佐料',
        };
      }
      if (pot.chiliSpoons < pot.order.spice) {
        return {
          step: 'chili',
          stepNumber: 4,
          orderNumber: orderNum,
          targetType: 'ingredient',
          targetId: 'chili',
          potId: pot.id,
          bubbleText: '点辣椒油加' + pot.order.spice + '勺',
          hint: '第4步：点「辣椒油」碟（还需 ' + (pot.order.spice - pot.chiliSpoons) + ' 勺，此单要 ' + pot.order.spice + ' 勺）',
        };
      }
      return {
        step: 'cook',
        stepNumber: 5,
        orderNumber: orderNum,
        targetType: 'action',
        targetId: 'cook',
        potId: pot.id,
        bubbleText: '点这里开火煮',
        hint: '第5步：配料齐了！点「开火煮」熬煮沸腾',
      };
    }
    const cooking = unlocked.find((p) => p.stage === 'cooking');
    if (cooking) {
      return {
        step: 'wait_boil',
        stepNumber: 5,
        orderNumber: orderNum,
        targetType: 'pot',
        targetId: cooking.id,
        potId: cooking.id,
        bubbleText: '猛火煮沸中稍等',
        hint: '正在猛火熬煮 ' + (cooking.id + 1) + ' 号锅，稍等沸腾即可出餐！',
      };
    }
    return null;
  }

  function getIngredientStatus(ingredientId, potId = state.selectedPotId) {
    const pot = state.pots[potId];
    const order = getActiveOrder(potId);
    const info = INGREDIENT_MAP[ingredientId];
    const unlocked = isIngredientUnlocked(ingredientId);
    const locked = !unlocked;
    const unlockPrice = info ? (info.unlockPrice || 0) : 0;
    const canUnlock = locked && state.coins >= unlockPrice;
    const tutorial = isTutorialLevel();
    const avoided = Boolean(unlocked && order && order.avoid.includes(ingredientId));
    const avoidWarning = unlocked && tutorial && avoided;
    const disabled = locked || avoidWarning;
    const added = Boolean(pot && pot.added.includes(ingredientId));
    const count = pot ? (pot.counts[ingredientId] || 0) : 0;

    let rawNeeded = false;
    if (unlocked && order && !avoided && pot && pot.stage === 'seasoning') {
      if (pot.subStep === 'base' && order.baseRequired.includes(ingredientId) && !added) rawNeeded = true;
      else if (pot.subStep === 'extra' && order.extras.includes(ingredientId) && !added) rawNeeded = true;
      else if (pot.subStep === 'finish') {
        if (ingredientId === 'chili' && pot.chiliSpoons < order.spice) rawNeeded = true;
        if (order.garnishRequired.includes(ingredientId) && !added) rawNeeded = true;
      }
    } else if (unlocked && order && !avoided && (!pot || pot.stage === 'empty' || pot.stage === 'broth')) {
      if (order.extras.includes(ingredientId)) rawNeeded = true;
    }

    // 正式关不给任何提示：不显示忌口警示、不显示待加高亮、不提示辣椒油目标勺数
    const needed = unlocked && tutorial && rawNeeded;
    const showSpiceTarget = unlocked && tutorial && Boolean(info?.isChili && order && order.spice > 0);
    const targetSpice = showSpiceTarget ? order.spice : null;
    const spiceHint = showSpiceTarget ? ('此单要 ' + order.spice + ' 勺') : '';

    return {
      id: ingredientId,
      isTutorial: tutorial,
      unlocked,
      locked,
      unlockPrice,
      unlockLevel: info ? (info.unlockLevel || 1) : 1,
      canUnlock,
      avoided,
      avoidWarning,
      disabled,
      blockedFlash: state.blockedIngredientId === ingredientId && state.blockedFlashTimer > 0,
      added,
      count,
      needed,
      isChili: Boolean(info?.isChili),
      showSpiceTarget,
      targetSpice,
      spiceHint,
      chiliSpoons: pot ? pot.chiliSpoons : 0,
    };
  }

  function snapshot() {
    const failed = state.phase === 'settlement' && Boolean(state.settlement?.failed);
    return {
      coins: failed ? state.shiftStartCoins : state.coins,
      potsUnlocked: failed ? state.shiftStartPotsUnlocked : state.potsUnlocked,
      unlockedIngredients: failed ? [...state.shiftStartUnlockedIngredients] : [...state.unlockedIngredients],
      level: state.level,
      bestRevenue: state.bestRevenue,
      introSeen: Boolean(state.introSeen),
    };
  }

  function restore(data) {
    if (!data || typeof data !== 'object') throw new Error('无效云存档');
    if (!Number.isSafeInteger(data.coins) || data.coins < 0) throw new Error('无效金币');
    if (!Number.isSafeInteger(data.potsUnlocked) || data.potsUnlocked < INITIAL_POTS || data.potsUnlocked > MAX_POTS) {
      throw new Error('无效锅数');
    }
    if (!Number.isSafeInteger(data.level) || data.level < 1) throw new Error('无效关卡');
    if (data.introSeen === true) {
      state.introSeen = true;
      if (state.stage === 'intro') {
        transitionStage('customer_walk_in');
      }
    }
    if (data.coins > state.coins) {
      state.coins = data.coins;
      if (state.phase === 'playing' && state.levelRevenue === 0 && state.levelLoss === 0) {
        state.shiftStartCoins = data.coins;
      }
    }
    if (data.potsUnlocked > state.potsUnlocked) {
      state.potsUnlocked = data.potsUnlocked;
      state.shiftStartPotsUnlocked = Math.max(state.shiftStartPotsUnlocked, data.potsUnlocked);
      for (let i = 0; i < state.potsUnlocked; i++) state.pots[i].unlocked = true;
    }
    if (Array.isArray(data.unlockedIngredients)) {
      const merged = new Set(state.unlockedIngredients);
      for (const id of data.unlockedIngredients) {
        if (INGREDIENT_MAP[id]) merged.add(id);
      }
      state.unlockedIngredients = [...merged];
      if (state.phase === 'playing' && state.shiftSpentOnIngredients === 0) {
        state.shiftStartUnlockedIngredients = [...state.unlockedIngredients];
      }
    }
    if (data.bestRevenue && Number.isSafeInteger(data.bestRevenue) && data.bestRevenue > state.bestRevenue) {
      state.bestRevenue = data.bestRevenue;
    }
  }

  function setLevels(customLevels) {
    if (Array.isArray(customLevels) && customLevels.length) {
      levels = customLevels;
      const cfg = currentConfig();
      state.isTutorial = Boolean(cfg.tutorial);
      state.noFailPenalty = Boolean(cfg.noFailPenalty);
      state.queueCap = cfg.queueCap || (cfg.tutorial ? 1 : MAX_QUEUE);
      state.autoOrderCap = cfg.autoOrderCap || 0;
      state.maxLoss = cfg.maxLoss;
      state.targetServed = cfg.targetServed;
      state.minNetCoins = cfg.minNetCoins;
    }
  }

  startLevel(options.initialLevel || 1);

  return {
    state,
    transitionStage,
    advanceIntro,
    skipIntro,
    enterDetailScene,
    canCook,
    startLevel,
    startNextLevel,
    retryLevel,
    finishLevel,
    selectPot,
    selectCustomer,
    buyPot,
    unlockIngredient,
    isIngredientUnlocked,
    getUnlockedPots,
    getNextShopIngredient,
    getUnlockedIngredients,
    getAvailableIngredients,
    getVisibleIngredients,
    getTutorialUnlockedIngredients,
    findAutoPot,
    getTutorialGuide,
    addWater,
    addNoodles,
    addIngredient,
    startCook,
    servePot,
    trashPot,
    spawnCustomer,
    tick,
    isTutorialLevel,
    getActiveOrder,
    getIngredientStatus,
    nextPotPrice,
    snapshot,
    restore,
    setLevels,
  };
}
