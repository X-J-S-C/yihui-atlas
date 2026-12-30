# Hana（小花 / HanaAgent）宿主入口适配（已按官方文档核对）

本适配器依据 Hana 官方技能与说明书文档（`user-guide/SKILL.md`、`hana-app-creator/SKILL.md` 与 `hana-app/manifest.json`）编写，均为**纯增量接入方案**，完全保留小花端意会图鉴面板中原有手动按钮与选词篮流程。

---

## 1. 文档化支持的入口能力

1. **聊天输入框 `/` 技能徽章（推荐给「用户先选图鉴、再打大白话」）**
   - 文档依据：`user-guide/SKILL.md` 第十一章明确记录：
     > 「在输入框输入 `/` 时，技能会以徽章形式出现。选中技能徽章后，本次消息会明确要求 HanaAgent 使用该技能。」
   - 用户交互：在聊天框键入 `/` → 选中 `yihui-atlas` 技能徽章 → 直接输入大白话需求发送。
2. **与现有 v2 App 按需工具 `match_yihui_terms` 协同**
   - 现有 `hana-app/manifest.json` 已通过 `activation.mode: "on-demand"` 与 `app/tools.expose-to-model` 暴露 `match_yihui_terms`。
   - 选中 `yihui-atlas` 技能后，Agent 按 `SKILL.md` 规范拆词调用 `match_yihui_terms`（若该工具未开启则安全回退 `yihui search --json` 或优雅降级）。
3. **关于 `@` 提及的边界说明**
   - 经查阅 `user-guide/SKILL.md` 与 `hana-app-creator/SKILL.md`，小花聊天输入框**没有文档化的 `@` 技能提及机制**，因此不要在文档或 UI 中承诺 `@yihui-atlas`。

---

## 2. 两种合法放置路径与关键差异（重要！）

根据 `hana-app-creator/SKILL.md`（`skills/: an app's own skill files`）与 `user-guide/SKILL.md`：

| 方案 | 目标位置 | 行为特点（已核对官方文档） |
|---|---|---|
| **方案 A（想要 `/` 徽章显式选择 · 推荐）** | `<HANA_HOME>/skills/yihui-atlas/`（默认 `~/.hanako/skills/yihui-atlas/`），或外部兼容目录 `.agents/skills/yihui-atlas/`，或在「设置 › 技能」拖入打包好的目录/压缩包 | 出现在用户技能列表中；**注意**：全局安装后不会自动对所有助手开启，需在「设置 › 技能 › Agent 技能开关」为目标助手打开，随后即可在输入框 `/` 中选择技能徽章。 |
| **方案 B（随 v2 App 同包分发）** | `<HANA_HOME>/apps/yihui-atlas/skills/yihui-atlas/SKILL.md`（即源码仓 `hana-app/skills/yihui-atlas/`） | **无需修改 `manifest.json`**（`skills/` 不是 `contributes` 字段，宿主在 App 加载后直接扫描磁盘并登记为 `app:yihui-atlas`）。按官方设计，`app:<appId>` 技能默认**隐藏于普通用户技能列表**，但对运行时可用。 |

> **选型说明**：
> - 技能已随 `hana-app/skills/yihui-atlas/` 同包分发（方案 B），安装并启用应用后宿主自动扫描发现；
> - 如需在「设置 › 技能」中显式管理并通过输入框 `/` 徽章点选，可另将 `skills/yihui-atlas/` 安装到 `<HANA_HOME>/skills/` 或 `.agents/skills/`（方案 A）。

---

## 3. 验收要点

- `hana-app/manifest.json` 已声明按需只读工具 `match_yihui_terms`，并保持纯离线零外网边界。
- `hana-app/skills/yihui-atlas/` 符合 Hana `skills/<name>/SKILL.md` 规范，且完整保留 `panel.html` 原有手动「给 AI 读」按钮与选词篮。
- 在小花宿主安装并批准应用后，可按需调用 `match_yihui_terms` 并通过随包技能完成大白话改写。
