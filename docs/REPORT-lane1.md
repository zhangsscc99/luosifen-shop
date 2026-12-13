# REPORT · 车道 1 验收报告（《螺蛳粉小店》第一版可玩）

- **执行模型档位**：Gemini 4 Neon (High)
- **CLI / SDK 版本**：`douyin-interact-bridge-cli` v1.2.0 / SDK 3.0.0
- **工程目录**：`/Users/wangyuting/dev/luosifen-shop`
- **本地常驻预览入口**：`http://127.0.0.1:52108/#cli=http%3A%2F%2F127.0.0.1%3A52109%2F__sim%2Fsession%2F1b6edc5322e1267ed850c3efde0ea57e532fc75e4b1ce942%2F&scene=feed`（注：模拟器和抖音真机的能力尚未完全对齐，预览结果仅供参考，实际效果以真机为准）

---

## 一、核心实现清单

- **双场景独立拆分**：`scenes/feed.js`（Feed 独立单击 5 步试煮体验，无弹窗/无自建跳详情按钮/严守 `safeArea`）与 `scenes/detail.js`（分包预加载，承载完整经营玩法），共用 `kitchen.js` 状态、`layout.js` 版式、`renderer.js` 矢量绘制、`safe-box.js` 与 `tap.js`。
- **完整玩法闭环**：
  - 开局 **2 口砂锅**，上限 **6 口**，通过金币购买新锅（¥60 / ¥110 / ¥180 / ¥260），金币不足或满 6 锅时拦截。
  - 严格按序煮制：`加汤水 → 加米粉 → ① 必配底料 → ② 点单加菜 → ③ 佐料与辣油（微辣1勺/中辣2勺/重辣3勺）→ 开火煮 → 沸腾黄金窗口交付`，跳步拦截并实时提示；超窗糊锅记损并自动复位防死锁。
  - **错误餐与垃圾桶（SPEC 五之二）**：误加忌口、加错配菜、辣度超勺或少勺强行开煮均判做错（`spoiled`），不可强行交付给顾客，**只能丢垃圾桶**并扣除损失（¥12/次），损失计入当关账本且钱包金币不出现负数。
  - **底部固定配料区（SPEC 五之三）**：常驻 3 组 13 键（必配：酸笋/木耳/腐竹/花生/酸豆角；加菜：螺蛳肉/猪脚/鸭掌/青菜/卤蛋；佐料与辣油：葱花/香菜/辣椒油），所有配料键均 ≥ 88×88 且与锅具零重叠；「不要 X」时 X 键呈灰化 + 红色大叉警示态，误加立即判错；辣椒油连点控勺并实时展示 `已加/目标勺数`。
  - **每关营业金币结算**：时间到或连续 5 次失误进入画布内结算页，列出本关收入、垃圾桶与糊锅损失、净赚（`收入 - 损失`）、完成单数、准确率，支持结算后直接买锅并进入下一关，转场状态完全复位。
- **容器与离线合规**：同步 `dy.deferFeedReady()`，生命周期仅注册 `dy.onLifecycleChange`，坐标走 `pointer-coordinates.js`，`?scene=detail` / `#detail` 仅在非宿主浏览器生效。

---

## 二、机器验收真实输出

