# REPORT · 车道 2 验收报告（SPEC 第五节之四：教学警示 / 正式关无提示 / 全失误扣币 / 失败重闯）

- **执行模型档位**：Gemini 4 Neon (High)
- **CLI / SDK 版本**：`douyin-interact-bridge-cli` v1.2.0 / SDK 3.0.0
- **工程目录**：`/Users/wangyuting/dev/luosifen-shop`
- **注**：模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准。

---

## 一、本轮改动清单（完整覆盖 SPEC 第五节之四）

1. **教学关（第 1 ~ 2 关）禁用警示 + 辣度目标提示 + 结束过渡说明**：
   - `kitchen.js` 新增 `TUTORIAL_LEVELS = 2` 与 `TUTORIAL_END_NOTICE = '教学关结束：我看不到提示了！后面没有提示了，靠你自己看订单'`，并在 `detail/assets/levels.json` 与 `DEFAULT_LEVELS` 同步声明每关的 `tutorial`、`maxLoss`、`targetServed`、`minNetCoins`。
   - **忌口按钮禁用 + 红叉警示态**：第 1~2 关订单要求「不要香菜 / 不要葱 / 不要酸笋 / 不要花生 / 不要木耳」时，`getIngredientStatus()` 返回 `avoidWarning: true, disabled: true`；`renderer.js` 绘成灰化底色 + 低透明图标 + 红框 + 醒目红叉 `✕` + `禁加`角标 + `不要加·禁`底字。
   - **点击拦截不加料**：教学关点击忌口按钮由 `addIngredient()` 直接拦截（返回 `{ ok: false, blocked: true, tutorialProtected: true, spoiled: false, reason: 'tutorial_avoid_blocked' }`），不加入锅中、不判废，并触发按钮红闪、锅上飘字 `顾客不要X!` 与底部指引条明确提示 `教学提示：顾客不要「X」，按钮已禁用未加料！`。
   - **辣度目标勺数提示**：教学关辣椒油按钮显示 `此单要 X 勺`、`已加/目标勺` 与红圈目标点数，顶部 HUD 显示绿底 `第X关·教学`。
   - **教学关结束过渡说明**：第 2 关通关结算页醒目展示过渡提示卡「教学关结束：我看不到提示了！后面没有提示了，靠你自己看订单」，进入第 3 关开局指引条再次提示该句。
2. **正式关（第 3 关起）零提示与误加即判错**：
   - `getIngredientStatus()` 在正式关固定返回 `avoidWarning: false, disabled: false, needed: false, showSpiceTarget: false, targetSpice: null, spiceHint: ''`。
   - 忌口按钮恢复完全正常的配料外观，必配/加菜取消 `待加` 高亮，辣椒油仅显示当前锅内已加勺数（`已加X勺`），锅底与「开火煮」按钮同样不泄露目标辣度；顶部 HUD 切换为红底 `第X关·正式`。
   - 正式关点击忌口按钮会实际加料并立刻将锅判废（`stage = 'spoiled', reason = 'avoided'`），不可开煮/交付，只能丢进垃圾桶并扣除金币。
3. **做错即扣金币（三类失误全扣）**：
   - `TRASH_LOSS = 12`（丢垃圾桶 -¥12）、`BURN_LOSS = 12`（沸腾超时糊锅 -¥12）、`LEAVE_LOSS = 10`（顾客耐心耗尽气走 -¥10）全部实时扣减金币并写入 `ledger` 与 `levelLoss`，与关卡结算严格对账。
4. **经营失败条件与不可绕过的重闯机制**：
   - 失败判定：连续失误达 3 次（`too_many_fails`）、本关损失达上限（教学关 ¥48 / 正式关 ¥36，`loss_limit`）、或打烊时未达完成单数/净赚目标（`target_not_met`）。
   - 失败结算页切换红色主题，隐藏/移除「买新锅」与「下一关」，仅保留全宽 **`重闯本关`** 按钮（`layout.js` 新增 `settlement.retryLevelBtn` 并纳入安全区与 88×88 校验）。
   - 规则层硬拦截：失败结算态下 `startNextLevel()`、`startLevel(其他关卡)`、`buyPot()` 均返回 `level_failed_must_retry`，无法跳过或靠买锅绕过；`snapshot()` 保留开局检查点。
   - 点击 `重闯本关`（`retryLevel()`）将金币 `coins`、砂锅数 `potsUnlocked`（含关内买锅回滚）与本关所有营业进度严格复位至关卡开始值。
