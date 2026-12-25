# 意会图鉴 · Yihui Atlas

只可意会，现在也能言传。

意会图鉴收录 **160 个跨领域术语**（动效、镜头、光线、构图、排版、代码、产品、AI 协作、声音、建筑与空间），配有 **159 张离线参考图** 与 **160 个 60fps 交互式实时演示**。既能按分类查阅，也能用「画面往前推进」「前后轮流变清楚」这样的日常说法反查。

全端默认 **纯离线、零外网权限**：词库、图片、演示与收藏均在本地运行，不上传任何数据。

## 支持的三端

| 客户端 | 接入形态 | 安装与说明 |
| --- | --- | --- |
| **反重力（Antigravity）** | MCP App 插件（侧边栏 + 全局入口 + 内联） | `plugin.json` + `mcp_config.json` + `dist/` |
| **小花（Hana App v2）** | 原生离线卡片应用（0 外网权限） | `hana-app/` |
| **Claude 桌面端（Claude Desktop）** | 标准 stdio MCP Server + MCP Apps | 详见 [Claude 桌面端配置指南](docs/CLAUDE_DESKTOP.md) |

## 本地开发与构建

需要 Node.js 20+：

```bash
npm ci
npm run build
```

`npm run build` 会以当前仓库为唯一真源，同时生成：

- `dist/app.html`：自包含界面（内嵌 159 张离线参考图与 160 个演示引擎）
- `dist/server.cjs`：供 Antigravity 与 Claude Desktop 共用的单文件 stdio MCP Server
- `hana-app/data/terms.json`、`hana-app/ui/panel.html`、`hana-app/ui/assets/yihui-app.js`、`hana-app/ui/assets/yihui-visuals.js`：自动同步到小花端

### 三端统一发行打包（v3.2.0）

在完成 `npm run build` 后，可执行：

```bash
npm run pack
```

将在 `release/` 目录生成三端标准发行产物：

- `release/yihui-atlas-antigravity-v3.2.0.zip`（Antigravity 插件包）
- `release/app-yihui-atlas-3.2.0.zip` + `release/app-yihui-atlas-3.2.0.entry.json`（Hana App v2 离线包与清单）
- `release/yihui-atlas-claude-desktop-v3.2.0.mcpb`（Claude Desktop 一键安装包）

## 社区反馈与推荐新词条

词库会随着真实使用持续补充。点击界面顶栏的 **「反馈」**，即可切换：

- **推荐新词条**：提交新术语、大白话解释、适用场景与出处参考。
- **问题与建议**：反馈词条纠错、窄屏显示或交互问题。

提交采用 **零外网权限** 的方式：前端在本地拼好预填链接并打开 [GitHub Issues](https://github.com/X-J-S-C/yihui-atlas/issues) 表单，核对后点确认即可；若没有 GitHub 账号或不便直连，也可一键 **「复制反馈内容」** 转发给维护者。

## 目录结构

```text
├── data/
│   ├── terms.json          # 唯一统一词库（160 词，全部含大白话与专业定义）
│   └── refs/               # 159 张离线参考图（webp）
├── src/
│   ├── app.html            # 共享界面模板与样式
│   ├── server.js           # Antigravity / Claude Desktop 共用 MCP Server
│   ├── ui/                 # 共享 UI 核心（app-core.js）与反馈模块（feedback.js）
│   ├── adapters/           # MCP App 与 Hana App 双宿主适配器
│   └── visuals/            # 160 个 Canvas 60fps 实时演示模块
├── hana-app/               # 小花 App v2 外壳（资源由 build.mjs 自动同步）
├── .github/ISSUE_TEMPLATE/ # GitHub Issue Forms（与前端预填字段一一对应）
├── docs/CLAUDE_DESKTOP.md  # Claude 桌面端配置指南
└── tools/verify_all_136.mjs # 全库 160/160 无头 Chrome 渲染验收脚本
```

## 验收脚本

```bash
node tools/verify_all_136.mjs
```

参考图出处与许可记录在 `data/terms.json` 各词条的 `ref` 字段中，第三方 SDK 声明保留在 `hana-app/sdk/`。