### 1. `douyin-interact-bridge-cli check . --json`
命令：
```bash
cd ~/dev/luosifen-shop && env -u NODE_CHANNEL_FD ~/.local/bin/douyin-interact-bridge-cli check . --json > /tmp/lsf-chk.json 2>/tmp/lsf-chk.err
```
真实结果（退出码 `0`）：
```json
{
  "ok": true,
  "errors": [],
  "warnings": [
    {
      "rule": "api.escape",
      "file": "dy-web-chunks/index.js",
      "line": 281,
      "message": "document.createElement()：宿主对象跨函数传递，静态类型流未覆盖"
    },
    {
      "rule": "api.escape",
      "file": "dy-web-chunks/index.js",
      "line": 321,
      "message": "dy.getSafeArea().safeArea：宿主对象跨函数传递，静态类型流未覆盖"
    },
    {
      "rule": "api.ignored",
      "file": "dy-web-chunks/index.js",
      "line": 367,
      "message": "dy.vibrateShort：预览空实现不代表真机支持"
    },
    {
      "rule": "api.escape",
      "file": "dy-web-chunks/index.js",
      "line": 0,
      "message": "document.createElement().getContext()：宿主对象跨函数传递，静态类型流未覆盖"
    },
    {
      "rule": "api.escape",
      "file": "dy-web-chunks/index.js",
      "line": 532,
      "message": "dy：宿主对象跨函数传递，静态类型流未覆盖"
    }
  ],
  "package": {
    "zip_bytes": 173254,
    "main_unpacked": 406695,
    "sub_unpacked": 21481
  }
}
```
注：全部 5 条 warning 均为官方模板/适配层常见的静态分析提醒（`api.escape` / `api.ignored`），`errors` 为空；总 ZIP 体积仅 **173 KB**。

### 2. 无头模拟器自检（`web-preview.sh selftest`）
- **Feed 启动 + Feed→Detail→Feed→Detail 往返**（`/tmp/lsf-selftest-final-feed.json`，退出码 `0`）：
  - `ok: true`, `errors: []`, `startup: "passed"`, `round_trip: "passed"`
  - `acceptance`: `entry_started: true`, `screen_painted: true`, `animation_frame_observed: true`, `detail_requested: true`, `detail_delivered: true`
  - 像素门禁：`feed`（`non_black_ratio: 1, luma_mean: 197.7, luma_std: 58.7`）、`detail`（`non_black_ratio: 1, luma_mean: 197.1, luma_std: 71.5`）
- **独立详情页冷启动**（`/tmp/lsf-selftest-final-detail.json`，退出码 `0`）：
  - `ok: true`, `errors: []`, `startup: "passed"`
  - 像素门禁：`detail`（`non_black_ratio: 1, luma_mean: 197.4, luma_std: 71.1`）

### 3. `npm test`（`node --test`，14 / 14 全部通过）
```text
✔ dev-only 浏览器入口（/?scene=detail 与默认 Feed）画布非空像素占比与交互截图验收 (2537.44ms)
ℹ Feed 画布: 720x1560, 非底色占比 44.1%, 色桶 155
ℹ Detail DPR=1: 360x780, 非底色占比 53.4%, 色桶 342
ℹ Detail DPR=2: 720x1560, 非底色占比 52.6%, 色桶 376
✔ 开局 2 锅、上限 6 锅、买锅扣金币且金币不足时拦截
✔ 加料顺序：正确顺序可推进，错序/跳步被拦截
✔ 辣度勺数映射：微辣 1 / 中辣 2 / 重辣 3，写错勺数判该单失败且只能丢垃圾桶
✔ 忌口配料：「不要 X」时 X 处于警示禁用态，误加判该单失败且只能进垃圾桶扣损失
✔ 沸腾窗口：窗口内交付成功+金币；超窗糊锅失败，锅自动复位不死锁
✔ 顾客随机出现与排队上限、耐心耗尽离店、状态复位不死锁
✔ 关卡结算对账（收入-损失=净赚，与逐单累加一致）、结算买锅与进下一关不死锁
✔ 配料目录完整覆盖柳州螺蛳粉核心配料与加菜
✔ Feed 场景命中区 ≥ 88×88、互不重叠、全在 safeArea 内
✔ 详情页所有命中区（顾客卡/6口锅/操作栏/垃圾桶/13个配料按钮）≥ 88×88、互不重叠、全在 safeArea 内
✔ safeBox 正确避开右侧与底部 avoidAreas
✔ 业务源码零外链资源（http(s):// 只允许出现在平台 SDK）
✔ 检查 CLI 生成产物的离线资源与平台入口
ℹ tests 14 | pass 14 | fail 0
```

