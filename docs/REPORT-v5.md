# REPORT-v5 · BRIEF-v5「先演再玩」开场介绍、客人入店过场、分步报单与真聚光修复验收报告

本报告对照 `docs/BRIEF-v5.md` 全部要求（开场介绍 + 客人入店过场 + 分步订单 reveal 与报单气泡 + 演出零计时与操作拦截 + v4 聚光压暗修复），记录每项功能的具体实现、实测机器验收数字、`docs/art-review-v5/` 7 张评审截图自查结论，以及 `douyin-interact-bridge-cli check` 与 `npm test` 35/35 全绿真实输出。

---

## 一、核心需求实现说明与实测数字

### 1. 显式四段式演出状态机（`intro → customer_walk_in → order_reveal → cookable`）
- **实现位置**：`kitchen.js`（`STAGES`、`STAGE_TRANSITIONS`、`transitionStage`、`advanceIntro`、`skipIntro`、`enterDetailScene`、`canCook`、`checkCookable`）。
- **核心约束**：
  - 首次进入详情页初始阶段为 `intro`；
  - `transitionStage(nextStage)` 严格校验迁移表，**禁止从 `intro` 直接跳到 `cookable` 或 `order_reveal`**（返回 `{ ok: false, blocked: true, reason: 'invalid_stage_transition' }`）；
  - 点击「跳过」或逐条点完「下一步 → 开始营业」均置位 `introSeen = true` 并迁移至 `customer_walk_in`（而非 `cookable`），经 `dy.saveArchive()` 持久化，再次进入详情页（同实例 Feed ↔ 详情切换 / 下一关 / 重闯 / 云档恢复）不再重播 `intro`。

### 2. 开场介绍（首次进详情页播一次，大字高对比气泡 + 安全区跳过按钮）
- **实现位置**：`kitchen.js`（`INTRO_STEPS`）、`layout.js`（`detailLayout().intro`）、`shop.js`（`drawIntroOverlay`）、`scenes/detail.js`。
- **内容与实测**：
  - 4 页简短开场：顶部实木店招「柳州螺蛳粉小店」+ 身份交代「你是这家螺蛳粉店的主厨！」+ 3 条玩法要点（加汤→加粉→按序配料→沸腾前出餐；每位客人先走来报单并注意忌口红叉和辣度；错餐丢垃圾桶 + 前两单不计时）；
  - **主文案实绘字号**：设计字号 `46px`（`0.064W`），390×844 浏览器实测 **`24.9 CSS px`**（≥ `390 × 0.06 = 23.4px`），暖奶白底 `#fffef2` + 深棕字 `#24110e` WCAG 对比度 **`17.83:1`**（≥ `4.5:1`）；
  - **跳过按钮命中区**：标准竖屏 `168 × 92`（在全部 5 组安全区快照下均 `≥ 88 × 88` 且严格落在 `safeArea` 内，与底部「下一步」按钮 `440 × 102` 零重叠）。

