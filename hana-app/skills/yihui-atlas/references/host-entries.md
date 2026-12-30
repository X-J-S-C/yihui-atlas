# 宿主入口能力对照表（按实际文档核实）

本文档严格依据各宿主本地一手文档核实编写，不猜测、不虚构未文档化的触发方式。

---

## 1. 三端与通用 Agent 入口总览

| 宿主 | 文档化发现位置 | 聊天内触发方式 | 底层检索能力 | 核实依据 |
|---|---|---|---|---|
| **Antigravity** (`agy` / App) | 1. 插件内嵌：`plugins/yihui-atlas/skills/yihui-atlas/SKILL.md`<br>2. 工作区：`.agents/skills/yihui-atlas/SKILL.md`<br>3. 全局：`~/.gemini/config/skills/yihui-atlas/SKILL.md`<br>4. 显式声明：`.agents/skills.json` | 1. **斜杠命令**：输入框输入 `/yihui-atlas <大白话>` 直接调用技能<br>2. **`@` 提及**：App 中可用 `@` 挂载 MCP 服务/工具（如 `@yihui-atlas_glossary` / `@match_yihui_terms`）或规则文件<br>3. 语义自动触发 | 优先调用内置插件 MCP 工具 `match_yihui_terms`；不可用时可回退安全 argv `yihui search --json` | `agy-customizations/SKILL.md`、`docs/skills.md`、`docs/plugins.md`、`docs/json_configs.md`、`migrate-workflows/SKILL.md`、`antigravity_guide/references/app.md`、`agy --help` |
| **Hana**（小花 / HanaAgent） | 1. 用户技能：`<HANA_HOME>/skills/yihui-atlas/SKILL.md`（默认 `~/.hanako/skills/`）或设置 › 技能导入<br>2. 外部兼容目录：`.agents/skills/yihui-atlas/SKILL.md`<br>3. **v2 App 自带**：`<HANA_HOME>/apps/yihui-atlas/skills/yihui-atlas/SKILL.md`（无需修改 `manifest.json`，宿主自动探测 `app:yihui-atlas`） | 1. **`/` 技能徽章**：输入框输入 `/` 弹出技能徽章，选中后本轮明确使用该技能（需通过用户/兼容目录安装并在「设置 › 技能 › Agent 技能开关」为目标助手开启）<br>2. App 自带 `skills/` 默认对运行时可用且不打扰普通技能列表<br>3. **无文档化的 `@` 技能提及** | 优先调用 v2 App 已暴露的按需工具 `match_yihui_terms`；不可用时可回退安全 argv `yihui search --json` | `user-guide/SKILL.md`（§3、§11）、`hana-app-creator/SKILL.md`（`skills/: an app's own skill files`）、`hana-app/manifest.json` |
| **Alma** | 1. 全局：`~/.config/alma/skills/yihui-atlas/SKILL.md`<br>2. 共享兼容：`~/.agents/skills/yihui-atlas/SKILL.md`<br>3. 项目级：`<project>/.alma/skills/yihui-atlas/SKILL.md` 或 `<project>/.agents/skills/yihui-atlas/SKILL.md`（同名时 `.alma/skills/` 优先） | 1. **主入口 `/` 菜单**：Composer 输入 `/` 列出命令、快捷提示词与**技能**，选中 `yihui-atlas` 后直接输入大白话<br>2. Composer 的 **Tools & Skills** 开关可按会话手动勾选；亦可在 **Settings › Prompts** 建 `/` 快捷提示词<br>3. **辅助 `@` 对象引用**（见 `references/SKILL.md`）：Alma 支持 `@` 提及任意对象（含 `skill`、`mcp`、`prompt`、`file` 等，形如 `@[label](alma://kind/id)`）。注意 **`@` 属于对象引用指针而非自动执行**：提及 `alma://skill/yihui-atlas` 会注入 `<referenced_objects>` 卡片，模型需再通过 Skill 工具按 `payload.name` 显式加载后执行；因此保留 `/` 为主入口 | 若已接入 `yihui-atlas` MCP 则调用 `match_yihui_terms`；否则通过直接 argv 或安全数据通道（`--stdin` 单引号 heredoc / `--query-file` / `--query-b64`，严禁 Bash 双引号插值）调用 `yihui search --json`；均不可用时优雅降级 | `alma-guide/SKILL.md`（Composer、Settings › Prompts/Skills）、`references/SKILL.md`（`alma://` 双链对象引用与 Skill 加载区别）、`skill-hub/SKILL.md`、`plugin-creator/SKILL.md`（§1） |
| **其他 Agent（兜底）** | 标准 `.agents/skills/yihui-atlas/SKILL.md` 或直接引用本目录 `SKILL.md` | 对话中显式指定使用 `yihui-atlas` 技能，或复制通用降级口令；继续保留图鉴面板内原有手动按钮 | 按「MCP `match_yihui_terms` → 安全 argv `yihui search --json` → 降级说明」依次降级 | 通用 Agent Skill 约定 + `src/app.html` / `src/ui/app-core.js` |

---

## 2. 离线校验与安装生效说明

- **仓库内离线回归校验**（不修改宿主配置或全局安装）：
  - `npm run test:skill`：校验技能包目录六件套、`SKILL.md` frontmatter、`skills.json` 发现契约、两层防注入安全数据通道（`--stdin` / `--stdin-json` / `--query-file` / `--query-b64`）及范例/边界评测集；
  - `npm run test:cli`：校验便携 `yihui` CLI 与真实 stdio MCP `dist/server.cjs` 检索一致性。
- **桌面宿主生效方式**：
  - 本地 `npm run build` 与 `npm run pack` 仅在工作目录内生成构建与发行包，不会自动替换用户桌面已安装的旧版插件或应用；
  - 如需在 Antigravity、Hana 或 Alma 桌面端体验最新技能或应用包，请按上表对应发现目录手动安装或更新后在新会话中调用。
