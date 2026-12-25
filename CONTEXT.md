# 意会图鉴（Yihui Atlas）项目上下文与演进档案

> 本文件归档项目从早期对话原型到正式三端单仓的全部历史脉络，方便后续接手时快速对齐背景。

## 1. 当前定位（v3.2.0）
- **品牌**：意会图鉴 · Yihui Atlas
- **Slogan**：只可意会，现在也能言传。
- **公开仓库**：`https://github.com/X-J-S-C/yihui-atlas`（GitHub Issues 已开启，作为社区荐词与反馈入口）
- **聚焦三端**（暂不包含 Codex / GPT 桌面端插件）：
  1. **反重力（Antigravity）**：MCP App 插件（`plugin.json` + `mcp_config.json` + `dist/server.cjs` + `dist/app.html`）
  2. **小花（Hana App v2）**：`hana-app/`（纯离线，零 `allowedHosts` 权限）
  3. **Claude 桌面端（Claude Desktop）**：标准 MCP Apps + stdio MCP Server（`.mcp.json` + `.claude-plugin/plugin.json` + `docs/CLAUDE_DESKTOP.md`）
- **协作分工**：
  - **界面视觉设计**：Codex `gpt-6.3-astra`
  - **全部文字与语言表达**：哈基米（文案、大白话、专业定义、提示词模板、反馈引导、文档）

## 2. 历史开发会话脉络
1. **起源与原型 v1.0（2026-12-10）** — Antigravity 会话 `9c9dcf40-879c-4bbb-a15e-285676d5b7b4`（*Video Workflow Analysis And Impact*）
   - 从浏览 `vibe.wlongai.com` 出发，决定搬入本地做成离线 MCP App；扩充到 136 词 + 124 张参考图，并接入 Hana 侧边栏。
2. **蜂群重构 v2.0 + PR #232 + 宣传片（2026-12-10 ~ 12-11）** — Antigravity 会话 `4237bf8d-523c-4190-8117-95c5d560ee37`（*Shared Element Transition Analysis*）
   - 派蜂群将 136 个 60fps Canvas 演示逐一对齐参考图并验收（0 errors / 0 blanks）；发布 `v2.0.0` 与 Hana 社区市场 PR #232；制作 60s 导演版宣传片；修复 Hana 透明顶栏吞点击问题。
3. **v2.0.1 → v2.0.2 + 免登录网页版（2026-12-11）** — Codex 线程 `01a263c1-7977-7603-9753-17bab4240038`
   - 接手交接文档 `HANDOFF_FOR_GPT_VIBE_GLOSSARY.md`，完成 76 个基础词原创清洗（保留大白话与可展开专业定义）、合龙 Hana 顶栏修复，发布 `v2.0.1` / `v2.0.2`。
4. **品牌升级为「意会图鉴 v3.0.0」（2026-12-11）** — Antigravity 会话 `8d58eca2-d282-4f0e-959d-9c7038beacd7`（*Brand Upgrade and Visual Redesign*）
   - 全量更名为 `yihui-atlas` / 意会图鉴，升级米纸底 + 墨黑 + 朱砂印章视觉，工具名改为 `match_yihui_terms` / `open_yihui_atlas`，产出 48s 新宣传片。
5. **三端单仓重构与社区反馈（2026-12-20，v3.1.0）** — 当前会话 `085370db-d639-4a43-82e8-a63bae7be1fe`
   - 从散落的 `Videos\12.0\` 收拢为正式单仓；
   - 合并 `terms.json` 与 `extended_terms.json` 为单一 160 词库（配 159 张离线参考图与 160 个 60fps 实时演示），补齐全部缺失的专业定义，彻底清除旧外链 `vibe.wlongai.com` 与 `glossary_sync_remote`；
   - 抽出 `src/ui/app-core.js`、`src/ui/feedback.js` 与双宿主适配器，实现方案 A（纯离线预填 GitHub Issue + 一键复制兜底）用户反馈与荐词功能。
6. **三端宿主升级与统一发行打包（2026-12-25，v3.2.0）**
   - 升级三端版本号至 `3.2.0`，适配 Claude Desktop 原生 MCP Apps 渲染与 `.mcpb`（MCP Bundle）一键安装规范；
   - 新增 `tools/pack_release.mjs`（`npm run pack`），统一产出 Antigravity `.zip`、Hana App v2 `.zip` + `.entry.json` 与 Claude Desktop `.mcpb` 三端发行包。