### 3. 客人入店过场与分步点单 Reveal + 报单气泡
- **实现位置**：`kitchen.js`（`PRESENTATION_CONFIG`、`getCustomerEntranceTiming`、`buildOrderRevealSteps`、`buildOrderCalloutText`、`advanceCustomerEntrance`）、`patrons.js`（`getCustomerDrawPose`、`character` 走路/挥手动画、`ticket` 分步绘制）、`shop.js`（`drawEntranceOverlay`）、`scenes/detail.js`。
- **实测数字**：
  - **入店走路位移与时长**：客人从右侧屏外（`startX = 816`）走至站位（1 号位 `targetX = 62.2`），水平总位移 **`753.8 设计 px`**（屏宽 `720` 的 **`104.7%` ≥ 20%**；全部 4 个客位位移 `324–754px = 45.0%–104.7% ≥ 20%`）；第 1 关首客时长 **`1.10s`**（0.8–1.5s，后续关卡/第 2 位起按设计缩短至 `0.95s / 0.85s / 0.65s`，全部 `≥ 0.6s`）；
  - **走路连续帧像素差异**：390×844 DPR2 实测 walk-in 期间 180ms 连续两帧全画布像素差异 **`8.75%`**（远超 `≥ 3%` 门槛）；期间不展示完整订单卡；
  - **站定抬手 + 分步 Reveal + 报单气泡**：站定后左手高举挥手示意（带金色招手弧线），订单卡与点单气泡按 `240ms / 220ms / 180ms / 160ms` 间隔（全部 **`≥ 150ms`**）分步出现（主诉求 → 辣度 / 红叉忌口 → 加菜 → 完整口语报单气泡，任意订单 `≥ 2` 步 reveal + 1 句报单气泡）；
  - **演出期全拦截与零计时消耗**：`intro / customer_walk_in / order_reveal` 阶段内 `addWater / addNoodles / addIngredient / startCook / servePot / trashPot` 全部返回 `blocked: true`（`reason: 'stage_blocked'`）并提示「先听听客人要什么！」；演出期间关卡倒计时 `timeLeft` 与顾客耐心 `patience` 扣减量严格为 **`0.00s`**，第 1、2 单进入 `cookable` 后仍保持不计时。

### 4. 修复 v4 遗留聚光问题（真正「目标亮、其余全屏压暗」）
- **实现位置**：`shop.js`（`SPOTLIGHT_STYLE`、`drawCutoutScrim`、`drawTutorialSpotlight`）。
- **改动要点**：将 v4 仅从 HUD 下方起遮 + 大块不透明黄底贴片改为从门额金边线（`y = max(8, hud.y - 58) ≈ 50`）以下**全屏 `'evenodd'` 镂空压暗**（`rgba(8, 4, 2, 0.76)`），覆盖顶部红白遮阳棚、HUD、顾客与全部非目标台面；单排配料碟槽自动收紧聚光孔紧贴瓷碟，孔内铺设半透明暖亮层（`rgba(255, 250, 214, 0.56)`）与呼吸金色双环。
- **实测数字（390×844 DPR2）**：
  - 步骤 1（加汤水）：目标区平均亮度 **`186.1`** vs 其余区域 **`41.7`**，亮度比 **`4.46×`**（≥ `1.6×`），顶部非目标区压暗至 **`49.1`**；
  - 步骤 3（酸笋碟）：目标区平均亮度 **`165.7`** vs 其余区域 **`40.8`**，亮度比 **`4.06×`**（≥ `1.6×`），同时保持 120ms 目标抖动差 **`31.8%–55.6%`**（≥ 3%）、静止区差 **`0.00%–0.02%`**（< 0.5%）。

---

## 二、`docs/art-review-v5/` 7 张截图清单与肉眼自查结论

全部 7 张截图由 `npm test` 通过 `?scene=detail` 在 390×844 DPR2 无头 Chrome 实拍生成并经逐张视觉复核：

