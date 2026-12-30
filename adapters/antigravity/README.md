# Antigravity 宿主入口适配（已按官方文档核对）

本适配器依据 Antigravity 官方自定义系统文档（`agy-customizations`、`migrate-workflows`、`antigravity_guide` 与 `agy --help`）编写，均为**纯增量接入方案**，不修改现有 `app.html` 手动按钮或用户全局配置。

---

## 1. 文档化支持的入口能力

1. **斜杠命令直呼（First-class Slash Command）**
   - 文档依据：`migrate-workflows/SKILL.md` 明确说明技能（`SKILL.md`）原生提供聊天输入框斜杠命令支持（输入 `/<name>`）；`agy --help` 的 `--disable-slash-commands` 亦证实 CLI 对技能斜杠展开的支持。
   - 用户交互：在聊天框输入 `/yihui-atlas` 后直接接大白话需求，例如：
     ```text
     /yihui-atlas 人物斜侧光、暗侧眼下留一块三角亮面，镜头慢推，不要霓虹色
     ```
2. **`@` 提及挂载 MCP 服务 / 工具**
   - 文档依据：`antigravity_guide/references/app.md` 说明 Antigravity App 聊天框支持 `@` 提及文件、规则以及 **MCP 服务 / 工具**。
   - 用户交互：除 `/yihui-atlas` 外，也可在对话中 `@` 提及已启用的 `yihui-atlas_glossary` / `match_yihui_terms` 工具并输入大白话。
3. **语义按需发现（Progressive Disclosure）**
   - 文档依据：`agy-customizations/SKILL.md` 说明系统先仅注入 `name` 与 `description`，命中意图时按需加载完整 `SKILL.md`。

---

## 2. 合法发现位置（三选一，推荐方案 A 或 B）

| 方案 | 目标位置 | 适用场景 |
|---|---|---|
| **方案 A（推荐 · 随插件打包）** | `<yihui-atlas插件目录>/skills/yihui-atlas/` | 与现有 `plugin.json`、`mcp_config.json` 同包启停，禁用插件时一并收起（符合 `agy-customizations/docs/plugins.md`）。 |
| **方案 B（工作区发现）** | `<workspace>/.agents/skills/yihui-atlas/` 或通过 `.agents/skills.json` 指向 `skills/` | 项目级随仓库共享（可参考同目录 [`skills.json`](./skills.json)）。 |
| **方案 C（本机全局）** | `~/.gemini/config/skills/yihui-atlas/` | 跨所有工作区通用，独立于插件生命周期。 |

> **集成说明**：现有 `plugin.json` 已提供 `suggestedPrompts` 与 `mcp_config.json`（提供 `match_yihui_terms`）。随插件打包的 `skills/yihui-atlas/` 为增量入口，不影响原有 `app.html` 手动按钮与选词篮。

---

## 3. 验收要点

- `yihui-atlas_glossary` MCP `match_yihui_terms` 工具可正常检索统一词库。
- `skills/yihui-atlas/SKILL.md` frontmatter 与同目录 `skills.json` 通过结构校验。
- 在宿主安装启用后，可通过聊天输入框 `/yihui-atlas` 或 `@` 菜单调用。