5. **设计文档与自动化测试补全**：
   - 更新 `docs/DESIGN.md`（第三节详述教学关数、警示形态、正式关零提示、全失误扣币、失败条件、防绕过与重闯复位理由）。
   - 扩充 `test/kitchen.test.js`、`test/layout.test.js`、`test/browser.test.js`（新增教学关/正式关/三类扣币/三类失败重闯/浏览器真实触控与视觉对比断言）。

---

## 二、机器验收真实输出

### 1. `douyin-interact-bridge-cli check . --json`
命令：
```bash
env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check . --json > /tmp/lsf-lane2-chk.json 2>/tmp/lsf-lane2-chk.err
```
结果（退出码 `0`）：
- `ok`: `true`
- `errors`: `[]`（0 条错误）
- `warnings`: 5 条（与车道 1 一致，均为官方适配层静态提示：`api.escape` ×4、`api.ignored` ×1）
- `language_compatibility.status`: `"passed"`，`findings`: `[]`
- `container.status`: `"passed"`
- 产物体积：`zip_bytes = 176980`（177 KB），`main.unpacked_bytes = 417941`，`subpackages[detail].unpacked_bytes = 27409`

### 2. 双 DPR 无头模拟器自检（`web-preview.sh selftest --dpr both`）
- **Feed 启动 + Feed→Detail→Feed→Detail 往返**（`/tmp/lsf-lane2-selftest-feed.json`，退出码 `0`）：
  - `ok: true`, `errors: []`, `startup: "passed"`, `round_trip: "passed"`
  - `acceptance`: `entry_started: true`, `screen_painted: true`, `animation_frame_observed: true`, `detail_requested: true`, `detail_delivered: true`
  - 双 DPR 视觉一致性：`feed-init` (`mean_diff: 0.0005`)、`detail` (`mean_diff: 0.0029`)、`feed-return` (`mean_diff: 0.0005`)、`reenter-detail` (`mean_diff: 0.0029`)，全部 `dpr_layout_mismatch: false`
  - 像素门禁：`feed`（`non_black_ratio: 1, luma_mean: 197.7, luma_std: 58.7`）、`detail`（`non_black_ratio: 1, luma_mean: 197.6, luma_std: 70.4`）
- **独立详情页冷启动**（`/tmp/lsf-lane2-selftest-detail.json`，退出码 `0`）：
  - `ok: true`, `errors: []`, `startup: "passed"`
  - 双 DPR 视觉一致性：`detail` (`mean_diff: 0.0009, dpr_layout_mismatch: false`)
  - 像素门禁：`non_black_ratio: 1, luma_mean: 197.3, luma_std: 70.7`

### 3. `npm test`（`node --test`，16 / 16 全部通过）
```text
✔ dev-only 浏览器入口（Feed / 教学关 / 正式关 / 失败重闯）视觉对比与触控验收 (7321.223ms)
ℹ Feed 画布: 720x1560, 非底色占比 44.1%, 色桶 155
ℹ Detail 教学关 DPR=1: 360x780, 非底色占比 52.9%, 色桶 372
ℹ Detail 教学关 DPR=2: 720x1560, 非底色占比 52.9%, 色桶 420
✔ 开局 2 锅、上限 6 锅、买锅扣金币且金币不足时拦截
✔ 加料顺序：正确顺序可推进，错序/跳步被拦截
✔ 辣度勺数映射：微辣 1 / 中辣 2 / 重辣 3，写错勺数判该单失败且只能丢垃圾桶
✔ 教学关（1~2关）忌口键禁用+红叉警示且点击不加料，辣度给目标勺数提示，结束给过渡说明
✔ 正式关（≥3关）无任何提示：同一忌口键恢复正常态可加料，加错判做错→只能丢垃圾桶+扣金币
✔ 做错即扣金币：丢垃圾桶、糊锅、顾客耐心耗尽离店全部扣金币且账本一致
✔ 经营失败（连续失误/损失超上限/未达标）出现重闯本关，无法跳过与靠买锅绕过，重闯复位金币与进度
✔ 顾客随机出现与排队上限、耐心耗尽离店、状态复位不死锁
✔ 关卡结算对账（收入-损失=净赚，与逐单累加一致）、结算买锅与进下一关不死锁
✔ 配料目录完整覆盖柳州螺蛳粉核心配料与加菜
✔ Feed 场景命中区 ≥ 88×88、互不重叠、全在 safeArea 内
✔ 详情页所有命中区（顾客卡/6口锅/操作栏/垃圾桶/13个配料按钮）≥ 88×88、互不重叠、全在 safeArea 内
✔ safeBox 正确避开右侧与底部 avoidAreas
✔ 业务源码零外链资源（http(s):// 只允许出现在平台 SDK）
✔ 检查 CLI 生成产物的离线资源与平台入口
ℹ tests 16 | pass 16 | fail 0
```

