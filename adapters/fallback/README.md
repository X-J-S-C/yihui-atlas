# 其他 Agent 通用兜底接入指南（Fallback Invocation）

适用于除 Antigravity / Hana / Alma 以外的任意支持标准 Agent Skills、MCP 或命令行工具的智能体宿主，同时完全保留图鉴界面原有手动按钮。

---

## 方式 1：标准可移植 Skill 目录（首选）

直接将本包内的 `skills/yihui-atlas/` 复制到目标宿主的技能目录（常见为 `.agents/skills/yihui-atlas/` 或宿主自定义技能根目录）。

- 在不支持 `/` 快捷菜单的宿主中，用户可在对话开头直接写：
  > 「请按 `yihui-atlas` 技能规范，帮我把这段大白话改写成中文专业提示词：<你的大白话与约束>」

## 方式 2：仅文本聊天 / 无技能加载器的通用口令

当宿主既不支持加载 `SKILL.md`，也无法自定义 `/` 命令时，可直接复制同目录 [`fallback-prompt.md`](./fallback-prompt.md) 发送给任意 Agent：
- 若宿主已挂载 `match_yihui_terms` MCP 或本机已有 `yihui` CLI，Agent 会优先查真实词库再改写；
- 若两者都不可用，Agent 会如实说明未连本地词库并输出清晰标注的通用改写草稿，且不自动外发或生成。

## 方式 3：保留使用图鉴界面原有手动按钮

本增量技能包**不会改动或替代**意会图鉴页面（`src/app.html` / `src/ui/app-core.js`）原有的手动流程：
- 顶栏「给 AI 读」手动口令弹窗；
- 卡片选词篮（`+` 加入选词篮 → 复制提示词 / 挂入对话 / 发给 AI 改写）。

当对话宿主不具备自动工具或技能发现能力时，原有手动按钮始终是最稳定的零依赖兜底入口。
