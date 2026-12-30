# 意会图鉴 · Yihui Atlas

只可意会，现在也能言传。

意会图鉴是一款纯离线跨领域专业术语图鉴（动效、镜头、光线、构图、色彩、材质、绘画、动画、排版、代码、产品、AI 协作、声音、建筑与空间），当前词库收录 **440 个专业词条**（含 **438 组离线参考图与 60fps 交互式实时演示**，另有 `dogfooding`、`snorricam` 2 项按授权纪律诚实保持 `withheld` 纯文字态）。既可按分类浏览，也可用日常大白话反查专业词并改写提示词。

全端默认 **纯离线、零外网权限**：词库、参考图、序列图集、实时演示、CLI 与收藏均在本地运行，不上传任何数据。界面内原有的 **「给 AI 读」手动按钮（`#ai-read-btn` / `#ai-read-modal`）** 与选词篮保持完整保留。

## 支持的宿主与入口（统一版本 `v3.2.0`）

| 入口 / 宿主 | 接入形态 | 产物与说明 |
| --- | --- | --- |
| **反重力（Antigravity）** | MCP App 插件（侧边栏 + 全局入口 + 内联 + 内嵌技能） | `plugin.json` + `mcp_config.json` + `dist/` + `skills/yihui-atlas/` |
| **小花（Hana App v2）** | 原生离线卡片应用（0 外网权限 + 同包技能） | `hana-app/`（含自动同步的 `hana-app/skills/yihui-atlas/`） |
| **Alma 本地回环 Web** | 仅监听 `127.0.0.1` 的纯离线 Web 界面 + 严格离线 CSP | `alma-web/` + `adapters/alma/` |
| **便携离线 CLI（`yihui`）** | 零三方运行时依赖、复用真实 stdio MCP `dist/server.cjs` | `cli/`（见 [`cli/docs/AGENT_USAGE_ZH.md`](./cli/docs/AGENT_USAGE_ZH.md)） |
| **跨宿主改写技能** | 单真源标准 Agent Skill + 两层防注入安全 CLI 调用器 | `skills/yihui-atlas/` + `adapters/`（见 [`skills/yihui-atlas/SKILL.md`](./skills/yihui-atlas/SKILL.md)） |

## 本地开发、构建与打包

需要 Node.js 20+：

```bash
npm run build
npm run pack
```

`npm run build` 以当前仓库为唯一真源，同时生成并同步（不会自动覆盖本机已安装的桌面端应用或全局配置）：

- `dist/app.html` + `dist/server.cjs`：Antigravity MCP App 界面与单文件 stdio MCP Server
- `alma-web/`：Alma 纯离线本地回环 Web 服务（`127.0.0.1`）与静态资源
- `hana-app/`：小花 App v2 同步产物（词库、参考图、序列图集、可视化引擎、UI 适配器、第三方声明与 `hana-app/skills/yihui-atlas/`）

`npm run pack` 会在校验全部清单版本一致（`3.2.0`）后，在 `release/` 生成本地发行产物：

- `release/yihui-atlas-antigravity-v3.2.0.zip`（Antigravity 插件包）
- `release/app-yihui-atlas-3.2.0.zip` + `release/app-yihui-atlas-3.2.0.entry.json`（Hana App v2 离线包与清单）
- `release/yihui-atlas-alma-web-v3.2.0.zip`（Alma 纯离线本地回环包）
- `release/yihui-atlas-unified-v3.2.0.zip`（一体化本地汇总包：含三端包 + 便携 CLI + 单真源技能与适配器）

## 便携 CLI 与技能自检（无需全局安装）

```bash
# 直接调用便携离线 CLI（任意外部工作目录均可运行）
node cli/bin/yihui.mjs search 画面往前推进 --json
node cli/bin/yihui.mjs show whip-pan --json
node cli/bin/yihui.mjs list --status withheld --json
node cli/bin/yihui.mjs categories --non-empty --json

# 运行离线验收
npm run test:cli
npm run test:skill
```

## 目录结构

```text
├── data/
│   ├── terms.json               # 唯一统一词库（440 词，含大白话、专业定义与参考图状态）
│   ├── refs/                    # 438 张已核授权的离线参考图（webp；withheld 项零落盘）
│   └── frames/                  # 16 组真实多帧序列图集（webp）
├── src/
│   ├── app.html                 # 共享界面模板（保留 #ai-read-btn 手动入口）
│   ├── server.js                # stdio MCP Server（v3.2.0）
│   ├── alma-server.js           # Alma 127.0.0.1 离线回环服务
│   ├── ui/                      # 共享 UI 核心（app-core.js）与反馈模块（feedback.js）
│   ├── adapters/                # MCP App / Hana App / Alma Web 三宿主适配器
│   └── visuals/                 # Canvas 60fps 实时演示模块与开源插值/缓动模块
├── cli/                         # 便携纯离线 yihui CLI（复用 dist/server.cjs，零词库复制）
├── skills/yihui-atlas/          # 单真源跨宿主改写技能（含两层防注入 safe_cli_search.mjs）
├── adapters/                    # Antigravity / Hana / Alma / Fallback 宿主发现适配说明
├── .agents/skills.json          # Antigravity 工作区技能发现配置
├── hana-app/                    # 小花 App v2 外壳（资源与技能由 build.mjs 自动同步）
├── alma-web/                    # Alma 纯离线回环 Web 产物（由 build.mjs 生成）
├── THIRD_PARTY_NOTICES.md       # 第三方开放素材、开源算法与 SDK 版权署名声明
└── tools/pack_release.mjs       # 版本一致校验与多端/一体化本地打包脚本
```

参考图出处与许可记录在 `data/terms.json` 各词条的 `ref` 字段中，第三方开源算法与 SDK 署名声明见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)、`hana-app/README.md` 与 `hana-app/sdk/THIRD_PARTY_NOTICES.txt`。