### 4. 离线资源外链自查
除平台 SDK 自身归档端点外零外链命中：
```text
./douyin-interact-bridge-sdk.js:603:    var endpoint = "https://webcast.amemv.com/webcast/game/ai_game_common/open/archive/";
```

---

## 三、截图对比自查（教学关 vs 正式关 vs 失败结算页）

全部截图已逐张人工/视觉核验：

| 场景 | 截图路径 | 关键视觉自查结论 |
|---|---|---|
| **教学关第 1 关（开局）** | `/tmp/lsf-shots/tutorial-level1.png` | 顶部绿底 `第1关·教学`；订单「不要香菜」对应的香菜按钮呈灰底 + 红色大叉 + `禁加`角标 + `不要加·禁`；点单加菜「鸭掌」带 `待加`高亮；辣椒油显示 `此单要 2 勺` 与 `0/2勺` 红圈目标点。 |
| **教学关点击忌口拦截** | `/tmp/lsf-shots/tutorial-blocked.png` | 加汤加粉后点击禁用的香菜键：香菜键红闪、锅上飘字 `顾客不要香菜!`、底部橙条提示 `教学提示：顾客不要「香菜」，按钮已禁用未加料！`，1 号锅仍保持正常 `①加必配底料` 未报废。 |
| **正式关第 3 关（零提示对比）** | `/tmp/lsf-shots/formal-level3.png` | 顶部红底 `第3关·正式`；订单「不要花生」对应的花生按钮**完全恢复正常白色外观**（无灰底/红叉/禁加）；加菜无 `待加` 提示；辣椒油仅显示 `+1勺/点` 与 `已加0勺`（无目标勺数）；底部提示「教学关结束：我看不到提示了！后面没有提示了，靠你自己看订单」。 |
| **经营失败结算页** | `/tmp/lsf-shots/failed-settlement.png` | 红框 `第 3 关 · 经营失败`，标明失败原因（连续失误达上限）、收支与失误明细（`-¥36`）、防绕过说明，底部仅显示全宽红底 `重闯本关` 按钮，无买锅/下一关入口，排版舒展零重叠。 |
| **抖音模拟器 Detail（DPR 2）** | `/tmp/lsf-lane2-preview-detail/dpr-2-detail-init-2518782788.png` | 在窄安全区（避让右侧 44pt 个人热区与声音开关）下，新版 4 槽 HUD、忌口红叉禁用键与辣椒油目标勺数均无重叠与截断。 |
| **抖音模拟器 Feed（DPR 2）** | `/tmp/lsf-lane2-preview-feed/dpr-2-feed-init-3970375847.png` | Feed 首屏完整、安全区合规、独立单击可推进试煮。 |

---

## 四、已知待补项（后续车道可选）

1. **中文字体子集全量重裁**：当前沿用模板自带 `fonts/NotoSansSC-Subset.ttf`，上架抖音安卓真机前需按完整文案重裁全字集 TTF 子集，避免老旧安卓机型缺字方框。
2. **离线音效**：可按 `resources.md` 离线烘焙 44.1 kHz MP3 音效接入加料、沸腾、拦截提示与结算反馈。
3. **真机实测**：模拟器通过不等同真机通过，提交投稿前仍需在真机核验触摸手感、安全区与云存档行为。