### 4. 外链自查（`grep -rn 'https\?://'`）
排除 `.git`、`.douyin-interact-bridge-cli`、`docs`、`fonts`、`test` 后，唯一命中为平台 SDK 自身归档端点：
```text
./douyin-interact-bridge-sdk.js:603:    var endpoint = "https://webcast.amemv.com/webcast/game/ai_game_common/open/archive/";
```

---

## 三、截图自查路径与巡检结论

全部截图均已逐张人工/视觉复核，确认在竖屏及抖音模拟器安全区中无文字重叠、无遮挡、一目了然：
- 抖音模拟器 Feed 首屏：`/tmp/lsf-preview-final-feed/dpr-1-feed-init-465045193.png`
- 抖音模拟器 Detail 冷启动（含真实右侧 44pt 热区与喇叭图标避让）：`/tmp/lsf-preview-final-detail/dpr-1-detail-init-1888958656.png`
- 浏览器 dev-only Feed（DPR 2）：`/tmp/lsf-shots/feed.png`
- 浏览器 dev-only `?scene=detail` 开局（DPR 1 / DPR 2）：`/tmp/lsf-shots/detail-dpr1.png`、`/tmp/lsf-shots/detail.png`
- 浏览器 dev-only `?scene=detail` 加汤加粉后实时配料指引状态：`/tmp/lsf-shots/detail-cooking.png`

自查期间发现并当场修复的 3 处视觉细节：
1. Feed 副标题与订单卡上沿偏紧 → 调整 `feedLayout` 留白与招牌高度。
2. 抖音详情页较窄 `safeArea`（约 584px 设计宽）下辣椒油按钮右侧勺数徽章轻压副标题 → 改为按按钮宽度自适应缩排并限定 `maxWidth`。
3. 连续快速点击加汤/加粉时同锅飘字重叠 → 改为按同锅队列垂直错开 `28px`。

---

## 四、已跑断言 vs 未覆盖项 / 遗留问题

### 已实测通过的断言
- SPEC 第四节全部机器验收项（开局 2 锅/上限 6 锅/买锅扣钱拦截、加料顺序跳步拦截、辣度 1/2/3 勺映射与错勺判废、忌口警示禁用与误加判废、沸腾窗口成功与超窗糊锅复位、顾客队列上限与耐心离店、错误餐只能进垃圾桶且扣损失、关卡结算逐单对账与买锅进下一关不死锁、全部命中区 ≥ 88×88 且互不重叠且在 `safeArea` 内、零外链、`?scene=detail` 非空像素占比与 DPR 1/2 截图、CLI `check` 零错误、`preview` Feed 往返与 Detail 冷启动）。

### 尚未覆盖 / 后续车道待补事项
1. **中文字体子集补齐（真机重点）**：当前沿用 CLI 模板自带的 `fonts/NotoSansSC-Subset.ttf`（仅 448 字形）；在 macOS Chrome/模拟器下依靠系统回退字体（PingFang SC）显示正常，但上架抖音安卓真机前需用完整版思源黑体（Noto Sans SC）离线重裁涵盖本游戏全部中文字符的 TTF 子集，以防个别机型缺字方框。
2. **完整 `--actions` 双 DPR 模拟器交互剧本与真机验收**：本轮已完成 `web-preview.sh selftest --scene feed`（往返）与 `--scene detail`（冷启动），以及 Chrome CDP 的双 DPR 交互验证；上传投稿前建议再补齐模拟器 `--actions` 双 DPR 用例并在真实安卓/iOS 抖音客户端验收手势、安全区与性能。
3. **离线音效**：首版暂未内置 MP3 音效（符合 SPEC 第三节允许），后续可在打包前离线烘焙 44.1 kHz MP3 接入。