| 截图文件 | 对应场景 | 自查结论 |
|---|---|---|
| `docs/art-review-v5/01-intro-opening.png` | 开场介绍首屏 | ✅ 顶部实木店招「柳州螺蛳粉小店」、右上角「跳过」大按钮清晰落在安全区内；中央大字高对比气泡「你是这家螺蛳粉店的主厨！/ 街角小店今天正式开业」（实绘 24.9 CSS px ≥ 23.4px）、配图与 4 步进度点居中醒目；底部「下一步」大按钮清晰无遮挡 |
| `docs/art-review-v5/02-customer-walk-in.png` | 客人走到一半 | ✅ 顾客阿明正从右侧步入街景中央，带脚步尘土、暖金跟随光圈与移动气泡「阿明 走过来了…」，此时完全不显示完整订单卡；台面柔和压暗并提示「先听听客人要什么…」；180ms 连续帧差实测 8.75% ≥ 3% |
| `docs/art-review-v5/03-order-reveal-mid.png` | 订单 reveal 中间态 | ✅ 阿明站定后在前景肩侧清晰抬手挥舞示意；竖长订单卡仅揭晓已 reveal 的「招牌原味」（尚未显示辣度），大字点单气泡仅出第 1 条「主单：招牌原味」，台面提示「阿明 正在点单，先听听客人要什么！」 |
| `docs/art-review-v5/04-order-callout-bubble.png` | 完整报单气泡 | ✅ 订单卡与点单气泡依次揭晓「主单：招牌原味」「辣度：不加辣」，底部弹出完整报单气泡「老板，来碗招牌原味螺蛳粉，不加辣！」，期间误触加汤水被安全拦截并提示「先听听客人要什么！」 |
| `docs/art-review-v5/05-spotlight-dim.png` | 真聚光全屏压暗（加汤水） | ✅ 从顶部门额金边线以下（含红白遮阳棚、HUD、顾客区、配料台、砂锅排与其他底部按钮）全屏压暗，仅「加汤水」在聚光镂空孔中暖亮突出（实测亮度比 4.46× ≥ 1.6×），绿色提示条切换回第 1 步指引，大字气泡「点这里加汤水」尖角对准目标 |
| `docs/art-review-v5/06-spotlight-dish-dim.png` | 真聚光全屏压暗（酸笋碟） | ✅ 聚光孔紧贴「酸笋」瓷碟并透出原木底纹，彻底消除 v4 遗留的巨型不透明垂直黄方贴片；其余全屏压暗（实测亮度比 4.06× ≥ 1.6×），1 号锅内已可见汤与米粉 |
| `docs/art-review-v5/07-reveal-avoid-redcross.png` | 带红叉忌口的报单气泡（第 2 关） | ✅ 阿明抬手招手清晰可见；HUD 倒计时 `160s` 在演出期间零扣减；点单气泡逐条展示「主单：招牌原味 · 中辣 2勺」+ 鲜明红圈红叉「✕ 忌口：不要木耳」+ 报单气泡「老板，来碗中辣螺蛳粉，不要木耳！」 |

---

## 三、机器验收真实输出

### 1. `douyin-interact-bridge-cli check . --json`
- 返回 `ok: true`，**`errors: []`（0 报错）**，`warningsCount: 5`（全部为既有 SDK 宿主对象传递/振动探测信息，零新增业务告警），产物体积 `16,407,526 bytes`（74 文件）。

### 2. `npm test`（35 / 35 全绿，0 失败，0 跳过；既有 32 条断言一条未删 + 新增 3 条 BRIEF-v5 专项测试）
- `BRIEF-v5 状态机与开场介绍：初始阶段是 intro、禁止 intro 直跳 cookable、intro 只播一次、跳过按钮 ≥88×88 在安全区内` — **PASS**
- `BRIEF-v5 客人入店过场与订单分步 reveal：位移≥屏宽20%、时长≥0.6s、分步≥2且间隔≥150ms、期间操作全拦截且不耗计时` — **PASS**
- `BRIEF-v5 先演再玩端到端验收（开场介绍只播一次、跳过按钮合规、walk-in 连续帧差≥3%、分步 reveal 与操作拦截、真聚光压暗≥1.6×、≥5张截图）` — **PASS**
  - `开场介绍主文案 CSS 字号 = 24.9px (≥23.4px)`
  - `walk-in 180ms 连续帧差 = 8.75% (≥3%), 水平总位移 = 753.8px, 时长 = 1.1s`
  - `真聚光(加汤水) 亮度比 = 4.46x (目标 186.1 vs 其余 41.7, 顶部压暗均亮 = 49.1)`
  - `真聚光(酸笋碟) 亮度比 = 4.06x (目标 165.7 vs 其余 40.8)`
- 全部 32 条既有测试（含 v3 2D 平涂主厨台、6 锅横排、上方配料、自动派锅 500 次压测、失败重闯、v4 放慢节奏、串行 5 单教学、第 3 单倒计时、聚光抖动、离线资源校验等）— **32 / 32 PASS**。
